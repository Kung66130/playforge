import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    decision?: "approved" | "revision_requested" | "suspended";
    reason?: string;
  };

  const decision = body.decision;
  const reason = (body.reason ?? "").trim();
  if (!decision || !["approved", "revision_requested", "suspended"].includes(decision)) {
    return NextResponse.json({ error: "ผลการพิจารณาไม่ถูกต้อง" }, { status: 400 });
  }
  if (reason.length < 3) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการพิจารณาอย่างน้อย 3 ตัวอักษร" }, { status: 400 });
  }

  const db = getDb();
  const game = await db.prepare(`SELECT id, status, title FROM games WHERE id = ?`).get(id) as
    | { id: string; status: string; title: string }
    | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่ระบุ" }, { status: 404 });
  }

  const nextStatus = decision === "approved" ? "published" : decision;
  const now = nowIso();

  await withTransaction(db, async () => {
    await db.prepare(
      `UPDATE games
       SET status = ?, review_note = ?, published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN ? ELSE published_at END, updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, reason, nextStatus, now, now, game.id);

    await db.prepare(
      `INSERT INTO reviews (id, target_type, target_id, reviewer_id, decision, reason, created_at)
       VALUES (?, 'game', ?, ?, ?, ?, ?)`
    ).run(newId(), game.id, guard.auth.user.id, decision, reason, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: `admin.game_${decision}`,
      targetType: "game",
      targetId: game.id,
      reason,
      diff: { previousStatus: game.status, nextStatus },
    });
  });

  const updated = await db.prepare(`SELECT * FROM games WHERE id = ?`).get(game.id);
  return NextResponse.json({ game: updated });
}
