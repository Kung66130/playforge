import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { formatBaht } from "@/lib/money";
import { listPublishedGames } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export interface UserNotification {
  id: string;
  type: "wishlist_discount" | "seller_review";
  title: string;
  message: string;
  href: string;
}

export async function GET() {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const notifications: UserNotification[] = [];

  // 1. Wishlist price-drop / active promo alerts
  const wishlistRows = await db
    .prepare(`SELECT game_id FROM wishlists WHERE user_id = ?`)
    .all(guard.auth.user.id) as { game_id: string }[];
  const wishSet = new Set(wishlistRows.map((r) => r.game_id));

  if (wishSet.size > 0) {
    const discounted = (await listPublishedGames()).filter(
      (g) => wishSet.has(g.id) && g.discountPct > 0
    );
    for (const g of discounted) {
      notifications.push({
        id: `wish_promo_${g.id}_${g.promoCode}`,
        type: "wishlist_discount",
        title: `เกมในรายการโปรดลดราคา -${g.discountPct}%!`,
        message: `${g.title} ลดจาก ${formatBaht(g.originalPriceSatang)} เหลือ ${formatBaht(g.priceSatang)} (${g.promoCode})`,
        href: `/games/${g.slug}`,
      });
    }
  }

  // 2. Seller review status alerts (for approved/pending sellers)
  if (guard.auth.seller) {
    const reviewedGames = await db
      .prepare(
        `SELECT id, title, status, review_note
         FROM games
         WHERE seller_id = ? AND review_note IS NOT NULL AND status IN ('published', 'revision_requested', 'suspended')
         ORDER BY updated_at DESC
         LIMIT 5`
      )
      .all(guard.auth.seller.id) as {
      id: string;
      title: string;
      status: string;
      review_note: string;
    }[];

    for (const g of reviewedGames) {
      notifications.push({
        id: `seller_game_${g.id}_${g.status}`,
        type: "seller_review",
        title: `อัปเดตผลตรวจเกม (${g.status})`,
        message: `${g.title}: ${g.review_note}`,
        href: "/studio",
      });
    }
  }

  return NextResponse.json({
    notifications,
    count: notifications.length,
  });
}
