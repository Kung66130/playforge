import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";
import { promoteQuarantineToPublished } from "@/lib/storage";
import type { BuildRow } from "@/lib/types";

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
    decision?: "approved" | "rejected" | "suspended";
    reason?: string;
  };

  const decision = body.decision;
  const reason = (body.reason ?? "").trim();
  if (!decision || !["approved", "rejected", "suspended"].includes(decision)) {
    return NextResponse.json({ error: "ผลการตรวจบิลด์ไม่ถูกต้อง" }, { status: 400 });
  }
  if (reason.length < 3) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการตรวจอย่างน้อย 3 ตัวอักษร" }, { status: 400 });
  }

  const db = getDb();
  const build = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(id) as BuildRow | undefined;
  if (!build) {
    return NextResponse.json({ error: "ไม่พบบิลด์ที่ระบุ" }, { status: 404 });
  }

  if (decision === "approved" && build.scan_status !== "clean") {
    return NextResponse.json(
      { error: "ไม่สามารถอนุมัติบิลด์ที่ยังไม่ผ่านการสแกนความปลอดภัย (scan_status ต้องเป็น clean)" },
      { status: 400 }
    );
  }

  const now = nowIso();
  if (decision === "approved") {
    await promoteQuarantineToPublished(build.storage_key, build.sha256_hash);
  }

  await withTransaction(db, async () => {
    if (decision === "approved") {
      // Demote previous active build for same (game, platform, build_type) while keeping it approved for rollback
      await db.prepare(
        `UPDATE builds SET is_active = 0 WHERE game_id = ? AND platform = ? AND build_type = ?`
      ).run(build.game_id, build.platform, build.build_type);

      await db.prepare(
        `UPDATE builds
         SET storage_zone = 'published', review_status = 'approved', review_note = ?,
             reviewed_by = ?, reviewed_at = ?, is_active = 1
         WHERE id = ?`
      ).run(reason, guard.auth.user.id, now, build.id);
    } else {
      await db.prepare(
        `UPDATE builds
         SET review_status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, is_active = 0
         WHERE id = ?`
      ).run(decision, reason, guard.auth.user.id, now, build.id);
    }

    await db.prepare(
      `INSERT INTO reviews (id, target_type, target_id, reviewer_id, decision, reason, created_at)
       VALUES (?, 'build', ?, ?, ?, ?, ?)`
    ).run(newId(), build.id, guard.auth.user.id, decision, reason, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: `admin.build_${decision}`,
      targetType: "build",
      targetId: build.id,
      reason,
      diff: {
        previousStatus: build.review_status,
        nextStatus: decision,
        sha256: build.sha256_hash,
      },
    });
  });

  const updated = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(build.id);
  return NextResponse.json({ build: updated });
}
