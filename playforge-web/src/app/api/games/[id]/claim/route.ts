import { createHash } from "node:crypto";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";
import { nowIso, withTransaction } from "@/lib/db";

export async function POST(_request: Request, context: {params: Promise<{id:string}>}) {
  const guard = await requireAuth();
  if (!guard.ok) return Response.json({error:guard.error}, {status:guard.status});
  const {id: gameId} = await context.params;
  const user = guard.auth.user;
  const key = "free-" + createHash("sha256").update(JSON.stringify([user.id, gameId])).digest("hex");
  const db = getDb();
  try {
    const claimed = await withTransaction(db, async () => {
      const owned = await db.prepare("SELECT id FROM entitlements WHERE user_id=? AND game_id=? AND status='active'").get(user.id, gameId);
      if (owned) return true;
      const now = nowIso();
      const order = await db.prepare(`
        INSERT INTO orders(id,order_no,buyer_id,idempotency_key,status,total_satang,currency,commission_bps,is_mock,created_at,updated_at)
        SELECT ?,?,?,?,'paid',0,'THB',0,?,?,? FROM games g
        WHERE g.id=? AND g.status='published' AND g.price_satang=0 AND EXISTS(
          SELECT 1 FROM builds b WHERE b.game_id=g.id AND b.build_type='full'
          AND b.is_active=1 AND b.review_status='approved' AND b.scan_status='clean'
          AND b.storage_zone='published'
        ) ON CONFLICT DO NOTHING RETURNING id
      `).get(key,"PF-"+key,user.id,key,user.is_mock,now,now,gameId);
      if (!order) return false;
      await db.prepare(`
        INSERT INTO order_items(id,order_id,game_id,game_title_snapshot,unit_price_satang,commission_bps_snapshot,platform_fee_satang,seller_net_satang,platform_coverage_snapshot)
        SELECT ?,?,id,title,0,0,0,0,platform_coverage_note FROM games WHERE id=?
      `).run(key,key,gameId);
      await db.prepare(`
        INSERT INTO entitlements(id,user_id,game_id,order_id,status,granted_at)
        VALUES(?,?,?,?,'active',?)
      `).run(key,user.id,gameId,key,now);
      return true;
    });
    if (claimed || await db.prepare("SELECT id FROM entitlements WHERE user_id=? AND game_id=? AND status='active'").get(user.id,gameId)) {
      return Response.json({claimed:true});
    }
    return Response.json({error:"เกมนี้ยังไม่เปิดให้เพิ่มเข้าคลัง หรือยังไม่มีเกมเต็มที่ผ่านการตรวจ"}, {status:409});
  } catch {
    if (await db.prepare("SELECT id FROM entitlements WHERE user_id=? AND game_id=? AND status='active'").get(user.id,gameId)) {
      return Response.json({claimed:true});
    }
    return Response.json({error:"เพิ่มเกมไม่สำเร็จ กรุณาลองอีกครั้ง"}, {status:503});
  }
}
