import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";

export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();

  const sellers = await db
    .prepare(
      `SELECT s.*, p.email as user_email, p.display_name as user_display_name
       FROM sellers s
       JOIN profiles p ON p.id = s.user_id
       ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC`
    )
    .all();

  const games = await db
    .prepare(
      `SELECT g.*, s.studio_name
       FROM games g
       JOIN sellers s ON s.id = g.seller_id
       ORDER BY CASE g.status WHEN 'pending_review' THEN 0 WHEN 'revision_requested' THEN 1 ELSE 2 END, g.updated_at DESC`
    )
    .all();

  const builds = await db
    .prepare(
      `SELECT b.*, g.title as game_title, g.game_code, s.studio_name
       FROM builds b
       JOIN games g ON g.id = b.game_id
       JOIN sellers s ON s.id = g.seller_id
       ORDER BY CASE b.review_status WHEN 'pending' THEN 0 ELSE 1 END, b.created_at DESC`
    )
    .all();

  const refunds = await db
    .prepare(
      `SELECT r.*, o.order_no, o.total_satang, oi.game_title_snapshot, p.email as buyer_email, p.display_name as buyer_name
       FROM refunds r
       JOIN orders o ON o.id = r.order_id
       JOIN order_items oi ON oi.order_id = o.id
       JOIN profiles p ON p.id = r.buyer_id
       ORDER BY CASE r.status WHEN 'requested' THEN 0 ELSE 1 END, r.created_at DESC`
    )
    .all();

  const issueReports = await db
    .prepare(
      `SELECT ir.*, g.title as game_title, p.email as reporter_email
       FROM issue_reports ir
       JOIN games g ON g.id = ir.game_id
       LEFT JOIN profiles p ON p.id = ir.reporter_id
       ORDER BY ir.created_at DESC
       LIMIT 50`
    )
    .all();

  return NextResponse.json({
    sellers,
    games,
    builds,
    refunds,
    issueReports,
  });
}
