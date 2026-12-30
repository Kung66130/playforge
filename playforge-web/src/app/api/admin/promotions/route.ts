import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { ensureDefaultPromotion } from "@/lib/promotions";
import { getDb } from "@/lib/seed";

export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  await ensureDefaultPromotion();
  const db = getDb();
  const promotions = await db
    .prepare(
      `SELECT p.*, g.title as game_title, g.game_code
       FROM promotions p
       LEFT JOIN games g ON g.id = p.game_id
       ORDER BY p.created_at DESC`
    )
    .all();

  const games = await db
    .prepare(`SELECT id, game_code, title, price_satang FROM games WHERE status = 'published' ORDER BY game_code ASC`)
    .all();

  return NextResponse.json({ promotions, games });
}

export async function POST(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    code?: string;
    title?: string;
    gameId?: string | null;
    discountPct?: number;
    daysValid?: number;
  };

  const code = (body.code ?? "").trim().toUpperCase();
  const title = (body.title ?? "").trim();
  const discountPct = Math.round(Number(body.discountPct ?? 0));
  const daysValid = Math.max(1, Math.min(365, Math.round(Number(body.daysValid ?? 14))));

  if (code.length < 3 || title.length < 3 || discountPct < 1 || discountPct > 90) {
    return NextResponse.json(
      { error: "กรุณากรอกรหัสแคมเปญ ชื่อโปรโมชัน และส่วนลดระหว่าง 1%–90%" },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = newId();
  const now = new Date();
  const startsAt = now.toISOString();
  const endsAt = new Date(now.getTime() + daysValid * 86400 * 1000).toISOString();
  const targetGameId = body.gameId && body.gameId !== "ALL" ? body.gameId : null;

  try {
    await db.prepare(
      `INSERT INTO promotions (id, code, title, game_id, discount_pct, starts_at, ends_at, is_active, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(id, code, title, targetGameId, discountPct, startsAt, endsAt, guard.auth.user.id, nowIso());

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "admin.promotion_created",
      targetType: "promotion",
      targetId: id,
      reason: `สร้างโปรโมชัน ${code} ลด ${discountPct}% (${targetGameId ? `เกม ${targetGameId}` : "ทั้งร้าน"})`,
    });

    const created = await db.prepare(`SELECT * FROM promotions WHERE id = ?`).get(id);
    return NextResponse.json({ promotion: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "รหัสโปรโมชันนี้ซ้ำหรือข้อมูลไม่ถูกต้อง" }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as { id?: string; isActive?: boolean };
  if (!body.id || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
  }

  const db = getDb();
  await db.prepare(`UPDATE promotions SET is_active = ? WHERE id = ?`).run(
    body.isActive ? 1 : 0,
    body.id
  );
  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: body.isActive ? "admin.promotion_enabled" : "admin.promotion_disabled",
    targetType: "promotion",
    targetId: body.id,
    reason: body.isActive ? "เปิดใช้งานโปรโมชัน" : "ปิดใช้งานโปรโมชัน",
  });

  const updated = await db.prepare(`SELECT * FROM promotions WHERE id = ?`).get(body.id);
  return NextResponse.json({ promotion: updated });
}
