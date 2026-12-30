import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

/**
 * POST /api/admin/payouts (Section 06)
 * Aggregates verified unsettled seller ledger entries (payout_id IS NULL) into a payout batch.
 * Prevents double payouts by atomically tagging included ledger entries with payout_id.
 */
export async function POST(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    sellerId?: string;
    periodStart?: string;
    periodEnd?: string;
  };
  const sellerId = (body.sellerId ?? "").trim();
  if (!sellerId) {
    return NextResponse.json({ error: "กรุณาระบุร้านผู้พัฒนาที่จะสร้างรอบจ่าย" }, { status: 400 });
  }

  const db = getDb();
  const seller = await db.prepare(`SELECT id, studio_name, status FROM sellers WHERE id = ?`).get(sellerId) as
    | { id: string; studio_name: string; status: string }
    | undefined;
  if (!seller) {
    return NextResponse.json({ error: "ไม่พบร้านผู้พัฒนา" }, { status: 404 });
  }

  const unsettled = await db
    .prepare(
      `SELECT * FROM ledger_entries
       WHERE seller_id = ? AND payout_id IS NULL
         AND entry_type IN ('sale_gross', 'platform_commission', 'seller_earning', 'refund_reversal_gross', 'refund_reversal_commission', 'refund_reversal_seller')`
    )
    .all(seller.id) as { id: string; entry_type: string; amount_satang: number }[];

  if (unsettled.length === 0) {
    return NextResponse.json(
      { error: "ไม่มียอดรอจ่ายที่ยังไม่ได้จัดเข้ารอบจ่ายสำหรับร้านนี้" },
      { status: 400 }
    );
  }

  let grossSatang = 0;
  let refundSatang = 0;
  let platformFeeSatang = 0;
  let netPayoutSatang = 0;

  for (const e of unsettled) {
    if (e.entry_type === "sale_gross") grossSatang += e.amount_satang;
    if (e.entry_type === "refund_reversal_gross") refundSatang += Math.abs(e.amount_satang);
    if (e.entry_type === "platform_commission" || e.entry_type === "refund_reversal_commission") {
      platformFeeSatang += e.amount_satang;
    }
    if (e.entry_type === "seller_earning" || e.entry_type === "refund_reversal_seller") {
      netPayoutSatang += e.amount_satang;
    }
  }

  if (netPayoutSatang <= 0) {
    return NextResponse.json(
      { error: "ยอดสุทธิรอจ่ายไม่เป็นบวก (อาจมีการคืนเงินหักกลบ) ยังไม่สามารถสร้างรอบโอนได้" },
      { status: 400 }
    );
  }

  const payoutId = newId();
  const now = nowIso();
  const payoutNo = `PO-MOCK-${Date.now().toString().slice(-6)}`;
  const periodStart = body.periodStart || now.slice(0, 10);
  const periodEnd = body.periodEnd || now.slice(0, 10);

  await withTransaction(db, async () => {
    await db.prepare(
      `INSERT INTO payouts (id, payout_no, seller_id, period_start, period_end, gross_satang, refund_satang, platform_fee_satang, net_payout_satang, status, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    ).run(
      payoutId,
      payoutNo,
      seller.id,
      periodStart,
      periodEnd,
      grossSatang,
      refundSatang,
      platformFeeSatang,
      netPayoutSatang,
      guard.auth.user.id,
      now
    );

    const tagLedger = db.prepare(`UPDATE ledger_entries SET payout_id = ? WHERE id = ? AND payout_id IS NULL`);
    for (const e of unsettled) {
      await tagLedger.run(payoutId, e.id);
    }

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "admin.payout_batch_created",
      targetType: "payout",
      targetId: payoutId,
      reason: `สร้างรอบจ่ายจำลอง ${payoutNo} ให้ ${seller.studio_name} (ยังไม่มีการโอนเงินจริงใน Phase 1)`,
      diff: { netPayoutSatang, entryCount: unsettled.length },
    });
  });

  const payout = await db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(payoutId);
  return NextResponse.json({ payout }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    payoutId?: string;
    status?: "paid" | "failed";
    transferRef?: string;
  };
  const db = getDb();
  const payout = await db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(body.payoutId ?? "") as
    | { id: string; payout_no: string; status: string }
    | undefined;

  if (!payout) {
    return NextResponse.json({ error: "ไม่พบรอบจ่าย" }, { status: 404 });
  }
  if (payout.status === "paid") {
    return NextResponse.json({ error: "รอบจ่ายนี้ยืนยันการโอนไปแล้ว ไม่สามารถยืนยันซ้ำได้" }, { status: 409 });
  }

  const nextStatus = body.status === "failed" ? "failed" : "paid";
  const ref = (body.transferRef ?? "").trim() || `MOCK-REF-${Date.now().toString().slice(-6)}`;
  const now = nowIso();

  await db.prepare(
    `UPDATE payouts SET status = ?, provider_transfer_ref = ?, paid_at = ? WHERE id = ?`
  ).run(nextStatus, ref, nextStatus === "paid" ? now : null, payout.id);

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: `admin.payout_${nextStatus}`,
    targetType: "payout",
    targetId: payout.id,
    reason: `อัปเดตรอบจ่าย ${payout.payout_no} เป็น ${nextStatus} (อ้างอิง: ${ref})`,
  });

  const updated = await db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(payout.id);
  return NextResponse.json({ payout: updated });
}
