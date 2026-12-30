import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export function signWebhookPayload(rawBody: string): string {
  return crypto
    .createHmac("sha256", APP_CONFIG.webhookSecret)
    .update(rawBody)
    .digest("hex");
}

function verifySignature(rawBody: string, headerSig: string | null): boolean {
  if (!headerSig) return false;
  const expected = signWebhookPayload(rawBody);
  const a = Buffer.from(headerSig.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Authoritative Payment Webhook (Section 06).
 * - Verifies HMAC signature
 * - Deduplicates by (provider, provider_event_id)
 * - Verifies order existence, exact integer satang amount, and currency THB
 * - Atomically updates order + payment + immutable ledger entries + single entitlement
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-playforge-signature");
  const sigValid = verifySignature(rawBody, signature);

  let payload: {
    provider?: string;
    eventId?: string;
    eventType?: "payment.succeeded" | "payment.failed" | "payment.cancelled";
    orderId?: string;
    amountSatang?: number;
    currency?: string;
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const provider = (payload.provider ?? "mock_psp").trim();
  const eventId = (payload.eventId ?? "").trim();
  const eventType = payload.eventType;
  const orderId = (payload.orderId ?? "").trim();

  if (!eventId || !eventType || !orderId) {
    return NextResponse.json({ error: "Missing required webhook fields" }, { status: 400 });
  }

  const db = getDb();
  const now = nowIso();

  if (!sigValid) {
    await writeAuditLog(db, {
      actorId: null,
      actorRole: "webhook",
      action: "payment.webhook_invalid_signature",
      targetType: "order",
      targetId: orderId,
      reason: `ปฏิเสธ Webhook event=${eventId} ลายเซ็นไม่ถูกต้อง`,
    });
    return NextResponse.json({ error: "ลายเซ็น Webhook ไม่ถูกต้อง" }, { status: 401 });
  }

  // Idempotent event deduplication check
  const existingEvt = await db
    .prepare(`SELECT id, processed FROM payment_events WHERE provider = ? AND provider_event_id = ?`)
    .get(provider, eventId) as { id: string; processed: number } | undefined;

  if (existingEvt) {
    return NextResponse.json({
      ok: true,
      deduplicated: true,
      message: "เหตุการณ์นี้ถูกประมวลผลแล้ว ไม่สร้างสิทธิ์หรือบัญชีซ้ำ",
    });
  }

  const order = await db
    .prepare(
      `SELECT o.*, p.id as payment_id, p.provider_fee_satang
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.id = ?`
    )
    .get(orderId) as
    | {
        id: string;
        order_no: string;
        buyer_id: string;
        status: string;
        total_satang: number;
        currency: string;
        is_mock: number;
        payment_id: string | null;
        provider_fee_satang: number;
      }
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "ไม่พบคำสั่งซื้อตามเลขที่ระบุ" }, { status: 404 });
  }

  const orderItems = await db
    .prepare(
      `SELECT oi.game_id, oi.unit_price_satang, oi.platform_fee_satang, oi.seller_net_satang, g.seller_id
       FROM order_items oi
       JOIN games g ON g.id = oi.game_id
       WHERE oi.order_id = ?`
    )
    .all(order.id) as {
    game_id: string;
    unit_price_satang: number;
    platform_fee_satang: number;
    seller_net_satang: number;
    seller_id: string;
  }[];

  // Verify currency & amount on payment.succeeded
  if (
    eventType === "payment.succeeded" &&
    (payload.currency !== order.currency || Number(payload.amountSatang) !== order.total_satang)
  ) {
    await db.prepare(
      `INSERT INTO payment_events (id, provider, provider_event_id, order_id, event_type, signature_valid, processed, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)`
    ).run(newId(), provider, eventId, order.id, eventType, rawBody, now);

    await writeAuditLog(db, {
      actorId: null,
      actorRole: "webhook",
      action: "payment.mismatch_rejected",
      targetType: "order",
      targetId: order.id,
      reason: `ยอดหรือสกุลเงินไม่ตรง (ได้ ${payload.amountSatang} ${payload.currency}, ต้องการ ${order.total_satang} ${order.currency})`,
    });

    return NextResponse.json(
      { error: "ยอดชำระหรือสกุลเงินไม่ตรงกับคำสั่งซื้อ — ไม่ให้สิทธิ์" },
      { status: 400 }
    );
  }

  const outcome = await withTransaction(db, async () => {
    await db.prepare(
      `INSERT INTO payment_events (id, provider, provider_event_id, order_id, event_type, signature_valid, processed, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)`
    ).run(newId(), provider, eventId, order.id, eventType, rawBody, now);

    // Out-of-order guard: do not downgrade an already paid or refunded order
    if (order.status === "paid" || order.status === "refunded") {
      return { status: order.status, alreadyFinalized: true };
    }

    if (eventType === "payment.succeeded") {
      await db.prepare(`UPDATE orders SET status = 'paid', updated_at = ? WHERE id = ?`).run(now, order.id);
      if (order.payment_id) {
        await db.prepare(
          `UPDATE payments SET status = 'succeeded', raw_payload_json = ?, updated_at = ? WHERE id = ?`
        ).run(rawBody, now, order.payment_id);
      }

      // Grant 1 entitlement + satang ledger entries for EVERY game in this order (supports multi-game cart!)
      const insEnt = db.prepare(
        `INSERT OR IGNORE INTO entitlements (id, user_id, game_id, order_id, status, granted_at)
         VALUES (?, ?, ?, ?, 'active', ?)`
      );
      const insertLedger = db.prepare(
        `INSERT INTO ledger_entries (id, order_id, refund_id, payout_id, seller_id, entry_type, amount_satang, currency, reference_entry_id, note, is_mock, created_at)
         VALUES (?, ?, NULL, NULL, ?, ?, ?, 'THB', NULL, ?, ?, ?)`
      );
      const insTel = db.prepare(
        `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
         VALUES (?, 'purchase_complete', ?, ?, ?, '{}', ?)`
      );

      for (let i = 0; i < orderItems.length; i++) {
        const item = orderItems[i];
        await insEnt.run(newId(), order.buyer_id, item.game_id, order.id, now);
        await insertLedger.run(newId(), order.id, item.seller_id, "sale_gross", item.unit_price_satang, `ยอดขาย ${order.order_no}`, order.is_mock, now);
        await insertLedger.run(newId(), order.id, item.seller_id, "platform_commission", item.platform_fee_satang, `ค่าบริการแพลตฟอร์ม ${order.order_no}`, order.is_mock, now);
        await insertLedger.run(newId(), order.id, item.seller_id, "seller_earning", item.seller_net_satang, `ส่วนแบ่งผู้ขาย ${order.order_no}`, order.is_mock, now);
        if (i === 0 && order.provider_fee_satang > 0) {
          await insertLedger.run(newId(), order.id, item.seller_id, "payment_fee", -order.provider_fee_satang, `ต้นทุนรับชำระ ${order.order_no}`, order.is_mock, now);
        }
        await insTel.run(newId(), order.buyer_id, item.game_id, order.is_mock, now);
      }

      await writeAuditLog(db, {
        actorId: order.buyer_id,
        actorRole: "webhook",
        action: "payment.settled_and_entitled",
        targetType: "order",
        targetId: order.id,
        reason: `ยืนยันชำระเงิน ${order.order_no} สำเร็จและออกสิทธิ์ในธุรกรรมเดียว`,
      });

      return { status: "paid", alreadyFinalized: false };
    }

    const nextStatus = eventType === "payment.failed" ? "failed" : "cancelled";
    await db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`).run(nextStatus, now, order.id);
    if (order.payment_id) {
      await db.prepare(
        `UPDATE payments SET status = ?, raw_payload_json = ?, updated_at = ? WHERE id = ?`
      ).run(nextStatus, rawBody, now, order.payment_id);
    }

    await writeAuditLog(db, {
      actorId: order.buyer_id,
      actorRole: "webhook",
      action: `payment.${nextStatus}`,
      targetType: "order",
      targetId: order.id,
      reason: `อัปเดตสถานะคำสั่งซื้อเป็น ${nextStatus} (ไม่มีการออกสิทธิ์)`,
    });

    return { status: nextStatus, alreadyFinalized: false };
  });

  return NextResponse.json({ ok: true, deduplicated: false, ...outcome });
}
