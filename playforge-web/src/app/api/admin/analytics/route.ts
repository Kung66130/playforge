import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";

export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();

  // Strictly separate Real vs Mock counts (Week 8 Closed Beta requirement)
  const accountStats = await db
    .prepare(
      `SELECT
        SUM(CASE WHEN is_mock = 0 THEN 1 ELSE 0 END) as real_users,
        SUM(CASE WHEN is_mock = 1 THEN 1 ELSE 0 END) as mock_users
       FROM profiles`
    )
    .get() as { real_users: number; mock_users: number };

  const sellerStats = await db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'approved' AND is_mock = 0 THEN 1 ELSE 0 END) as real_approved_sellers,
        SUM(CASE WHEN status = 'approved' AND is_mock = 1 THEN 1 ELSE 0 END) as mock_approved_sellers
       FROM sellers`
    )
    .get() as { real_approved_sellers: number; mock_approved_sellers: number };

  const gameStats = await db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'published' AND is_mock = 0 THEN 1 ELSE 0 END) as real_published_games,
        SUM(CASE WHEN status = 'published' AND is_mock = 1 THEN 1 ELSE 0 END) as mock_published_games
       FROM games`
    )
    .get() as { real_published_games: number; mock_published_games: number };

  const funnelRows = await db
    .prepare(
      `SELECT event_type, is_mock, COUNT(*) as cnt
       FROM telemetry_events
       GROUP BY event_type, is_mock`
    )
    .all() as { event_type: string; is_mock: number; cnt: number }[];

  const orderSummary = await db
    .prepare(
      `SELECT is_mock,
              COUNT(*) as total_orders,
              SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid_orders,
              SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) as refunded_orders,
              COALESCE(SUM(CASE WHEN status = 'paid' THEN total_satang ELSE 0 END), 0) as paid_gmv_satang
       FROM orders
       GROUP BY is_mock`
    )
    .all() as {
    is_mock: number;
    total_orders: number;
    paid_orders: number;
    refunded_orders: number;
    paid_gmv_satang: number;
  }[];

  const auditLogs = await db
    .prepare(
      `SELECT a.*, p.email as actor_email, p.display_name as actor_name
       FROM audit_logs a
       LEFT JOIN profiles p ON p.id = a.actor_id
       ORDER BY a.created_at DESC
       LIMIT 100`
    )
    .all();

  return NextResponse.json({
    targets: {
      publishedGamesTarget: 5,
      approvedDevelopersTarget: 3,
      closedBetaTestersTarget: 30,
    },
    accounts: {
      real: accountStats.real_users ?? 0,
      mock: accountStats.mock_users ?? 0,
    },
    sellers: {
      realApproved: sellerStats.real_approved_sellers ?? 0,
      mockApproved: sellerStats.mock_approved_sellers ?? 0,
    },
    games: {
      realPublished: gameStats.real_published_games ?? 0,
      mockPublished: gameStats.mock_published_games ?? 0,
    },
    funnel: funnelRows,
    orders: orderSummary,
    auditLogs,
  });
}
