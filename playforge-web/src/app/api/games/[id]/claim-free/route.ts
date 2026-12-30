import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { applyPromotionPrice, getBestActivePromotionForGame } from "@/lib/promotions";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";
import type { GameRow } from "@/lib/types";

/**
 * POST /api/games/[id]/claim-free
 * 1-click free game claim for ฿0 published games — bypasses payment gateway cleanly.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const game = (await db
    .prepare(`SELECT * FROM games WHERE (id = ? OR slug = ?) AND status = 'published'`)
    .get(id, id)) as GameRow | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่เผยแพร่แล้ว" }, { status: 404 });
  }

  const promo = await getBestActivePromotionForGame(game.id);
  const priced = applyPromotionPrice(game.price_satang, promo);
  if (!APP_CONFIG.freeOnlyMode && priced.finalPriceSatang > 0) {
    return NextResponse.json(
      { error: "เกมนี้ไม่ใช่เกมฟรี กรุณาดำเนินการผ่านหน้าชำระเงิน" },
      { status: 400 }
    );
  }

  const existing = await getActiveEntitlement(guard.auth.user.id, game.id);
  if (existing) {
    return NextResponse.json(
      { error: "คุณมีเกมนี้อยู่ในคลังเกมแล้ว" },
      { status: 409 }
    );
  }

  const orderId = newId();
  const now = nowIso();
  const orderNo = `PF-FREE-${Date.now().toString().slice(-6)}-${orderId.slice(0, 4).toUpperCase()}`;

  await withTransaction(db, async () => {
    await db
      .prepare(
        `INSERT INTO orders (id, order_no, buyer_id, idempotency_key, status, total_satang, currency, commission_bps, is_mock, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'paid', 0, 'THB', 0, ?, ?, ?)`
      )
      .run(
        orderId,
        orderNo,
        guard.auth.user.id,
        `free_${guard.auth.user.id}_${game.id}_${Date.now()}`,
        guard.auth.user.is_mock,
        now,
        now
      );

    await db
      .prepare(
        `INSERT INTO order_items (id, order_id, game_id, game_title_snapshot, unit_price_satang, commission_bps_snapshot, platform_fee_satang, seller_net_satang, platform_coverage_snapshot)
         VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?)`
      )
      .run(newId(), orderId, game.id, game.title, game.platform_coverage_note);

    await db
      .prepare(
        `INSERT OR IGNORE INTO entitlements (id, user_id, game_id, order_id, status, granted_at)
         VALUES (?, ?, ?, ?, 'active', ?)`
      )
      .run(newId(), guard.auth.user.id, game.id, orderId, now);

    await db
      .prepare(
        `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
         VALUES (?, 'purchase_complete', ?, ?, ?, '{"freeClaim":true}', ?)`
      )
      .run(newId(), guard.auth.user.id, game.id, guard.auth.user.is_mock, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "game.claimed_free",
      targetType: "game",
      targetId: game.id,
      reason: `รับเกมฟรีเข้าคลัง (${orderNo})`,
    });
  });

  return NextResponse.json({ ok: true, orderNo, gameId: game.id }, { status: 201 });
}
