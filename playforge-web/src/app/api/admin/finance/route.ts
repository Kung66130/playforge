import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";

export async function GET(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const orderQuery = (searchParams.get("orderNo") ?? "").trim();
  const format = searchParams.get("format");

  const db = getDb();
  const orders = (
    orderQuery
      ? await db
          .prepare(
            `SELECT o.*, oi.game_title_snapshot, oi.platform_fee_satang, oi.seller_net_satang,
                    p.provider, p.provider_payment_id, p.payment_method, p.status as payment_status, p.provider_fee_satang,
                    u.email as buyer_email, s.id as seller_id, s.studio_name
             FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             JOIN games g ON g.id = oi.game_id
             JOIN sellers s ON s.id = g.seller_id
             JOIN profiles u ON u.id = o.buyer_id
             LEFT JOIN payments p ON p.order_id = o.id
             WHERE o.order_no LIKE ?
             ORDER BY o.created_at DESC`
          )
          .all(`%${orderQuery}%`)
      : await db
          .prepare(
            `SELECT o.*, oi.game_title_snapshot, oi.platform_fee_satang, oi.seller_net_satang,
                    p.provider, p.provider_payment_id, p.payment_method, p.status as payment_status, p.provider_fee_satang,
                    u.email as buyer_email, s.id as seller_id, s.studio_name
             FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             JOIN games g ON g.id = oi.game_id
             JOIN sellers s ON s.id = g.seller_id
             JOIN profiles u ON u.id = o.buyer_id
             LEFT JOIN payments p ON p.order_id = o.id
             ORDER BY o.created_at DESC
             LIMIT 100`
          )
          .all()
  ) as Record<string, unknown>[];

  if (format === "csv") {
    const header = [
      "order_no",
      "created_at",
      "status",
      "buyer_email",
      "studio_name",
      "game_title",
      "total_baht",
      "platform_fee_baht",
      "seller_net_baht",
      "payment_method",
      "is_mock",
    ];
    const lines = [header.join(",")];
    for (const o of orders) {
      const cols = [
        o.order_no,
        o.created_at,
        o.status,
        o.buyer_email,
        o.studio_name,
        o.game_title_snapshot,
        (Number(o.total_satang) / 100).toFixed(2),
        (Number(o.platform_fee_satang) / 100).toFixed(2),
        (Number(o.seller_net_satang) / 100).toFixed(2),
        o.payment_method ?? "",
        o.is_mock ? "mock" : "real",
      ].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`);
      lines.push(cols.join(","));
    }
    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="playforge-finance-report.csv"`,
      },
    });
  }

  const paymentEvents = await db
    .prepare(`SELECT * FROM payment_events ORDER BY created_at DESC LIMIT 50`)
    .all();

  const sellerBalances = await db
    .prepare(
      `SELECT s.id as seller_id, s.studio_name, s.status,
              COALESCE(SUM(CASE WHEN l.entry_type IN ('seller_earning', 'refund_reversal_seller') AND l.payout_id IS NULL THEN l.amount_satang ELSE 0 END), 0) as unsettled_satang,
              COALESCE(SUM(CASE WHEN l.entry_type IN ('seller_earning', 'refund_reversal_seller') AND l.payout_id IS NOT NULL THEN l.amount_satang ELSE 0 END), 0) as settled_satang
       FROM sellers s
       LEFT JOIN ledger_entries l ON l.seller_id = s.id
       WHERE s.status = 'approved'
       GROUP BY s.id
       ORDER BY unsettled_satang DESC`
    )
    .all();

  const payouts = await db
    .prepare(
      `SELECT p.*, s.studio_name
       FROM payouts p
       JOIN sellers s ON s.id = p.seller_id
       ORDER BY p.created_at DESC`
    )
    .all();

  return NextResponse.json({
    orders,
    paymentEvents,
    sellerBalances,
    payouts,
  });
}
