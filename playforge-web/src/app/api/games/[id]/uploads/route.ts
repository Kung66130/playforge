import { requireApprovedSeller } from "@/lib/auth";
import { beginDriveUpload, usingDrive, verifyDriveUpload } from "@/lib/drive";
import { getPgPool } from "@/lib/pg-adapter";
import { sanitizeFileName } from "@/lib/storage";
import { randomUUID } from "node:crypto";

const fail = (error:string,status=400) => Response.json({error},{status});
export async function POST(request:Request, ctx:{params:Promise<{id:string}>}) {
  const guard=await requireApprovedSeller();
  if(!guard.ok) return fail(guard.error,guard.status);
  if(!usingDrive() || !process.env.DATABASE_URL) return fail("ยังไม่ได้เชื่อม Google Drive",503);
  const {id}=await ctx.params;
  const owner=guard.auth.user.id;
  const pool=getPgPool();
  const game=await pool.query("SELECT id FROM games WHERE id=$1 AND seller_id=$2",[id,guard.seller.id]);
  if(!game.rowCount) return fail("ไม่พบเกมของร้านนี้",403);
  const b=await request.json().catch(()=>null);
  if(!b) return fail("ข้อมูลไม่ครบ");
  if(b.action==="start"){
    if(!Number.isSafeInteger(b.size)||b.size<1||b.size>10*1024**3 || typeof b.name!=="string" ||
      !/\.zip$/i.test(b.name)||b.name.length>110 || !/^[a-f0-9]{64}$/.test(b.hash) ||
      typeof b.version!=="string"||!b.version.trim()||b.version.length>64||b.rightsConfirmed!==true||
      !["demo","full"].includes(b.buildType)) return fail("ตรวจสอบไฟล์ ZIP ขนาดไม่เกิน 10 GiB เลขรุ่น และสิทธิ์เผยแพร่");
    const meta={name:sanitizeFileName(b.name),size:b.size,hash:b.hash,version:b.version.trim(),kind:b.buildType,notes:String(b.changelog||"").slice(0,4000)};
    const prior=await pool.query(`SELECT id, session_url FROM drive_uploads WHERE owner_id=$1 AND game_id=$2
      AND meta=$3::jsonb AND session_url IS NOT NULL AND created_at>now()-interval '6 days' ORDER BY created_at DESC LIMIT 1`,[owner,id,JSON.stringify(meta)]);
    if(prior.rowCount && !b.restart) return Response.json({id:prior.rows[0].id,url:prior.rows[0].session_url,resume:true},{headers:{"Cache-Control":"no-store"}});
    const count=await pool.query("SELECT count(*) AS n FROM drive_uploads WHERE owner_id=$1 AND created_at>now()-interval '1 day'",[owner]);
    if(Number(count.rows[0].n)>=20) return fail("ถึงขีดจำกัด 20 การอัปโหลดต่อวัน",429);
    const job=randomUUID();
    const {url,fileId}=await beginDriveUpload(job+"_"+meta.name,meta.size,new URL(process.env.NEXT_PUBLIC_APP_URL||request.url).origin);
    await pool.query("INSERT INTO drive_uploads(id,game_id,owner_id,file_id,session_url,meta) VALUES($1,$2,$3,$4,$5,$6)",[job,id,owner,fileId,url,meta]);
    return Response.json({id:job,url},{headers:{"Cache-Control":"no-store"}});
  }
  if(b.action!=="finish"||typeof b.id!=="string")return fail("ข้อมูลไม่ครบ");
  const job=(await pool.query("SELECT * FROM drive_uploads WHERE id=$1 AND game_id=$2 AND owner_id=$3",[b.id,id,owner])).rows[0];
  if(!job) return fail("ไม่พบการอัปโหลด",404);
  const m=job.meta;
  if(job.session_url){
    if(!await verifyDriveUpload(job.file_id,m.size,m.hash))return fail("ขนาดหรือ SHA-256 ไม่ตรงกับไฟล์ต้นฉบับ",409);
    await pool.query(`WITH completed AS (
      UPDATE drive_uploads SET session_url=NULL WHERE id=$1 AND session_url IS NOT NULL RETURNING id
    ) INSERT INTO builds(id,game_id,version,platform,build_type,storage_zone,storage_key,file_name,file_size_bytes,
      sha256_hash,mime_type,scan_status,scan_detail,review_status,is_active,changelog,rights_confirmed,created_at)
      SELECT id,$2,$3,'windows',$4,'quarantine',$5,$6,$7,$8,'application/zip','pending','รอ ClamAV','pending',0,$9,1,$10 FROM completed`,
      [job.id,id,m.version,m.kind,"drive:"+job.file_id,m.name,m.size,m.hash,m.notes,new Date().toISOString()]);
  }
  const build=(await pool.query("SELECT id,version,scan_status,review_status FROM builds WHERE id=$1",[job.id])).rows[0];
  return Response.json({build});
}
