import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { bahtToSatang } from "@/lib/money";
import { APP_CONFIG } from "@/lib/config";
import { getDb } from "@/lib/seed";
import type { GameRow } from "@/lib/types";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApprovedSeller();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const { id } = await context.params;
  const db = getDb();
  const deleted = await withTransaction(db, async () => {
    const result = await db.prepare(
      "DELETE FROM games WHERE id = ? AND seller_id = ? AND status = 'draft'"
    ).run(id, guard.seller.id);
    if (!result.changes) return false;

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "studio.game_draft_deleted",
      targetType: "game",
      targetId: id,
    });
    return true;
  });

  if (!deleted) {
    return NextResponse.json({ error: "ลบได้เฉพาะฉบับร่างในร้านของคุณ" }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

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
  const game = await db.prepare(`SELECT * FROM games WHERE id = ?`).get(id) as GameRow | undefined;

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
      const submitted = await db.prepare(
        `UPDATE games SET status = 'pending_review', review_note = NULL, updated_at = ?, price_satang = ?, platform_coverage_note = ?
         WHERE id = ? AND status IN ('draft', 'revision_requested')
         AND EXISTS (SELECT 1 FROM builds WHERE game_id = games.id AND scan_status = 'clean' AND review_status IN ('pending', 'approved'))`
      ).run(now, APP_CONFIG.freeOnlyMode ? 0 : game.price_satang,
        APP_CONFIG.freeOnlyMode && game.platform_coverage_note.startsWith("ราคาเดียว ฿")
          ? "รองรับแพลตฟอร์มตามไฟล์ที่เผยแพร่"
          : game.platform_coverage_note, game.id);
      if (!submitted.changes) {
        return NextResponse.json({ error: "ต้องมีไฟล์เกมที่สแกนผ่าน และเกมต้องอยู่ในสถานะที่ส่งตรวจได้" }, { status: 409 });
      }

      await writeAuditLog(db, {
        actorId: guard.auth.user.id,
        actorRole: guard.auth.user.role,
        action: "studio.game_submitted",
        targetType: "game",
        targetId: game.id,
        reason: "ส่งเกมเข้าคิวตรวจสอบผู้ดูแลระบบ",
      });

      const updated = await db.prepare(`SELECT * FROM games WHERE id = ?`).get(game.id);
      return NextResponse.json({ game: updated });
    }

    const nextTitle = body.title !== undefined ? body.title.trim() : game.title;
    const nextTagline = body.tagline !== undefined ? body.tagline.trim() : game.tagline;
    const nextDescription =
      body.description !== undefined ? body.description.trim() : game.description;
    const nextCategory = body.category !== undefined ? body.category.trim() : game.category;
    const nextPriceSatang =
      APP_CONFIG.freeOnlyMode ? 0 : body.priceBaht !== undefined ? bahtToSatang(Number(body.priceBaht)) : game.price_satang;
    const nextCoverage =
      body.platformCoverageNote !== undefined
        ? body.platformCoverageNote.trim()
        : game.platform_coverage_note;
    const nextRights =
      body.rightsDeclaration !== undefined
        ? body.rightsDeclaration.trim()
        : game.rights_declaration;
    const nextAi =
      body.aiDisclosure !== undefined ? body.aiDisclosure.trim() : game.ai_disclosure;
    const nextCover =
      body.coverImageUrl !== undefined ? body.coverImageUrl.trim() : game.cover_image_url;
    const nextRefund =
      body.refundPolicy !== undefined ? body.refundPolicy.trim() : game.refund_policy;

    if (nextTitle.length < 2 || nextPriceSatang < 0) {
      return NextResponse.json({ error: "ข้อมูลชื่อเกมหรือราคาไม่ถูกต้อง" }, { status: 400 });
    }

    // Security invariant: editing critical fields on a published game MUST trigger admin re-review
    const criticalChanged =
      nextTitle !== game.title ||
      nextDescription !== game.description ||
      nextPriceSatang !== game.price_satang ||
      nextCoverage !== game.platform_coverage_note ||
      nextRights !== game.rights_declaration ||
      nextAi !== game.ai_disclosure ||
      nextRefund !== game.refund_policy;

    const requiresReReview = game.status === "published" && criticalChanged;
    const nextStatus = requiresReReview ? "pending_review" : game.status;
    const nextReviewNote = requiresReReview
      ? "ผู้ขายแก้ไขข้อมูลสำคัญของเกมที่เผยแพร่แล้ว — ระบบนำเข้าคิวตรวจซ้ำอัตโนมัติ"
      : game.review_note;

    await db.prepare(
      `UPDATE games
       SET title = ?, tagline = ?, description = ?, category = ?, price_satang = ?,
           platform_coverage_note = ?, rights_declaration = ?, ai_disclosure = ?,
           cover_image_url = ?, refund_policy = ?, status = ?, review_note = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextTitle,
      nextTagline,
      nextDescription,
      nextCategory,
      nextPriceSatang,
      nextCoverage,
      nextRights,
      nextAi,
      nextCover,
      nextRefund,
      nextStatus,
      nextReviewNote,
      now,
      game.id
    );

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: requiresReReview ? "studio.game_edited_rereview_required" : "studio.game_updated",
      targetType: "game",
      targetId: game.id,
      reason: requiresReReview
        ? "แก้ไขข้อมูลสำคัญของเกมที่เผยแพร่แล้ว จึงส่งเข้าคิวตรวจซ้ำอัตโนมัติ"
        : "อัปเดตข้อมูลเกมในสตูดิโอ",
      diff: {
        previousStatus: game.status,
        nextStatus,
        priceChanged: nextPriceSatang !== game.price_satang,
        titleChanged: nextTitle !== game.title,
      },
    });

    const updated = await db.prepare(`SELECT * FROM games WHERE id = ?`).get(game.id);
    return NextResponse.json({ game: updated, requiresReReview });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถบันทึกการแก้ไขเกมได้" }, { status: 500 });
  }
}
