import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

function generateKeyCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () =>
    Array.from({ length: 4 }, () => chars[crypto.randomInt(0, chars.length)]).join("");
  return `PF-${part()}-${part()}-${part()}`;
}

export async function GET() {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const keys = await db
    .prepare(
      `SELECT k.*, g.title as game_title, g.game_code, p.email as redeemed_by_email
       FROM game_keys k
       JOIN games g ON g.id = k.game_id
       LEFT JOIN profiles p ON p.id = k.redeemed_by
       WHERE k.seller_id = ?
       ORDER BY k.created_at DESC
       LIMIT 100`
    )
    .all(guard.seller.id);

  return NextResponse.json({ keys });
}

export async function POST(request: Request) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    gameId?: string;
    quantity?: number;
    label?: string;
  };
  const gameId = (body.gameId ?? "").trim();
  const quantity = Math.max(1, Math.min(20, Math.round(Number(body.quantity ?? 1))));
  const label = (body.label ?? "").trim() || "แจกสตรีมเมอร์ / รีวิวเวอร์";

  const db = getDb();
  const game = (await db
    .prepare(`SELECT id, title, seller_id FROM games WHERE id = ?`)
    .get(gameId)) as { id: string; title: string; seller_id: string } | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่ระบุ" }, { status: 404 });
  }
  if (game.seller_id !== guard.seller.id) {
    return NextResponse.json({ error: "ไม่สามารถสร้าง Game Key ให้เกมของร้านอื่นได้" }, { status: 403 });
  }

  const now = nowIso();
  const createdCodes: string[] = [];
  for (let i = 0; i < quantity; i++) {
    const code = generateKeyCode();
    await db
      .prepare(
        `INSERT INTO game_keys (id, code, game_id, seller_id, label, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?)`
      )
      .run(newId(), code, game.id, guard.seller.id, label, now);
    createdCodes.push(code);
  }

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: "studio.game_keys_generated",
    targetType: "game",
    targetId: game.id,
    reason: `สร้าง Game Key จำนวน ${quantity} คีย์ (${label})`,
  });

  return NextResponse.json({ ok: true, codes: createdCodes }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as { keyId?: string };
  const db = getDb();
  const key = (await db
    .prepare(`SELECT id, seller_id, status FROM game_keys WHERE id = ?`)
    .get(body.keyId ?? "")) as { id: string; seller_id: string; status: string } | undefined;

  if (!key || key.seller_id !== guard.seller.id) {
    return NextResponse.json({ error: "ไม่พบคีย์หรือไม่มีสิทธิ์ยกเลิก" }, { status: 404 });
  }
  if (key.status !== "active") {
    return NextResponse.json({ error: "ยกเลิกได้เฉพาะคีย์ที่ยังไม่ถูกใช้งานเท่านั้น" }, { status: 400 });
  }

  await db.prepare(`UPDATE game_keys SET status = 'revoked' WHERE id = ?`).run(key.id);
  return NextResponse.json({ ok: true });
}
