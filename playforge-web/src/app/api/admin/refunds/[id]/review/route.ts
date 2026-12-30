import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    decision?: "approved" | "rejected";
    reason?: string;
  };
  const decision = body.decision;
  const reason = (body.reason ?? "").trim();

  if (!decision || !["approved", "rejected"].includes(decision)) {
    return NextResponse.json({ error: "ผลการพิจารณาคืนเงินไม่ถูกต้อง" }, { status: 400 });
  }
  if (reason.length < 3) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการพิจารณาอย่างน้อย 3 ตัวอักษร" }, { status: 400 });
  }

  const db = getDb();
  const refund = await db
    .prepare(
      `SELECT r.*, o.order_no, o.status as order_status, o.is_mock, oi.game_id, oi.unit_price_satang,
              oi.platform_fee_satang, oi.seller_net_satang, g.seller_id
       FROM refunds r
       JOIN orders o ON o.id = r.order_id
       JOIN order_items oi ON oi.order_id = o.id
       JOIN games g ON g.id = oi.game_id
       WHERE r.id = ?`
    )
    .get(id) as
    | {
        id: string;
        order_id: string;
        order_no: string;
        order_status: string;
        is_mock: number;
        status: string;
        amount_satang: number;
        timing_bucket: string;
        game_id: string;
        unit_price_satang: number;
        platform_fee_satang: number;
        seller_net_satang: number;
        seller_id: string;
      }
    | undefined;

  if (!refund) {
    return NextResponse.json({ error: "ไม่พบคำขอคืนเงิน" }, { status: 404 });
  }
  // Anti-double-refund guard
  if (refund.status !== "requested") {
    return NextResponse.json(
      { error: `คำขอคืนเงินนี้ถูกพิจารณาแล้ว (สถานะ: ${refund.status}) ไม่สามารถหักซ้ำได้` },
      { status: 409 }
    );
  }
  if (decision === "approved" && refund.order_status === "refunded") {
    return NextResponse.json(
      { error: "คำสั่งซื้อนี้ถูกคืนเงินไปแล้ว ไม่สามารถคืนซ้ำได้" },
      { status: 409 }
    );
  }

  const now = nowIso();
  await withTransaction(db, async () => {
    await db.prepare(
      `UPDATE refunds SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?`
    ).run(decision, guard.auth.user.id, reason, now, refund.id);

    if (decision === "approved") {
      await db.prepare(`UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?`).run(
        now,
        refund.order_id
      );
      await db.prepare(`UPDATE payments SET status = 'refunded', updated_at = ? WHERE order_id = ?`).run(
        now,
        refund.order_id
      );

      // Revoke entitlement immediately -> blocks all future download & web-play links!
      await db.prepare(
        `UPDATE entitlements SET status = 'revoked', revoked_at = ?, revoke_reason = ? WHERE order_id = ?`
      ).run(now, `อนุมัติคืนเงิน (${refund.order_no}): ${reason}`, refund.order_id);

      // Fetch original ledger entries so reversing entries reference them explicitly
      const origGross = await db
        .prepare(`SELECT id FROM ledger_entries WHERE order_id = ? AND entry_type = 'sale_gross'`)
        .get(refund.order_id) as { id: string } | undefined;
      const origComm = await db
        .prepare(`SELECT id FROM ledger_entries WHERE order_id = ? AND entry_type = 'platform_commission'`)
        .get(refund.order_id) as { id: string } | undefined;
      const origSeller = await db
        .prepare(`SELECT id FROM ledger_entries WHERE order_id = ? AND entry_type = 'seller_earning'`)
        .get(refund.order_id) as { id: string } | undefined;

      const insertRev = db.prepare(
        `INSERT INTO ledger_entries (id, order_id, refund_id, payout_id, seller_id, entry_type, amount_satang, currency, reference_entry_id, note, is_mock, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 'THB', ?, ?, ?, ?)`
      );

      await insertRev.run(
        newId(),
        refund.order_id,
        refund.id,
        refund.seller_id,
        "refund_reversal_gross",
        -refund.unit_price_satang,
        origGross?.id ?? null,
        `กลับรายการยอดขายจากการคืนเงิน (${refund.timing_bucket})`,
        refund.is_mock,
        now
      );
      await insertRev.run(
        newId(),
        refund.order_id,
        refund.id,
        refund.seller_id,
        "refund_reversal_commission",
        -refund.platform_fee_satang,
        origComm?.id ?? null,
        `กลับรายการค่าบริการแพลตฟอร์มจากการคืนเงิน`,
        refund.is_mock,
        now
      );
      await insertRev.run(
        newId(),
        refund.order_id,
        refund.id,
        refund.seller_id,
        "refund_reversal_seller",
        -refund.seller_net_satang,
        origSeller?.id ?? null,
        `กลับรายการส่วนแบ่งผู้ขาย (${refund.timing_bucket === "after_payout" ? "หักยอดรอบจ่ายถัดไป" : "หักก่อนจ่าย"})`,
        refund.is_mock,
        now
      );
    }

    await db.prepare(
      `INSERT INTO reviews (id, target_type, target_id, reviewer_id, decision, reason, created_at)
       VALUES (?, 'refund', ?, ?, ?, ?, ?)`
    ).run(newId(), refund.id, guard.auth.user.id, decision, reason, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: `admin.refund_${decision}`,
      targetType: "refund",
      targetId: refund.id,
      reason,
      diff: { orderId: refund.order_id, timingBucket: refund.timing_bucket },
    });
  });

  const updated = await db.prepare(`SELECT * FROM refunds WHERE id = ?`).get(refund.id);
  return NextResponse.json({ refund: updated });
}
