import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export async function POST(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as { code?: string };
  const code = (body.code ?? "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "กรุณากรอกรหัส Game Key" }, { status: 400 });
  }

  const db = getDb();
  const key = (await db
    .prepare(
      `SELECT k.*, g.title as game_title, g.slug as game_slug, g.platform_coverage_note
       FROM game_keys k
       JOIN games g ON g.id = k.game_id
       WHERE k.code = ?`
    )
    .get(code)) as
    | {
        id: string;
        code: string;
        game_id: string;
        status: string;
        game_title: string;
        game_slug: string;
        platform_coverage_note: string;
      }
    | undefined;

  if (!key) {
    return NextResponse.json({ error: "ไม่พบรหัส Game Key นี้ในระบบ" }, { status: 404 });
  }
  if (key.status !== "active") {
    return NextResponse.json(
      { error: "รหัส Game Key นี้ถูกใช้งานไปแล้วหรือถูกยกเลิก" },
      { status: 409 }
    );
  }

  const alreadyOwned = await getActiveEntitlement(guard.auth.user.id, key.game_id);
  if (alreadyOwned) {
    return NextResponse.json(
      { error: `บัญชีของคุณมีเกม "${key.game_title}" อยู่ในคลังแล้ว` },
      { status: 409 }
    );
  }

  const orderId = newId();
  const now = nowIso();
  const orderNo = `PF-KEY-${Date.now().toString().slice(-6)}-${orderId.slice(0, 4).toUpperCase()}`;

  await withTransaction(db, async () => {
    await db
      .prepare(
        `UPDATE game_keys SET status = 'redeemed', redeemed_by = ?, redeemed_at = ? WHERE id = ? AND status = 'active'`
      )
      .run(guard.auth.user.id, now, key.id);

    await db
      .prepare(
        `INSERT INTO orders (id, order_no, buyer_id, idempotency_key, status, total_satang, currency, commission_bps, is_mock, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'paid', 0, 'THB', 0, ?, ?, ?)`
      )
      .run(
        orderId,
        orderNo,
        guard.auth.user.id,
        `key_${key.id}`,
        guard.auth.user.is_mock,
        now,
        now
      );

    await db
      .prepare(
        `INSERT INTO order_items (id, order_id, game_id, game_title_snapshot, unit_price_satang, commission_bps_snapshot, platform_fee_satang, seller_net_satang, platform_coverage_snapshot)
         VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?)`
      )
      .run(newId(), orderId, key.game_id, key.game_title, key.platform_coverage_note);

    await db
      .prepare(
        `INSERT OR IGNORE INTO entitlements (id, user_id, game_id, order_id, status, granted_at)
         VALUES (?, ?, ?, ?, 'active', ?)`
      )
      .run(newId(), guard.auth.user.id, key.game_id, orderId, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "key.redeemed",
      targetType: "game",
      targetId: key.game_id,
      reason: `แลก Game Key ${key.code} สำเร็จ (${orderNo})`,
    });
  });

  return NextResponse.json({
    ok: true,
    gameTitle: key.game_title,
    gameSlug: key.game_slug,
    orderNo,
  });
}
