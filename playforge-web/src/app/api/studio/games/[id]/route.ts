import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { nowIso, writeAuditLog } from "@/lib/db";
import { bahtToSatang } from "@/lib/money";
import { getDb } from "@/lib/seed";
import type { GameRow } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const db = getDb();
  const game = db.prepare(`SELECT * FROM games WHERE id = ?`).get(id) as GameRow | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมที่ระบุ" }, { status: 404 });
  }
  // Cross-seller isolation check
  if (game.seller_id !== guard.seller.id) {
    return NextResponse.json(
      { error: "ไม่อนุญาตให้แก้ไขเกมของร้านผู้พัฒนารายอื่น" },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: "save" | "submit";
      title?: string;
      tagline?: string;
      description?: string;
      category?: string;
      priceBaht?: number;
      platformCoverageNote?: string;
      rightsDeclaration?: string;
      aiDisclosure?: string;
      coverImageUrl?: string;
      refundPolicy?: string;
    };

    const now = nowIso();
    if (body.action === "submit") {
      if (!game.rights_declaration.trim()) {
        return NextResponse.json(
          { error: "กรุณาระบุคำรับรองสิทธิ์การเผยแพร่ก่อนส่งตรวจ" },
          { status: 400 }
        );
      }
      db.prepare(
        `UPDATE games SET status = 'pending_review', review_note = NULL, updated_at = ? WHERE id = ?`
      ).run(now, game.id);

      writeAuditLog(db, {
        actorId: guard.auth.user.id,
        actorRole: guard.auth.user.role,
        action: "studio.game_submitted",
        targetType: "game",
        targetId: game.id,
        reason: "ส่งเกมเข้าคิวตรวจสอบผู้ดูแลระบบ",
      });

      const updated = db.prepare(`SELECT * FROM games WHERE id = ?`).get(game.id);
      return NextResponse.json({ game: updated });
    }

    const nextTitle = body.title !== undefined ? body.title.trim() : game.title;
    const nextPriceSatang =
      body.priceBaht !== undefined ? bahtToSatang(Number(body.priceBaht)) : game.price_satang;

    if (nextTitle.length < 2 || nextPriceSatang < 0) {
      return NextResponse.json({ error: "ข้อมูลชื่อเกมหรือราคาไม่ถูกต้อง" }, { status: 400 });
    }

    db.prepare(
      `UPDATE games
       SET title = ?, tagline = ?, description = ?, category = ?, price_satang = ?,
           platform_coverage_note = ?, rights_declaration = ?, ai_disclosure = ?,
           cover_image_url = ?, refund_policy = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextTitle,
      body.tagline !== undefined ? body.tagline.trim() : game.tagline,
      body.description !== undefined ? body.description.trim() : game.description,
      body.category !== undefined ? body.category.trim() : game.category,
      nextPriceSatang,
      body.platformCoverageNote !== undefined
        ? body.platformCoverageNote.trim()
        : game.platform_coverage_note,
      body.rightsDeclaration !== undefined
        ? body.rightsDeclaration.trim()
        : game.rights_declaration,
      body.aiDisclosure !== undefined ? body.aiDisclosure.trim() : game.ai_disclosure,
      body.coverImageUrl !== undefined ? body.coverImageUrl.trim() : game.cover_image_url,
      body.refundPolicy !== undefined ? body.refundPolicy.trim() : game.refund_policy,
      now,
      game.id
    );

    writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "studio.game_updated",
      targetType: "game",
      targetId: game.id,
      reason: "อัปเดตข้อมูลเกมในสตูดิโอ",
    });

    const updated = db.prepare(`SELECT * FROM games WHERE id = ?`).get(game.id);
    return NextResponse.json({ game: updated });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถบันทึกการแก้ไขเกมได้" }, { status: 500 });
  }
}
