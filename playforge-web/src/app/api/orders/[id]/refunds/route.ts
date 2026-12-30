import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const order = await db
    .prepare(`SELECT id, order_no, buyer_id, status, total_satang FROM orders WHERE id = ?`)
    .get(id) as
    | { id: string; order_no: string; buyer_id: string; status: string; total_satang: number }
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
  }
  if (order.buyer_id !== guard.auth.user.id) {
    return NextResponse.json({ error: "ไม่สามารถขอคืนเงินแทนบัญชีอื่นได้" }, { status: 403 });
  }
  if (order.total_satang === 0) {
    return NextResponse.json({error:"รายการเกมฟรีไม่มียอดชำระให้คืน"}, {status:409});
  }
  if (order.status !== "paid") {
    return NextResponse.json(
      { error: "ขอคืนเงินได้เฉพาะคำสั่งซื้อที่ชำระสำเร็จแล้วเท่านั้น" },
      { status: 400 }
    );
  }

  const existingRefund = await db
    .prepare(`SELECT id, status FROM refunds WHERE order_id = ? AND status IN ('requested', 'approved')`)
    .get(order.id) as { id: string; status: string } | undefined;

  if (existingRefund) {
    return NextResponse.json(
      { error: "คำสั่งซื้อนี้มีคำขอคืนเงินอยู่แล้ว ไม่สามารถส่งซ้ำได้" },
      { status: 409 }
    );
  }

  const body = (await request.json()) as { reason?: string };
  const reason = (body.reason ?? "").trim();
  if (reason.length < 5) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการขอคืนเงินอย่างน้อย 5 ตัวอักษร" }, { status: 400 });
  }

  // Classify whether seller earning for this order was already included in a payout batch
  const paidLedger = await db
    .prepare(
      `SELECT id FROM ledger_entries WHERE order_id = ? AND entry_type = 'seller_earning' AND payout_id IS NOT NULL`
    )
    .get(order.id);
  const timingBucket = paidLedger ? "after_payout" : "before_payout";

  const refundId = newId();
  const now = nowIso();
  await db.prepare(
    `INSERT INTO refunds (id, order_id, buyer_id, amount_satang, reason, status, timing_bucket, created_at)
     VALUES (?, ?, ?, ?, ?, 'requested', ?, ?)`
  ).run(refundId, order.id, guard.auth.user.id, order.total_satang, reason, timingBucket, now);

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: "refund.requested",
    targetType: "refund",
    targetId: refundId,
    reason: `ผู้ซื้อยื่นคำขอคืนเงิน ${order.order_no}: ${reason}`,
  });

  const created = await db.prepare(`SELECT * FROM refunds WHERE id = ?`).get(refundId);
  return NextResponse.json({ refund: created }, { status: 201 });
}
