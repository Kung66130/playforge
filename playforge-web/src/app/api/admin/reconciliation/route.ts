import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

/**
 * GET /api/admin/reconciliation (Weeks 12 & 13)
 * Verifies satang-exact accounting integrity across orders, payments, ledger_entries, and entitlements.
 * Also lists disputes/chargebacks.
 */
export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();

  const orderTotals = await db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status IN ('paid', 'refunded') THEN total_satang ELSE 0 END), 0) as settled_orders_satang,
        COALESCE(SUM(CASE WHEN status = 'refunded' THEN total_satang ELSE 0 END), 0) as refunded_orders_satang
       FROM orders`
    )
    .get() as { settled_orders_satang: number; refunded_orders_satang: number };

  const ledgerTotals = await db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'sale_gross' THEN amount_satang ELSE 0 END), 0) as ledger_gross,
        COALESCE(SUM(CASE WHEN entry_type = 'platform_commission' THEN amount_satang ELSE 0 END), 0) as ledger_commission,
        COALESCE(SUM(CASE WHEN entry_type = 'seller_earning' THEN amount_satang ELSE 0 END), 0) as ledger_seller,
        COALESCE(SUM(CASE WHEN entry_type = 'refund_reversal_gross' THEN ABS(amount_satang) ELSE 0 END), 0) as ledger_refund_gross
       FROM ledger_entries`
    )
    .get() as {
    ledger_gross: number;
    ledger_commission: number;
    ledger_seller: number;
    ledger_refund_gross: number;
  };

  const orphanEntitlements = await db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM entitlements e
       JOIN orders o ON o.id = e.order_id
       WHERE e.status = 'active' AND o.status != 'paid'`
    )
    .get() as { cnt: number };

  const checks = [
    {
      id: "orders_match_ledger_gross",
      label: "ยอดคำสั่งซื้อที่ชำระสำเร็จตรงกับบัญชี sale_gross (หน่วยสตางค์)",
      passed: orderTotals.settled_orders_satang === ledgerTotals.ledger_gross,
      expectedSatang: orderTotals.settled_orders_satang,
      actualSatang: ledgerTotals.ledger_gross,
    },
    {
      id: "split_conservation",
      label: "ผลรวมส่วนแบ่งแพลตฟอร์ม + ส่วนแบ่งผู้ขาย ตรงกับยอดขายรวมเป๊ะ",
      passed: ledgerTotals.ledger_commission + ledgerTotals.ledger_seller === ledgerTotals.ledger_gross,
      expectedSatang: ledgerTotals.ledger_gross,
      actualSatang: ledgerTotals.ledger_commission + ledgerTotals.ledger_seller,
    },
    {
      id: "refunds_match_reversals",
      label: "ยอดคำสั่งซื้อที่คืนเงินตรงกับรายการกลับบัญชี (refund_reversal_gross)",
      passed: orderTotals.refunded_orders_satang === ledgerTotals.ledger_refund_gross,
      expectedSatang: orderTotals.refunded_orders_satang,
      actualSatang: ledgerTotals.ledger_refund_gross,
    },
    {
      id: "zero_orphan_entitlements",
      label: "ไม่มีสิทธิ์ใช้งานค้างอยู่ในคำสั่งซื้อที่ยังไม่จ่ายหรือคืนเงินแล้ว",
      passed: (orphanEntitlements.cnt ?? 0) === 0,
      expectedSatang: 0,
      actualSatang: orphanEntitlements.cnt ?? 0,
    },
  ];

  const disputes = await db
    .prepare(
      `SELECT d.*, o.order_no, oi.game_title_snapshot, p.email as buyer_email
       FROM disputes d
       JOIN orders o ON o.id = d.order_id
       JOIN order_items oi ON oi.order_id = o.id
       JOIN profiles p ON p.id = o.buyer_id
       ORDER BY d.created_at DESC`
    )
    .all();

  return NextResponse.json({
    allBalanced: checks.every((c) => c.passed),
    checks,
    disputes,
  });
}

export async function POST(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    orderId?: string;
    reason?: string;
    providerDisputeRef?: string;
  };
  const db = getDb();
  const order = await db
    .prepare(`SELECT id, order_no, total_satang FROM orders WHERE id = ? OR order_no = ?`)
    .get(body.orderId ?? "", body.orderId ?? "") as
    | { id: string; order_no: string; total_satang: number }
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "ไม่พบคำสั่งซื้อสำหรับเปิดข้อพิพาท" }, { status: 404 });
  }
  const reason = (body.reason ?? "").trim() || "จำลองข้อพิพาท Chargeback จากผู้ให้บริการรับชำระเงิน";
  const ref = (body.providerDisputeRef ?? "").trim() || `DSP-MOCK-${Date.now().toString().slice(-6)}`;
  const id = newId();
  const now = nowIso();

  await db.prepare(
    `INSERT INTO disputes (id, order_id, provider_dispute_ref, reason, amount_satang, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`
  ).run(id, order.id, ref, reason, order.total_satang, now, now);

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: "admin.dispute_recorded",
    targetType: "order",
    targetId: order.id,
    reason: `บันทึกข้อพิพาท ${ref} (${order.order_no}): ${reason}`,
  });

  const created = await db.prepare(`SELECT * FROM disputes WHERE id = ?`).get(id);
  return NextResponse.json({ dispute: created }, { status: 201 });
}
