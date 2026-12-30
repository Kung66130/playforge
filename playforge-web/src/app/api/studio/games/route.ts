import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { bahtToSatang } from "@/lib/money";
import { APP_CONFIG } from "@/lib/config";
import { getDb } from "@/lib/seed";
import type { BuildRow, GameRow } from "@/lib/types";

function makeSlug(title: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${ascii || "game"}-${Date.now().toString(36).slice(-5)}`;
}

export async function GET() {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const games = await db
    .prepare(`SELECT * FROM games WHERE seller_id = ? ORDER BY updated_at DESC`)
    .all(guard.seller.id) as GameRow[];

  const builds = await db
    .prepare(
      `SELECT b.* FROM builds b
       JOIN games g ON g.id = b.game_id
       WHERE g.seller_id = ?
       ORDER BY b.created_at DESC`
    )
    .all(guard.seller.id) as BuildRow[];

  const buildsByGame = new Map<string, BuildRow[]>();
  for (const b of builds) {
    const arr = buildsByGame.get(b.game_id) ?? [];
    arr.push(b);
    buildsByGame.set(b.game_id, arr);
  }

  return NextResponse.json({
    seller: guard.seller,
    games: games.map((g) => ({
      ...g,
      builds: buildsByGame.get(g.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      tagline?: string;
      description?: string;
      category?: string;
      priceBaht?: number;
      languages?: string[];
      contentWarnings?: string[];
      platformCoverageNote?: string;
      rightsDeclaration?: string;
      aiDisclosure?: string;
      coverImageUrl?: string;
      screenshots?: string[];
      refundPolicy?: string;
      systemRequirements?: Record<string, string>;
    };

    const title = (body.title ?? "").trim();
    const description = (body.description ?? "").trim();
    const category = (body.category ?? "อินดี้").trim();
    const priceBaht = APP_CONFIG.freeOnlyMode ? 0 : Number(body.priceBaht ?? 0);

    if (title.length < 2 || description.length < 10) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อเกม (อย่างน้อย 2 ตัวอักษร) และคำอธิบาย (อย่างน้อย 10 ตัวอักษร)" },
        { status: 400 }
      );
    }
    if (!Number.isFinite(priceBaht) || priceBaht < 0 || priceBaht > 50000) {
      return NextResponse.json({ error: "ราคาต้องอยู่ระหว่าง 0 ถึง 50,000 บาท" }, { status: 400 });
    }

    const db = getDb();
    const codeRow = await db.prepare(`SELECT COALESCE(MAX(CAST(game_code AS BIGINT)), 0) AS last_code FROM games`).get() as { last_code: number };
    const gameCode = String(codeRow.last_code + 1).padStart(5, "0");
    const gameId = newId();
    const slug = makeSlug(title);
    const now = nowIso();
    const cover = body.coverImageUrl?.trim() || "/art/ember-knight-cover.svg";
    const screenshots =
      Array.isArray(body.screenshots) && body.screenshots.length > 0 ? body.screenshots : [cover];

    // New games ALWAYS start as 'draft' (invisible on public storefront until approved)
    await db.prepare(
      `INSERT INTO games (
        id, game_code, seller_id, slug, title, tagline, description, category,
        tags_json, price_satang, currency, languages_json, content_warnings_json,
        system_requirements_json, refund_policy, rights_declaration, ai_disclosure,
        cover_image_url, screenshots_json, trailer_note, platform_coverage_note,
        status, featured, is_mock, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'THB', ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'draft', 0, ?, ?, ?)`
    ).run(
      gameId,
      gameCode,
      guard.seller.id,
      slug,
      title,
      (body.tagline ?? "").trim(),
      description,
      category,
      JSON.stringify([category]),
      bahtToSatang(priceBaht),
      JSON.stringify(body.languages?.length ? body.languages : ["ไทย"]),
      JSON.stringify(body.contentWarnings ?? []),
      JSON.stringify(body.systemRequirements ?? { os: "Windows 10/11", browser: "Chrome/Edge/Firefox" }),
      (body.refundPolicy ?? "ขอคืนเงินได้ภายใน 14 วันตามนโยบาย Playforge").trim(),
      (body.rightsDeclaration ?? guard.seller.rights_statement).trim(),
      (body.aiDisclosure ?? "ระบุที่มาของชิ้นงานและส่วนที่ใช้ AI อย่างชัดเจน").trim(),
      cover,
      JSON.stringify(screenshots),
      (body.platformCoverageNote ?? (APP_CONFIG.freeOnlyMode ? "รองรับแพลตฟอร์มตามไฟล์ที่เผยแพร่" : `ราคาเดียว ฿${priceBaht} ครอบคลุมแพลตฟอร์มที่แนบบิลด์`)).trim(),
      guard.auth.user.is_mock,
      now,
      now
    );

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "studio.game_created",
      targetType: "game",
      targetId: gameId,
      reason: `สร้างร่างเกมใหม่: ${title}`,
    });

    const created = await db.prepare(`SELECT * FROM games WHERE id = ?`).get(gameId);
    return NextResponse.json({ game: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถสร้างร่างเกมได้" }, { status: 500 });
  }
}
