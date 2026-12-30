import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { getDb } from "@/lib/seed";

export async function GET(request: Request) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from") || "2000-01-01";
  const to = searchParams.get("to") || "2099-12-31";
  const requestedSellerId = searchParams.get("sellerId");

  // Strict cross-seller isolation: reject attempts to inspect another seller's ledger
  if (requestedSellerId && requestedSellerId !== guard.seller.id) {
    return NextResponse.json(
      { error: "ไม่อนุญาตให้ดูรายงานการเงินของร้านผู้พัฒนารายอื่น" },
      { status: 403 }
    );
  }

  const db = getDb();
  const entries = await db
    .prepare(
      `SELECT l.*, o.order_no, g.title as game_title
       FROM ledger_entries l
       LEFT JOIN orders o ON o.id = l.order_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN games g ON g.id = oi.game_id
       WHERE l.seller_id = ? AND substr(l.created_at, 1, 10) >= ? AND substr(l.created_at, 1, 10) <= ?
       ORDER BY l.created_at DESC`
    )
    .all(guard.seller.id, from, to) as {
    id: string;
    order_id: string | null;
    order_no: string | null;
    game_title: string | null;
    payout_id: string | null;
    entry_type: string;
    amount_satang: number;
    note: string;
    created_at: string;
  }[];

  let grossSalesSatang = 0;
  let refundsSatang = 0;
  let platformShareSatang = 0;
  let pendingPayoutSatang = 0;
  let paidOutSatang = 0;

  for (const e of entries) {
    if (e.entry_type === "sale_gross") grossSalesSatang += e.amount_satang;
    if (e.entry_type === "refund_reversal_gross") refundsSatang += Math.abs(e.amount_satang);
    if (e.entry_type === "platform_commission") platformShareSatang += e.amount_satang;
    if (e.entry_type === "refund_reversal_commission") platformShareSatang += e.amount_satang;
    if (e.entry_type === "seller_earning" || e.entry_type === "refund_reversal_seller") {
      if (e.payout_id) {
        paidOutSatang += e.amount_satang;
      } else {
        pendingPayoutSatang += e.amount_satang;
      }
    }
  }

  const payouts = await db
    .prepare(`SELECT * FROM payouts WHERE seller_id = ? ORDER BY created_at DESC`)
    .all(guard.seller.id);

  return NextResponse.json({
    sellerId: guard.seller.id,
    studioName: guard.seller.studio_name,
    range: { from, to },
    summary: {
      grossSalesSatang,
      refundsSatang,
      platformShareSatang,
      pendingPayoutSatang,
      paidOutSatang,
    },
    entries,
    payouts,
  });
}
