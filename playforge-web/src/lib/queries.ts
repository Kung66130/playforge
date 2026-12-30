import { APP_CONFIG } from "./config";
import { applyPromotionPrice, getBestActivePromotionForGame } from "./promotions";
import { getDb } from "./seed";
import type {
  BuildRow,
  GameRow,
  PublicBuildInfo,
  PublicGameSummary,
  SystemRequirements,
} from "./types";

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toPublicBuild(row: BuildRow): PublicBuildInfo {
  return {
    id: row.id,
    version: row.version,
    platform: row.platform,
    buildType: row.build_type,
    fileName: row.file_name,
    fileSizeBytes: row.file_size_bytes,
    sha256Hash: row.sha256_hash,
    changelog: row.changelog,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

async function hydrateGame(
  row: GameRow & {
    seller_studio_name: string;
    seller_slug: string;
    seller_bio: string;
  },
  approvedBuilds: BuildRow[]
): Promise<PublicGameSummary> {
  const activeWin =
    approvedBuilds.find((b) => b.platform === "windows" && b.build_type === "full" && b.is_active === 1) ??
    null;
  const activeWebFull =
    approvedBuilds.find((b) => b.platform === "web" && b.build_type === "full" && b.is_active === 1) ??
    null;
  const activeWebDemo =
    approvedBuilds.find((b) => b.platform === "web" && b.build_type === "demo" && b.is_active === 1) ??
    null;

  const activePromo = APP_CONFIG.freeOnlyMode
    ? null
    : await getBestActivePromotionForGame(row.id);
  const priced = APP_CONFIG.freeOnlyMode
    ? {
        basePriceSatang: 0,
        finalPriceSatang: 0,
        discountPct: 0,
        promoCode: null,
        promoTitle: null,
      }
    : applyPromotionPrice(row.price_satang, activePromo);

  return {
    id: row.id,
    gameCode: row.game_code,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline,
    description: row.description,
    category: row.category,
    tags: parseJson<string[]>(row.tags_json, []),
    priceSatang: priced.finalPriceSatang,
    originalPriceSatang: priced.basePriceSatang,
    discountPct: priced.discountPct,
    promoCode: priced.promoCode,
    promoTitle: priced.promoTitle,
    currency: row.currency,
    languages: parseJson<string[]>(row.languages_json, ["ไทย"]),
    contentWarnings: parseJson<string[]>(row.content_warnings_json, []),
    systemRequirements: parseJson<SystemRequirements>(row.system_requirements_json, {}),
    refundPolicy: row.refund_policy,
    rightsDeclaration: row.rights_declaration,
    aiDisclosure: row.ai_disclosure,
    coverImageUrl: row.cover_image_url || "/art/ember-knight-cover.svg",
    screenshots: parseJson<string[]>(row.screenshots_json, []),
    trailerNote: row.trailer_note,
    platformCoverageNote: row.platform_coverage_note,
    status: row.status,
    reviewNote: row.review_note,
    featured: Boolean(row.featured),
    isMock: Boolean(row.is_mock),
    publishedAt: row.published_at,
    seller: {
      id: row.seller_id,
      studioName: row.seller_studio_name,
      slug: row.seller_slug,
      bio: row.seller_bio,
    },
    platforms: {
      hasWindows: Boolean(activeWin),
      hasWebFull: Boolean(activeWebFull),
      hasWebDemo: Boolean(activeWebDemo),
    },
    activeBuilds: {
      windowsFull: activeWin ? toPublicBuild(activeWin) : null,
      webFull: activeWebFull ? toPublicBuild(activeWebFull) : null,
      webDemo: activeWebDemo ? toPublicBuild(activeWebDemo) : null,
    },
    approvedBuildHistory: approvedBuilds.map(toPublicBuild),
  };
}

export interface CatalogFilters {
  q?: string;
  category?: string;
  platform?: "windows" | "web" | "all";
  demoOnly?: boolean;
  maxPriceBaht?: number;
  sort?: "newest" | "price_asc" | "price_desc";
}

export async function listPublishedGames(filters: CatalogFilters = {}): Promise<PublicGameSummary[]> {
  const db = getDb();
  const rows = await db
    .prepare(
      `SELECT g.*, s.studio_name as seller_studio_name, s.slug as seller_slug, s.bio as seller_bio
       FROM games g
       JOIN sellers s ON s.id = g.seller_id
       WHERE g.status = 'published' AND s.status = 'approved'`
    )
    .all() as (GameRow & {
    seller_studio_name: string;
    seller_slug: string;
    seller_bio: string;
  })[];

  const buildRows = await db
    .prepare(
      `SELECT * FROM builds
       WHERE review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published'
       ORDER BY created_at DESC`
    )
    .all() as BuildRow[];

  const buildsByGame = new Map<string, BuildRow[]>();
  for (const b of buildRows) {
    const arr = buildsByGame.get(b.game_id) ?? [];
    arr.push(b);
    buildsByGame.set(b.game_id, arr);
  }

  let games = await Promise.all(rows.map(async (r) => await hydrateGame(r, buildsByGame.get(r.id) ?? [])));

  if (filters.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    games = games.filter(
      (g) =>
        g.title.toLowerCase().includes(needle) ||
        g.tagline.toLowerCase().includes(needle) ||
        g.description.toLowerCase().includes(needle) ||
        g.category.toLowerCase().includes(needle) ||
        g.seller.studioName.toLowerCase().includes(needle) ||
        g.tags.some((t) => t.toLowerCase().includes(needle))
    );
  }

  if (filters.category && filters.category !== "all") {
    games = games.filter((g) => g.category === filters.category);
  }

  if (filters.platform === "windows") {
    games = games.filter((g) => g.platforms.hasWindows);
  } else if (filters.platform === "web") {
    games = games.filter((g) => g.platforms.hasWebFull || g.platforms.hasWebDemo);
  }

  if (filters.demoOnly) {
    games = games.filter((g) => g.platforms.hasWebDemo);
  }

  if (typeof filters.maxPriceBaht === "number" && Number.isFinite(filters.maxPriceBaht)) {
    const maxSatang = Math.round(filters.maxPriceBaht * 100);
    games = games.filter((g) => g.priceSatang <= maxSatang);
  }

  if (filters.sort === "price_asc") {
    games.sort((a, b) => a.priceSatang - b.priceSatang);
  } else if (filters.sort === "price_desc") {
    games.sort((a, b) => b.priceSatang - a.priceSatang);
  } else {
    games.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  }

  return games;
}

export async function getPublishedGameBySlug(
  slug: string,
  opts?: { allowOwnerOrAdminUserId?: string | null; isAdmin?: boolean }
): Promise<PublicGameSummary | null> {
  const db = getDb();
  const row = await db
    .prepare(
      `SELECT g.*, s.studio_name as seller_studio_name, s.slug as seller_slug, s.bio as seller_bio, s.user_id as seller_user_id
       FROM games g
       JOIN sellers s ON s.id = g.seller_id
       WHERE g.slug = ?`
    )
    .get(slug) as
    | (GameRow & {
        seller_studio_name: string;
        seller_slug: string;
        seller_bio: string;
        seller_user_id: string;
      })
    | undefined;

  if (!row) return null;

  const isPublished = row.status === "published";
  const isOwner = Boolean(opts?.allowOwnerOrAdminUserId && row.seller_user_id === opts.allowOwnerOrAdminUserId);
  if (!isPublished && !isOwner && !opts?.isAdmin) {
    return null;
  }

  const approvedBuilds = await db
    .prepare(
      `SELECT * FROM builds
       WHERE game_id = ? AND review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published'
       ORDER BY created_at DESC`
    )
    .all(row.id) as BuildRow[];

  return await hydrateGame(row, approvedBuilds);
}

export async function getActiveEntitlement(userId: string, gameId: string) {
  const db = getDb();
  return await db
    .prepare(
      `SELECT * FROM entitlements
       WHERE user_id = ? AND game_id = ? AND status = 'active'
       LIMIT 1`
    )
    .get(userId, gameId) as
    | { id: string; user_id: string; game_id: string; order_id: string; status: string; granted_at: string }
    | undefined;
}

export async function listAllCategories(): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .prepare(`SELECT DISTINCT category FROM games WHERE status = 'published' ORDER BY category ASC`)
    .all() as { category: string }[];
  return rows.map((r) => r.category);
}
