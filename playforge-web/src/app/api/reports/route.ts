import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    const auth = await getCurrentAuth();
    const body = (await request.json()) as {
      gameId?: string;
      buildId?: string;
      category?: string;
      message?: string;
    };

    const gameId = (body.gameId ?? "").trim();
    const message = (body.message ?? "").trim();
    const category = (body.category ?? "web_load_error").trim();

    if (!gameId || message.length < 5) {
      return NextResponse.json(
        { error: "กรุณาระบุรายละเอียดปัญหาอย่างน้อย 5 ตัวอักษร" },
        { status: 400 }
      );
    }

    const db = getDb();
    const reportId = newId();
    const now = nowIso();
    await db.prepare(
      `INSERT INTO issue_reports (id, reporter_id, game_id, build_id, category, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
    ).run(reportId, auth?.user.id ?? null, gameId, body.buildId ?? null, category, message, now);

    await writeAuditLog(db, {
      actorId: auth?.user.id ?? null,
      actorRole: auth?.user.role ?? "guest",
      action: "issue.reported",
      targetType: "game",
      targetId: gameId,
      reason: `[${category}] ${message}`,
    });

    return NextResponse.json({ ok: true, reportId }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถส่งรายงานปัญหาได้" }, { status: 500 });
  }
}
