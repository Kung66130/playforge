import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso } from "@/lib/db";
import { getActiveEntitlement, listPublishedGames } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export async function GET() {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const rows = await db
    .prepare(`SELECT game_id, created_at FROM cart_items WHERE user_id = ? ORDER BY created_at DESC`)
    .all(guard.auth.user.id) as { game_id: string; created_at: string }[];

  const idSet = new Set(rows.map((r) => r.game_id));
  const games = (await listPublishedGames()).filter((g) => idSet.has(g.id));
  const totalSatang = games.reduce((sum, g) => sum + g.priceSatang, 0);
  const originalTotalSatang = games.reduce((sum, g) => sum + g.originalPriceSatang, 0);

  return NextResponse.json({
    items: games,
    count: games.length,
    totalSatang,
    originalTotalSatang,
    savingsSatang: Math.max(0, originalTotalSatang - totalSatang),
  });
}

export async function POST(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as { gameId?: string };
  const gameId = (body.gameId ?? "").trim();
  if (!gameId) {
    return NextResponse.json({ error: "กรุณาระบุรหัสเกม" }, { status: 400 });
  }

  const db = getDb();
  const game = await db
    .prepare(`SELECT id FROM games WHERE id = ? AND status = 'published' AND price_satang > 0`)
    .get(gameId);
  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่เปิดจำหน่าย" }, { status: 404 });
  }

  if (await getActiveEntitlement(guard.auth.user.id, gameId)) {
    return NextResponse.json({ error: "บัญชีนี้เป็นเจ้าของเกมนี้อยู่แล้ว" }, { status: 409 });
  }

  await db.prepare(
    `INSERT OR IGNORE INTO cart_items (id, user_id, game_id, created_at) VALUES (?, ?, ?, ?)`
  ).run(newId(), guard.auth.user.id, gameId, nowIso());

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const db = getDb();
  if (searchParams.get("all") === "1") {
    await db.prepare(`DELETE FROM cart_items WHERE user_id = ?`).run(guard.auth.user.id);
    return NextResponse.json({ ok: true });
  }

  const gameId = (searchParams.get("gameId") ?? "").trim();
  if (!gameId) {
    return NextResponse.json({ error: "กรุณาระบุรหัสเกม" }, { status: 400 });
  }

  await db.prepare(`DELETE FROM cart_items WHERE user_id = ? AND game_id = ?`).run(
    guard.auth.user.id,
    gameId
  );
  return NextResponse.json({ ok: true });
}
