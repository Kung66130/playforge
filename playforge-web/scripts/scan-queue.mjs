import fs from "node:fs";
import {promises as f} from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {crc32} from "node:zlib";
import {pipeline} from "node:stream/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {Client} from "pg";
import yauzl from "yauzl";

const root=process.env.PF_SCANNER_HOME;
const exe=process.env.PF_CLAMSCAN;
const run=promisify(execFile);
const GiB=1024**3;
async function inspect(dir) {
  try {
    const {stdout,stderr}=await run(exe,["--database="+path.join(root,"db"),"--recursive","--infected",
      "--alert-encrypted=yes","--alert-exceeds-max=yes","--max-filesize=1900M","--max-scansize=3800M",
      "--max-scantime=600000", dir],{windowsHide:true,timeout:1800000,maxBuffer:4*1024**2});
    if(!/Scanned files:\s*[1-9]/.test(stdout)||/ERROR|WARNING|Total errors:\s*[1-9]/i.test(stdout+stderr))return "failed";
    return "clean";
  } catch(e) {
    if(e.code===1 && / FOUND/.test(e.stdout) && !/Heuristics\.(Limits|Encrypted)/.test(e.stdout))return "infected";
    return "failed";
  }
}

async function scan(row) {
  const dir=await f.mkdtemp(path.join(root,"scan-"));
  try {
    const size=Number(row.file_size_bytes);
    if(!/^drive:[\w-]+$/.test(row.storage_key)||size>10*GiB)return "failed";
    const disk=await f.statfs(root);
    if(disk.bavail*disk.bsize<size+3*GiB)throw Error("disk space");
    const auth=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({
      client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,
      refresh_token:process.env.PLAYFORGE_DRIVE_REFRESH_TOKEN,grant_type:"refresh_token"
    })});
    if(!auth.ok)throw Error("Drive authentication");
    const headers={Authorization:"Bearer "+(await auth.json()).access_token};
    const url="https://www.googleapis.com/drive/v3/files/"+row.storage_key.slice(6);
    const meta=await(await fetch(url+"?fields=parents,trashed,size,sha256Checksum",{headers})).json();
    if(!meta.parents?.includes(process.env.PLAYFORGE_DRIVE_QUARANTINE)||meta.trashed||Number(meta.size)!==size||meta.sha256Checksum!==row.sha256_hash)throw Error("Drive metadata");
    const response=await fetch(url+"?alt=media",{headers,signal:AbortSignal.timeout(3600000)});
    if(!response.ok)throw Error("Drive read");
    const file=path.join(dir,"payload");
    const hash=createHash("sha256");
    let n=0;
    await pipeline(response.body,async function*(source){
      for await(const data of source){
        n+=data.length;
        if(n>size)throw Error("size");
        hash.update(data);
        yield data;
      }
    },fs.createWriteStream(file,{flags:"wx"}));
    if(n!==size||hash.digest("hex")!==row.sha256_hash)return "failed";
    if(row.platform!=="windows")return await inspect(file);
    // Extract to generated flat names. Never execute or trust archive paths.
    const members=path.join(dir,"members");
    await f.mkdir(members);
    const zip=await yauzl.openPromise(file,{strictFileNames:true});
    let total=0,count=0;
    try {
      if(zip.entryCount>50000)return "failed";
      for await(const entry of zip.eachEntry()){
        if(entry.fileName.endsWith("/")){if(entry.uncompressedSize)return "failed";continue;}
        total+=entry.uncompressedSize;
        if(entry.isEncrypted()||entry.uncompressedSize>1900*1024**2||total>15*GiB||total+size+2*GiB>disk.bavail*disk.bsize)return "failed";
        const stream=await zip.openReadStreamPromise(entry);
        let sum=0;
        await pipeline(stream,async function*(source){
          for await(const data of source){sum=crc32(data,sum);yield data;}
        },fs.createWriteStream(path.join(members,String(++count)),{flags:"wx"}));
        if(sum!==entry.crc32)return "failed";
      }
    } finally {zip.close();}
    if(!count)return "failed";
    return await inspect(size>1900*1024**2?members:dir);
  } finally {
    if(path.dirname(dir)===root && path.basename(dir).startsWith("scan-"))await f.rm(dir,{recursive:true,force:true,maxRetries:3});
  }
}

async function tick(){
  const db=new Client({ssl:{ca:process.env.PG_CA},connectionTimeoutMillis:12000,keepAlive:true});
  await db.connect();
  try {
    if(!(await db.query("SELECT pg_try_advisory_lock(72390111) AS locked")).rows[0].locked)return;
    await db.query("INSERT INTO playforge.system_settings(key,value,updated_at) VALUES ('clamav_worker','ready',$1) ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at",[new Date().toISOString()]);
    const jobs=await db.query("SELECT * FROM playforge.builds WHERE scan_status='pending' AND review_status='pending' AND storage_zone='quarantine' AND storage_key LIKE 'drive:%' ORDER BY created_at LIMIT 10");
    const beat=setInterval(()=>db.query("UPDATE playforge.system_settings SET updated_at=$1 WHERE key='clamav_worker'",[new Date().toISOString()]).catch(()=>{}),60000);
    try {for(const row of jobs.rows){
      console.log(new Date().toISOString(),"scanning",row.id,row.file_size_bytes);
      let status;
      try{status=await scan(row);}catch(e){
        if(/Drive|disk|fetch|timeout|aborted/i.test(e.message)){console.log("retry later");continue;}
        status="failed";
      }
      await db.query(`UPDATE playforge.builds SET scan_status=$1,scan_detail=$2,
        review_status=CASE WHEN $1='clean' THEN 'pending' ELSE 'rejected' END
        WHERE id=$3 AND sha256_hash=$4 AND scan_status='pending' AND storage_zone='quarantine'`,
        [status,"ClamAV "+status+" "+new Date().toISOString(),row.id,row.sha256_hash]);
      console.log(row.id,status);
    }} finally {clearInterval(beat);}
  }finally{await db.end();}
}
await f.access(exe);
const daily=await f.stat(path.join(root,"db","daily.cld")).catch(()=>f.stat(path.join(root,"db","daily.cvd")));
if(Date.now()-daily.mtimeMs>7*86400000)throw Error("Update ClamAV databases first");
await tick();
