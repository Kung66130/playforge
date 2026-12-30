import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/auth";
import { getActiveEntitlement, getPublishedGameBySlug } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getCurrentAuth();

  // Support lookup by either slug or game id
  let slug = id;
  const db = getDb();
  const byId = await db.prepare(`SELECT slug FROM games WHERE id = ?`).get(id) as
    | { slug: string }
    | undefined;
  if (byId) {
    slug = byId.slug;
  }

  const game = await getPublishedGameBySlug(slug, {
    allowOwnerOrAdminUserId: auth?.user.id ?? null,
    isAdmin: auth?.user.role === "admin",
  });

  if (!game) {
    return NextResponse.json(
      { error: "ไม่พบเกมที่ต้องการหรือเกมยังไม่เปิดเผยแพร่" },
      { status: 404 }
    );
  }

  const entitlement = auth ? await getActiveEntitlement(auth.user.id, game.id) : undefined;

  return NextResponse.json({
    game,
    owned: Boolean(entitlement),
    entitlement: entitlement ?? null,
  });
}
