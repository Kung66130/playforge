import { nowIso } from "./db";
import { getDb } from "./seed";

export interface ActivePromotion {
  id: string;
  code: string;
  title: string;
  game_id: string | null;
  discount_pct: number;
  starts_at: string;
  ends_at: string;
}

/**
 * Seeds a default Demo Fest sample promotion once so Phase 3 promotions are visible out-of-the-box.
 */
export async function ensureDefaultPromotion(): Promise<void> {
  if (process.env.DATABASE_URL) return;
  const db = getDb();
  const count = await db.prepare(`SELECT COUNT(*) as cnt FROM promotions`).get() as { cnt: number };
  if (count.cnt > 0) return;

  const now = new Date();
  const start = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  await db.prepare(
    `INSERT OR IGNORE INTO promotions (id, code, title, game_id, discount_pct, starts_at, ends_at, is_active, created_by, created_at)
     VALUES ('promo-demofest-001', 'DEMOFEST20', 'เทศกาลเดโมไทยลดพิเศษ 20% (ตัวอย่างจำลอง)', 'game-00002', 20, ?, ?, 1, 'user-admin-1', ?)`
  ).run(start, end, nowIso());
}

export async function getBestActivePromotionForGame(gameId: string): Promise<ActivePromotion | null> {
  await ensureDefaultPromotion();
  const db = getDb();
  const now = nowIso();
  const rows = await db
    .prepare(
      `SELECT id, code, title, game_id, discount_pct, starts_at, ends_at
       FROM promotions
       WHERE is_active = 1
         AND starts_at <= ?
         AND ends_at >= ?
         AND (game_id = ? OR game_id IS NULL)
       ORDER BY discount_pct DESC
       LIMIT 1`
    )
    .all(now, now, gameId) as ActivePromotion[];

  return rows[0] ?? null;
}

export function applyPromotionPrice(basePriceSatang: number, promo: ActivePromotion | null): {
  basePriceSatang: number;
  finalPriceSatang: number;
  discountPct: number;
  promoTitle: string | null;
  promoCode: string | null;
} {
  if (!promo || promo.discount_pct <= 0) {
    return {
      basePriceSatang,
      finalPriceSatang: basePriceSatang,
      discountPct: 0,
      promoTitle: null,
      promoCode: null,
    };
  }
  const discountSatang = Math.round((basePriceSatang * promo.discount_pct) / 100);
  return {
    basePriceSatang,
    finalPriceSatang: Math.max(0, basePriceSatang - discountSatang),
    discountPct: promo.discount_pct,
    promoTitle: promo.title,
    promoCode: promo.code,
  };
}
