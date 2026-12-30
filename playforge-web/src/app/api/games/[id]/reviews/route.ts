import { NextResponse } from "next/server";
import { getCurrentAuth, requireAuth } from "@/lib/auth";
import { newId, nowIso } from "@/lib/db";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const game = await db
    .prepare(`SELECT id FROM games WHERE id = ? OR slug = ?`)
    .get(id, id) as { id: string } | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกม" }, { status: 404 });
  }

  const rows = await db
    .prepare(
      `SELECT r.id, r.rating, r.recommended, r.comment, r.created_at, r.updated_at,
              p.display_name as author_name
       FROM game_reviews r
       JOIN profiles p ON p.id = r.user_id
       WHERE r.game_id = ?
       ORDER BY r.updated_at DESC`
    )
    .all(game.id) as {
    id: string;
    rating: number;
    recommended: number;
    comment: string;
    created_at: string;
    updated_at: string;
    author_name: string;
  }[];

  const auth = await getCurrentAuth();
  const canReview = auth ? Boolean(await getActiveEntitlement(auth.user.id, game.id)) : false;
  const total = rows.length;
  const avgRating =
    total > 0 ? Number((rows.reduce((s, r) => s + r.rating, 0) / total).toFixed(1)) : 0;
  const recommendPct =
    total > 0
      ? Math.round((rows.filter((r) => r.recommended === 1).length / total) * 100)
      : 0;

  return NextResponse.json({
    reviews: rows,
    summary: { total, avgRating, recommendPct },
    canReview,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const game = await db
    .prepare(`SELECT id FROM games WHERE (id = ? OR slug = ?) AND status = 'published'`)
    .get(id, id) as { id: string } | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่เผยแพร่แล้ว" }, { status: 404 });
  }

  // Strictly verified buyers only (must hold active entitlement)
  const entitlement = await getActiveEntitlement(guard.auth.user.id, game.id);
  if (!entitlement) {
    return NextResponse.json(
      { error: "เฉพาะผู้ซื้อที่มีสิทธิ์เป็นเจ้าของเกมนี้จริงเท่านั้นจึงจะเขียนรีวิวได้" },
      { status: 403 }
    );
  }

  const body = (await request.json()) as {
    rating?: number;
    recommended?: boolean;
    comment?: string;
  };
  const rating = Math.round(Number(body.rating ?? 0));
  const comment = (body.comment ?? "").trim();
  const recommended = body.recommended === false ? 0 : 1;

  if (rating < 1 || rating > 5) {
    return NextResponse.json({ error: "คะแนนต้องอยู่ระหว่าง 1 ถึง 5 ดาว" }, { status: 400 });
  }
  if (comment.length < 5) {
    return NextResponse.json({ error: "กรุณาเขียนรีวิวอย่างน้อย 5 ตัวอักษร" }, { status: 400 });
  }

  const now = nowIso();
  const existing = await db
    .prepare(`SELECT id FROM game_reviews WHERE game_id = ? AND user_id = ?`)
    .get(game.id, guard.auth.user.id) as { id: string } | undefined;

  if (existing) {
    await db.prepare(
      `UPDATE game_reviews SET rating = ?, recommended = ?, comment = ?, updated_at = ? WHERE id = ?`
    ).run(rating, recommended, comment, now, existing.id);
  } else {
    await db.prepare(
      `INSERT INTO game_reviews (id, game_id, user_id, rating, recommended, comment, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(newId(), game.id, guard.auth.user.id, rating, recommended, comment, now, now);
  }

  return NextResponse.json({ ok: true }, { status: existing ? 200 : 201 });
}
