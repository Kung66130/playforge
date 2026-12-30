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

export async function GET() {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const orders = await db
    .prepare(
      `SELECT o.*, oi.game_id, oi.game_title_snapshot, oi.unit_price_satang, oi.platform_coverage_snapshot,
              g.slug as game_slug, p.payment_method, p.status as payment_status,
              r.id as refund_id, r.status as refund_status, r.reason as refund_reason, r.review_note as refund_review_note
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN games g ON g.id = oi.game_id
       LEFT JOIN payments p ON p.order_id = o.id
       LEFT JOIN refunds r ON r.order_id = o.id
       WHERE o.buyer_id = ?
       ORDER BY o.created_at DESC`
    )
    .all(guard.auth.user.id);

  return NextResponse.json({ orders });
}

export async function POST(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const gatewayCheck = checkPaymentGatewayReady();
    if (!gatewayCheck.ok) {
      return NextResponse.json(
        { error: gatewayCheck.error, code: "LIVE_PAYMENT_NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      gameId?: string;
      slug?: string;
      idempotencyKey?: string;
      paymentMethod?: string;
    };

    const controls = await getSystemControls();
    if (controls.checkoutPaused) {
      return NextResponse.json(
        {
          error:
            controls.checkoutPauseReason ||
            "ระบบปิดรับคำสั่งซื้อชั่วคราวเพื่อความปลอดภัยและตรวจสอบระบบ กรุณาลองใหม่ภายหลัง",
          code: "CHECKOUT_PAUSED",
        },
        { status: 503 }
      );
    }

    const db = getDb();
    const game = (
      body.gameId
        ? await db.prepare(`SELECT * FROM games WHERE id = ? AND status = 'published'`).get(body.gameId)
        : await db.prepare(`SELECT * FROM games WHERE slug = ? AND status = 'published'`).get(body.slug ?? "")
    ) as GameRow | undefined;

    if (!game) {
      return NextResponse.json({ error: "ไม่พบเกมที่เปิดจำหน่าย" }, { status: 404 });
    }

    // Week 10 & 16 guard: block checkout if seller KYC verification is required and not verified
    if (controls.requireVerifiedKycForCheckout) {
      const sellerKyc = await db
        .prepare(`SELECT kyc_status, studio_name FROM sellers WHERE id = ?`)
        .get(game.seller_id) as { kyc_status: string; studio_name: string } | undefined;
      if (!sellerKyc || sellerKyc.kyc_status !== "verified") {
        return NextResponse.json(
          {
            error: "ร้านผู้พัฒนาเกมนี้ยังไม่ผ่านการยืนยันตัวตน (KYC) จึงยังไม่เปิดรับการสั่งซื้อในโหมดจำกัด",
            code: "SELLER_KYC_REQUIRED",
          },
          { status: 403 }
        );
      }
    }

    // Week 16 guard: enforce daily transaction GMV cap if configured (> 0)
    if (controls.dailyGmvCapSatang > 0) {
      const todayGmv = await getTodayGmvSatang();
      if (todayGmv + game.price_satang > controls.dailyGmvCapSatang) {
        return NextResponse.json(
          {
            error: "ยอดธุรกรรมรวมวันนี้ถึงเพดานความปลอดภัยที่กำหนดไว้ชั่วคราว กรุณาลองใหม่พรุ่งนี้",
            code: "DAILY_CAP_EXCEEDED",
          },
          { status: 429 }
        );
      }
    }

    // Prevent buying a game the user already owns actively
    const existingEnt = await getActiveEntitlement(guard.auth.user.id, game.id);
    if (existingEnt) {
      return NextResponse.json(
        { error: "บัญชีนี้มีสิทธิ์เป็นเจ้าของเกมนี้อยู่แล้วในคลังเกม" },
        { status: 409 }
      );
    }

    const idempotencyKey =
      (body.idempotencyKey ?? "").trim() || `idem_${guard.auth.user.id}_${game.id}_${Date.now()}`;

    // Idempotency check: return existing order if the same key was already submitted
    const existingOrder = await db
      .prepare(`SELECT * FROM orders WHERE buyer_id = ? AND idempotency_key = ?`)
      .get(guard.auth.user.id, idempotencyKey) as { id: string } | undefined;

    if (existingOrder) {
      const orderDetail = await db
        .prepare(
          `SELECT o.*, oi.game_id, oi.game_title_snapshot, oi.unit_price_satang, oi.platform_coverage_snapshot
           FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE o.id = ?`
        )
        .get(existingOrder.id);
      return NextResponse.json({ order: orderDetail, deduplicated: true });
    }

    // Server-side authoritative pricing (honoring active promotions) & split snapshot
    if (game.price_satang === 0) {
      return NextResponse.json({error:"รับเกมฟรีจากหน้ารายละเอียดเกม"}, {status:409});
    }
    const activePromo = await getBestActivePromotionForGame(game.id);
    const priced = applyPromotionPrice(game.price_satang, activePromo);
    const split = computeOrderSplit(priced.finalPriceSatang, APP_CONFIG.defaultCommissionBps);
    const paymentMethod =
      body.paymentMethod === "card" ? "mock_card" : "mock_promptpay";
    const orderId = newId();
    const now = nowIso();
    const orderNo = `PF-${APP_CONFIG.paymentMode === "mock" ? "MOCK" : "LIVE"}-${Date.now().toString().slice(-6)}-${orderId.slice(0, 4).toUpperCase()}`;

    await withTransaction(db, async () => {
      await db.prepare(
        `INSERT INTO orders (id, order_no, buyer_id, idempotency_key, status, total_satang, currency, commission_bps, is_mock, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pending', ?, 'THB', ?, ?, ?, ?)`
      ).run(
        orderId,
        orderNo,
        guard.auth.user.id,
        idempotencyKey,
        split.totalSatang,
        split.commissionBps,
        guard.auth.user.is_mock || (APP_CONFIG.paymentMode === "mock" ? 1 : 0),
        now,
        now
      );

      await db.prepare(
        `INSERT INTO order_items (id, order_id, game_id, game_title_snapshot, unit_price_satang, commission_bps_snapshot, platform_fee_satang, seller_net_satang, platform_coverage_snapshot)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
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

      const providerFee =
        paymentMethod === "mock_card"
          ? Math.round(split.totalSatang * 0.0365) + 1000
          : Math.round(split.totalSatang * 0.0165);

      await db.prepare(
        `INSERT INTO payments (id, order_id, provider, provider_payment_id, payment_method, status, amount_satang, currency, provider_fee_satang, raw_payload_json, created_at, updated_at)
         VALUES (?, ?, 'mock_psp', ?, ?, 'pending', ?, 'THB', ?, '{}', ?, ?)`
      ).run(
        newId(),
        orderId,
        `mock_pay_${orderId.slice(0, 12)}`,
        paymentMethod,
        split.totalSatang,
        providerFee,
        now,
        now
      );

      await db.prepare(
        `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
         VALUES (?, 'checkout_start', ?, ?, ?, '{}', ?)`
      ).run(newId(), guard.auth.user.id, game.id, guard.auth.user.is_mock, now);

      await writeAuditLog(db, {
        actorId: guard.auth.user.id,
        actorRole: guard.auth.user.role,
        action: "order.created",
        targetType: "order",
        targetId: orderId,
        reason: `สร้างคำสั่งซื้อ ${orderNo} (รอผลชำระผ่าน Webhook)`,
      });
    });

    const created = await db
      .prepare(
        `SELECT o.*, oi.game_id, oi.game_title_snapshot, oi.unit_price_satang, oi.platform_coverage_snapshot
         FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE o.id = ?`
      )
      .get(orderId);

    return NextResponse.json({ order: created, deduplicated: false }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถสร้างคำสั่งซื้อได้" }, { status: 500 });
  }
}
