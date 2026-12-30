import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const order = await db
    .prepare(
      `SELECT o.*, oi.game_id, oi.game_title_snapshot, oi.unit_price_satang, oi.platform_fee_satang, oi.seller_net_satang, oi.platform_coverage_snapshot,
              p.payment_method, p.status as payment_status, p.provider_payment_id
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.id = ?`
    )
    .get(id) as ({ buyer_id: string } & Record<string, unknown>) | undefined;

  if (!order) {
    return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
  }
  if (order.buyer_id !== guard.auth.user.id && guard.auth.user.role !== "admin") {
    return NextResponse.json({ error: "ไม่อนุญาตให้ดูคำสั่งซื้อของบัญชีอื่น" }, { status: 403 });
  }

  const entitlement = await db
    .prepare(`SELECT * FROM entitlements WHERE order_id = ?`)
    .get(id);

  return NextResponse.json({ order, entitlement: entitlement ?? null });
}
