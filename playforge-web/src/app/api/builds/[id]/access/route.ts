import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/auth";
import { newId, nowIso } from "@/lib/db";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";
import { createSignedAccessToken } from "@/lib/storage";
import type { BuildRow } from "@/lib/types";

/**
 * POST /api/builds/{id}/access (Section 06)
 * Checks build approval/scan/zone status and user entitlement before issuing a short-lived signed access URL.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const build = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(id) as BuildRow | undefined;

  if (!build) {
    return NextResponse.json({ error: "ไม่พบบิลด์เกมที่ร้องขอ" }, { status: 404 });
  }

  // Quarantine / unapproved / infected builds are NEVER accessible from storefront or library
  if (
    build.review_status !== "approved" ||
    build.scan_status !== "clean" ||
    build.storage_zone !== "published"
  ) {
    return NextResponse.json(
      { error: "ไฟล์รุ่นนี้ยังไม่ผ่านการตรวจสอบหรือถูกระงับ ไม่สามารถเข้าถึงได้" },
      { status: 403 }
    );
  }

  const auth = await getCurrentAuth();
  const isPublicWebDemo = build.platform === "web" && build.build_type === "demo";

  if (!isPublicWebDemo) {
    if (!auth) {
      return NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบและซื้อเกมก่อนเข้าถึงเวอร์ชันเต็ม" },
        { status: 401 }
      );
    }

    const sellerOwnsGame = await db
      .prepare(
        `SELECT g.id FROM games g JOIN sellers s ON s.id = g.seller_id WHERE g.id = ? AND s.user_id = ?`
      )
      .get(build.game_id, auth.user.id);

    const ent = await getActiveEntitlement(auth.user.id, build.game_id);
    if (!ent && !sellerOwnsGame && auth.user.role !== "admin") {
      return NextResponse.json(
        { error: "บัญชีของคุณไม่มีสิทธิ์เข้าถึงเกมเต็มรายการนี้ (หรือสิทธิ์ถูกระงับหลังคืนเงิน)" },
        { status: 403 }
      );
    }
  }

  let ttlSeconds = 120;
  try {
    const body = (await request.json()) as { ttlSeconds?: number };
    if (typeof body.ttlSeconds === "number" && body.ttlSeconds >= 1 && body.ttlSeconds <= 300) {
      ttlSeconds = body.ttlSeconds;
    }
  } catch {
    // Optional JSON body
  }

  const purpose = build.platform === "windows" ? "download" : "web_play";
  const signed = createSignedAccessToken(build.id, auth?.user.id ?? null, purpose, ttlSeconds);

  // Record demo_start or first_launch telemetry
  await db.prepare(
    `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    isPublicWebDemo ? "demo_start" : "first_launch",
    auth?.user.id ?? null,
    build.game_id,
    auth?.user.is_mock ?? 0,
    JSON.stringify({ buildId: build.id, platform: build.platform, version: build.version }),
    nowIso()
  );

  const accessUrl =
    purpose === "download"
      ? `/api/builds/${build.id}/download?token=${encodeURIComponent(signed.token)}`
      : `/api/builds/${build.id}/stream?token=${encodeURIComponent(signed.token)}`;

  return NextResponse.json({
    buildId: build.id,
    version: build.version,
    platform: build.platform,
    buildType: build.build_type,
    fileName: build.file_name,
    sha256Hash: build.sha256_hash,
    expiresAt: signed.expiresAt,
    accessUrl,
  });
}
