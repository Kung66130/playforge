import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/seed";
import type { BuildRow } from "@/lib/types";

export async function GET() {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const entitlements = await db
    .prepare(
      `SELECT e.id as entitlement_id, e.order_id, e.granted_at, e.status as entitlement_status,
              g.id as game_id, g.game_code, g.slug, g.title, g.tagline, g.cover_image_url, g.category, g.platform_coverage_note,
              s.studio_name, o.order_no
       FROM entitlements e
       JOIN games g ON g.id = e.game_id
       JOIN sellers s ON s.id = g.seller_id
       JOIN orders o ON o.id = e.order_id
       WHERE e.user_id = ? AND e.status = 'active'
       ORDER BY e.granted_at DESC`
    )
    .all(guard.auth.user.id) as {
    entitlement_id: string;
    order_id: string;
    granted_at: string;
    entitlement_status: string;
    game_id: string;
    game_code: string;
    slug: string;
    title: string;
    tagline: string;
    cover_image_url: string;
    category: string;
    platform_coverage_note: string;
    studio_name: string;
    order_no: string;
  }[];

  const items = await Promise.all(entitlements.map(async (item) => {
    const approvedBuilds = await db
      .prepare(
        `SELECT * FROM builds
         WHERE game_id = ? AND review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published'
         ORDER BY created_at DESC`
      )
      .all(item.game_id) as BuildRow[];

    return {
      ...item,
      activeWindowsBuild:
        approvedBuilds.find((b) => b.platform === "windows" && b.build_type === "full" && b.is_active === 1) ?? null,
      activeWebFullBuild:
        approvedBuilds.find((b) => b.platform === "web" && b.build_type === "full" && b.is_active === 1) ?? null,
      activeWebDemoBuild:
        approvedBuilds.find((b) => b.platform === "web" && b.build_type === "demo" && b.is_active === 1) ?? null,
      updateHistory: approvedBuilds.map((b) => ({
        id: b.id,
        version: b.version,
        platform: b.platform,
        buildType: b.build_type,
        fileName: b.file_name,
        fileSizeBytes: b.file_size_bytes,
        sha256Hash: b.sha256_hash,
        changelog: b.changelog,
        isActive: Boolean(b.is_active),
        createdAt: b.created_at,
      })),
    };
  }));

  const orders = await db
    .prepare(
      `SELECT o.id, o.order_no, o.status, o.total_satang, o.currency, o.created_at,
              oi.game_id, oi.game_title_snapshot, g.slug as game_slug,
              r.id as refund_id, r.status as refund_status, r.reason as refund_reason, r.review_note as refund_review_note
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN games g ON g.id = oi.game_id
       LEFT JOIN refunds r ON r.order_id = o.id
       WHERE o.buyer_id = ?
       ORDER BY o.created_at DESC`
    )
    .all(guard.auth.user.id);

  return NextResponse.json({ items, orders });
}
