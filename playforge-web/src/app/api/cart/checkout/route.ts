import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { APP_CONFIG, checkPaymentGatewayReady } from "@/lib/config";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { computeOrderSplit } from "@/lib/money";
import { applyPromotionPrice, getBestActivePromotionForGame } from "@/lib/promotions";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";
import { getSystemControls, getTodayGmvSatang } from "@/lib/system";
import type { GameRow } from "@/lib/types";

/**
 * POST /api/cart/checkout
 * Creates a single atomic multi-game order from the user's cart with server-side promo pricing,
 * Kill-Switch, Live Payment Guard, Seller KYC Gate, and Daily GMV Cap enforcement.
 */
export async function POST(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const gatewayCheck = checkPaymentGatewayReady();
  if (!gatewayCheck.ok) {
    return NextResponse.json(
      { error: gatewayCheck.error, code: "LIVE_PAYMENT_NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  const controls = await getSystemControls();
  if (controls.checkoutPaused) {
    return NextResponse.json(
      {
        error:
          controls.checkoutPauseReason ||
          "ระบบปิดรับคำสั่งซื้อชั่วคราวเพื่อความปลอดภัย กรุณาลองใหม่ภายหลัง",
        code: "CHECKOUT_PAUSED",
      },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    idempotencyKey?: string;
    paymentMethod?: string;
  };

  const db = getDb();
  const idempotencyKey =
    (body.idempotencyKey ?? "").trim() || `cart_${guard.auth.user.id}_${Date.now()}`;

  const existingOrder = await db
    .prepare(`SELECT * FROM orders WHERE buyer_id = ? AND idempotency_key = ?`)
    .get(guard.auth.user.id, idempotencyKey) as { id: string } | undefined;

  if (existingOrder) {
    return NextResponse.json({ order: existingOrder, deduplicated: true });
  }

  const cartGames = await db
    .prepare(
      `SELECT g.* FROM cart_items c
       JOIN games g ON g.id = c.game_id
       WHERE c.user_id = ? AND g.status = 'published' AND g.price_satang > 0`
    )
    .all(guard.auth.user.id) as GameRow[];

  if (cartGames.length === 0) {
    return NextResponse.json({ error: "ตะกร้าสินค้าว่างเปล่า" }, { status: 400 });
  }

  // Filter out any already-owned games and enforce Seller KYC gate if enabled
  const pricedItems: {
    game: GameRow;
    split: ReturnType<typeof computeOrderSplit>;
  }[] = [];

  for (const game of cartGames) {
    if (await getActiveEntitlement(guard.auth.user.id, game.id)) {
      return NextResponse.json(
        { error: `คุณเป็นเจ้าของ "${game.title}" อยู่แล้ว กรุณานำออกจากตะกร้าก่อน` },
        { status: 409 }
      );
    }
    if (controls.requireVerifiedKycForCheckout) {
      const sellerKyc = await db
        .prepare(`SELECT kyc_status FROM sellers WHERE id = ?`)
        .get(game.seller_id) as { kyc_status: string } | undefined;
      if (!sellerKyc || sellerKyc.kyc_status !== "verified") {
        return NextResponse.json(
          { error: `ร้านผู้พัฒนาของ "${game.title}" ยังไม่ผ่านการยืนยันตัวตน KYC` },
          { status: 403 }
        );
      }
    }
    const promo = await getBestActivePromotionForGame(game.id);
    const priced = applyPromotionPrice(game.price_satang, promo);
    pricedItems.push({
      game,
      split: computeOrderSplit(priced.finalPriceSatang, APP_CONFIG.defaultCommissionBps),
    });
  }

  const totalSatang = pricedItems.reduce((sum, item) => sum + item.split.totalSatang, 0);

  if (controls.dailyGmvCapSatang > 0) {
    const todayGmv = await getTodayGmvSatang();
    if (todayGmv + totalSatang > controls.dailyGmvCapSatang) {
      return NextResponse.json(
        { error: "ยอดธุรกรรมรวมวันนี้ถึงเพดานความปลอดภัยชั่วคราวแล้ว", code: "DAILY_CAP_EXCEEDED" },
        { status: 429 }
      );
    }
  }

  const paymentMethod = body.paymentMethod === "card" ? "mock_card" : "mock_promptpay";
  const orderId = newId();
  const now = nowIso();
  const orderNo = `PF-CART-${Date.now().toString().slice(-6)}-${orderId.slice(0, 4).toUpperCase()}`;

  await withTransaction(db, async () => {
    await db.prepare(
      `INSERT INTO orders (id, order_no, buyer_id, idempotency_key, status, total_satang, currency, commission_bps, is_mock, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, 'THB', ?, ?, ?, ?)`
    ).run(
      orderId,
      orderNo,
      guard.auth.user.id,
      idempotencyKey,
      totalSatang,
      APP_CONFIG.defaultCommissionBps,
      guard.auth.user.is_mock || 1,
      now,
      now
    );

    const insItem = db.prepare(
      `INSERT INTO order_items (id, order_id, game_id, game_title_snapshot, unit_price_satang, commission_bps_snapshot, platform_fee_satang, seller_net_satang, platform_coverage_snapshot)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const { game, split } of pricedItems) {
      await insItem.run(
        newId(),
        orderId,
        game.id,
        game.title,
        split.totalSatang,
        split.commissionBps,
        split.platformFeeSatang,
        split.sellerNetSatang,
        game.platform_coverage_note
      );
    }

    const providerFee =
      paymentMethod === "mock_card"
        ? Math.round(totalSatang * 0.0365) + 1000
        : Math.round(totalSatang * 0.0165);

    await db.prepare(
      `INSERT INTO payments (id, order_id, provider, provider_payment_id, payment_method, status, amount_satang, currency, provider_fee_satang, raw_payload_json, created_at, updated_at)
       VALUES (?, ?, 'mock_psp', ?, ?, 'pending', ?, 'THB', ?, '{}', ?, ?)`
    ).run(
      newId(),
      orderId,
      `mock_pay_${orderId.slice(0, 12)}`,
      paymentMethod,
      totalSatang,
      providerFee,
      now,
      now
    );

    // Clear cart once order is created
    await db.prepare(`DELETE FROM cart_items WHERE user_id = ?`).run(guard.auth.user.id);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "order.cart_created",
      targetType: "order",
      targetId: orderId,
      reason: `สร้างคำสั่งซื้อจากตะกร้า ${orderNo} (${pricedItems.length} เกม)`,
    });
  });

  const order = await db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
  return NextResponse.json({ order, itemCount: pricedItems.length, deduplicated: false }, { status: 201 });
}
