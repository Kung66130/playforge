import { NextResponse } from "next/server";
import { requireApprovedSeller } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";
import { APP_CONFIG } from "@/lib/config";
import { createSimpleZipBuffer, saveToQuarantine } from "@/lib/storage";
import type { BuildPlatform, BuildRow, BuildType, GameRow } from "@/lib/types";

export async function POST(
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
  if (game.seller_id !== guard.seller.id) {
    return NextResponse.json({ error: "คุณไม่ใช่เจ้าของเกมนี้" }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let version = "";
    let platform: BuildPlatform = "windows";
    let buildType: BuildType = "full";
    let changelog = "";
    let rightsConfirmed = false;
    let fileName = "";
    let buffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      version = String(form.get("version") ?? "").trim();
      platform = form.get("platform") === "web" ? "web" : "windows";
      buildType = form.get("buildType") === "demo" ? "demo" : "full";
      changelog = String(form.get("changelog") ?? "").trim();
      rightsConfirmed = form.get("rightsConfirmed") === "true" || form.get("rightsConfirmed") === "on";
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ error: "กรุณาแนบไฟล์บิลด์เกม" }, { status: 400 });
      }
      fileName = file.name;
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      if (APP_CONFIG.mode !== "mock" || process.env.RENDER || process.env.RENDER_SERVICE_ID ||
          process.env.DATABASE_URL || process.env.R2_ACCOUNT_ID) {
        return NextResponse.json({ error: "กรุณาแนบไฟล์เกมก่อนอัปโหลด" }, { status: 400 });
      }
      // JSON upload helper (supports automated testing and quick dev sample uploads)
      const body = (await request.json()) as {
        version?: string;
        platform?: BuildPlatform;
        buildType?: BuildType;
        changelog?: string;
        rightsConfirmed?: boolean;
        fileName?: string;
        contentText?: string;
      };
      version = (body.version ?? "").trim();
      platform = body.platform === "web" ? "web" : "windows";
      buildType = body.buildType === "demo" ? "demo" : "full";
      changelog = (body.changelog ?? "").trim();
      rightsConfirmed = Boolean(body.rightsConfirmed);
      fileName =
        (body.fileName ?? "").trim() ||
        (platform === "windows" ? `${game.slug}-v${version || "1.0"}.zip` : `${game.slug}-v${version || "1.0"}.html`);

      if (body.contentText !== undefined) {
        buffer = Buffer.from(body.contentText, "utf8");
      } else if (platform === "windows") {
        buffer = createSimpleZipBuffer([
          { name: "README.txt", content: `Playforge Build ${game.title} v${version}\n${changelog}` },
        ]);
      } else {
        buffer = Buffer.from(
          `<!doctype html><html lang="th"><body style="background:#111318;color:#f5f6f8;font-family:sans-serif;padding:24px;"><h1>${game.title} v${version}</h1><p>${changelog}</p></body></html>`,
          "utf8"
        );
      }
    }

    if (!version) {
      return NextResponse.json({ error: "กรุณาระบุเลขเวอร์ชัน (เช่น 1.2.0)" }, { status: 400 });
    }
    if (!rightsConfirmed) {
      return NextResponse.json(
        { error: "กรุณายืนยันสิทธิ์เผยแพร่ของบิลด์เวอร์ชันนี้ก่อนอัปโหลด" },
        { status: 400 }
      );
    }

    // ALWAYS store into quarantine zone first; NEVER overwrite active published build
    const stored = await saveToQuarantine(buffer, fileName, platform, game.game_code, version);
    if (!stored.ok) {
      return NextResponse.json({ error: stored.error }, { status: 400 });
    }

    const buildId = newId();
    const now = nowIso();
    const reviewStatus =
      stored.meta.scan.status === "infected" || stored.meta.scan.status === "failed"
        ? "rejected"
        : "pending";
    const reviewNote =
      reviewStatus === "rejected" ? stored.meta.scan.detail : null;

    await db.prepare(
      `INSERT INTO builds (
        id, game_id, version, platform, build_type, storage_zone, storage_key,
        file_name, file_size_bytes, sha256_hash, mime_type, scan_status, scan_detail,
        review_status, review_note, is_active, changelog, rights_confirmed, created_at
      ) VALUES (?, ?, ?, ?, ?, 'quarantine', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?)`
    ).run(
      buildId,
      game.id,
      version,
      platform,
      buildType,
      stored.meta.storageKey,
      stored.meta.fileName,
      stored.meta.fileSizeBytes,
      stored.meta.sha256Hash,
      stored.meta.mimeType,
      stored.meta.scan.status,
      stored.meta.scan.detail,
      reviewStatus,
      reviewNote,
      changelog,
      now
    );

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "build.uploaded_quarantine",
      targetType: "build",
      targetId: buildId,
      reason: `อัปโหลดบิลด์ ${platform}/${buildType} v${version} (scan=${stored.meta.scan.status})`,
      diff: { sha256: stored.meta.sha256Hash, size: stored.meta.fileSizeBytes },
    });

    const created = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(buildId);
    return NextResponse.json({ build: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถอัปโหลดบิลด์ได้" }, { status: 500 });
  }
}

/**
 * Rollback to a previously approved & published build version (Week 6 requirement).
 */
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
  if (!game) return NextResponse.json({ error: "ไม่พบเกม" }, { status: 404 });
  if (game.seller_id !== guard.seller.id && guard.auth.user.role !== "admin") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ย้อนรุ่นเกมนี้" }, { status: 403 });
  }

  const body = (await request.json()) as { targetBuildId?: string; reason?: string };
  const target = await db
    .prepare(`SELECT * FROM builds WHERE id = ? AND game_id = ?`)
    .get(body.targetBuildId ?? "", game.id) as BuildRow | undefined;

  if (!target) {
    return NextResponse.json({ error: "ไม่พบบิลด์ปลายทางสำหรับย้อนรุ่น" }, { status: 404 });
  }
  if (
    target.review_status !== "approved" ||
    target.scan_status !== "clean" ||
    target.storage_zone !== "published"
  ) {
    return NextResponse.json(
      { error: "สามารถย้อนกลับไปได้เฉพาะรุ่นที่เคยผ่านการตรวจสอบและอนุมัติแล้วเท่านั้น" },
      { status: 400 }
    );
  }

  await withTransaction(db, async () => {
    await db.prepare(
      `UPDATE builds SET is_active = 0 WHERE game_id = ? AND platform = ? AND build_type = ?`
    ).run(game.id, target.platform, target.build_type);
    await db.prepare(`UPDATE builds SET is_active = 1 WHERE id = ?`).run(target.id);
    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "build.rollback",
      targetType: "build",
      targetId: target.id,
      reason: body.reason?.trim() || `ย้อนรุ่น ${target.platform}/${target.build_type} กลับไปยัง v${target.version}`,
    });
  });

  const updated = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(target.id);
  return NextResponse.json({ build: updated });
}
