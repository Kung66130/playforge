import {createSHA256} from "hash-wasm";

const step = 8 * 1024 * 1024;
export async function uploadZip(game:string,file:File,details:{version:string;buildType:string;changelog:string;rightsConfirmed:boolean},progress:(s:string)=>void,signal:AbortSignal) {
  if(!details.rightsConfirmed || !details.version.trim() || !/\.zip$/i.test(file.name) || !file.size || file.size>10*1024**3)
    throw Error("เลือกไฟล์ ZIP ไม่เกิน 10 GiB ระบุเลขรุ่นและยืนยันสิทธิ์");
  const digest=await createSHA256();
  for(let i=0;i<file.size;i+=step){
    signal.throwIfAborted();
    digest.update(new Uint8Array(await file.slice(i,i+step).arrayBuffer()));
    progress("ตรวจไฟล์ "+Math.floor(100*Math.min(i+step,file.size)/file.size)+"%");
  }
  const meta={...details,action:"start",size:file.size,name:file.name,hash:digest.digest("hex")};
  async function call(data:object){
    const r=await fetch("/api/games/"+encodeURIComponent(game)+"/uploads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),signal});
    if(!r.ok) throw Error((await r.json().catch(()=>null))?.error||"ติดต่อระบบอัปโหลดไม่ได้");
    return r;
  }
  let job=await (await call(meta)).json();
  let offset=0, probe=!!job.resume, retries=0, restarted=false;
  while(offset<file.size){
    signal.throwIfAborted();
    const end=Math.min(offset+step,file.size);
    progress("ส่งไฟล์ "+(offset*100/file.size).toFixed(1)+"% · "+(offset/1048576).toFixed(1)+" / "+(file.size/1048576).toFixed(1)+" MiB");
    let r:Response;
    try {
      r=await fetch(job.url,{method:"PUT",credentials:"omit",referrerPolicy:"no-referrer",
        signal:AbortSignal.any([signal,AbortSignal.timeout(180000)]),
        headers:{"Content-Type":"application/zip","Content-Range":probe?"bytes */"+file.size:"bytes "+offset+"-"+(end-1)+"/"+file.size},
        body:probe?new Blob([]):file.slice(offset,end)});
      if(r.status===429||r.status>=500)throw Error("retry");
    }catch{
      signal.throwIfAborted();
      if(++retries>5)throw Error("การเชื่อมต่อขัดข้อง เลือกไฟล์เดิมเพื่อส่งต่อ");
      progress("กำลังเชื่อมต่อใหม่ ครั้งที่ "+retries);
      await new Promise(resolve=>setTimeout(resolve,500*2**retries));
      probe=true;
      continue;
    }
    if(r.ok)break;
    if((r.status===404||r.status===410)&&!restarted){
      restarted=true;
      job=await (await call({...meta,restart:true})).json();
      offset=0;probe=false;continue;
    }
    if(r.status!==308)throw Error("Drive ปฏิเสธการอัปโหลด ("+r.status+")");
    const range=r.headers.get("Range")?.match(/^bytes=0-(\d+)$/);
    const next=range?Number(range[1])+1:0;
    if((!probe&&next<=offset)||next>file.size)throw Error("ตำแหน่งไฟล์ไม่ถูกต้อง กรุณาส่งต่ออีกครั้ง");
    if(next>offset)retries=0;
    offset=next;probe=false;
  }
  progress("กำลังยืนยันไฟล์กับ Google Drive");
  return call({action:"finish",id:job.id});
}
