import { NextResponse } from "next/server";
import { getCurrentAuth, requireAuth } from "@/lib/auth";
import { newId, nowIso } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const db = getDb();
  const seller = (await db
    .prepare(`SELECT id FROM sellers WHERE slug = ? AND status = 'approved'`)
    .get(slug)) as { id: string } | undefined;

  if (!seller) {
    return NextResponse.json({ error: "ไม่พบสตูดิโอ" }, { status: 404 });
  }

  const countRow = (await db
    .prepare(`SELECT COUNT(*) as cnt FROM studio_follows WHERE seller_id = ?`)
    .get(seller.id)) as { cnt: number };

  const auth = await getCurrentAuth();
  const following = auth
    ? Boolean(
        await db
          .prepare(`SELECT id FROM studio_follows WHERE user_id = ? AND seller_id = ?`)
          .get(auth.user.id, seller.id)
      )
    : false;

  return NextResponse.json({
    followers: Number(countRow?.cnt ?? 0),
    following,
  });
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { slug } = await context.params;
  const db = getDb();
  const seller = (await db
    .prepare(`SELECT id FROM sellers WHERE slug = ? AND status = 'approved'`)
    .get(slug)) as { id: string } | undefined;

  if (!seller) {
    return NextResponse.json({ error: "ไม่พบสตูดิโอ" }, { status: 404 });
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO studio_follows (id, user_id, seller_id, created_at) VALUES (?, ?, ?, ?)`
    )
    .run(newId(), guard.auth.user.id, seller.id, nowIso());

  return NextResponse.json({ ok: true, following: true }, { status: 201 });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { slug } = await context.params;
  const db = getDb();
  const seller = (await db
    .prepare(`SELECT id FROM sellers WHERE slug = ? AND status = 'approved'`)
    .get(slug)) as { id: string } | undefined;

  if (!seller) {
    return NextResponse.json({ error: "ไม่พบสตูดิโอ" }, { status: 404 });
  }

  await db
    .prepare(`DELETE FROM studio_follows WHERE user_id = ? AND seller_id = ?`)
    .run(guard.auth.user.id, seller.id);

  return NextResponse.json({ ok: true, following: false });
}
