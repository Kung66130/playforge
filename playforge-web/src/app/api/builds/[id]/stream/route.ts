import { NextResponse } from "next/server";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";
import { readStoredBuildFile, verifySignedAccessToken } from "@/lib/storage";
import type { BuildRow } from "@/lib/types";

/**
 * Streams a sandboxed HTML5 web build (Demo or Full) with strict CSP sandbox headers
 * enforcing an opaque origin so the embedded game can NEVER read store cookies or storage.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") ?? "";

  const verified = verifySignedAccessToken(token);
  if (!verified.valid) {
    return new NextResponse(verified.reason, { status: 403 });
  }
  if (verified.payload.buildId !== id || verified.payload.purpose !== "web_play") {
    return new NextResponse("โทเคนเข้าเล่นไม่ตรงกับบิลด์นี้", { status: 403 });
  }

  const db = getDb();
  const build = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(id) as BuildRow | undefined;
  if (
    !build ||
    build.platform !== "web" ||
    build.review_status !== "approved" ||
    build.scan_status !== "clean" ||
    build.storage_zone !== "published"
  ) {
    return new NextResponse("บิลด์เกมเว็บยังไม่ผ่านอนุมัติหรือถูกระงับ", { status: 403 });
  }

  if (build.build_type === "full") {
    if (!verified.payload.userId) {
      return new NextResponse("ต้องมีสิทธิ์เกมเต็มก่อนเข้าเล่น", { status: 401 });
    }
    const userRow = await db.prepare(`SELECT role FROM profiles WHERE id = ?`).get(verified.payload.userId) as
      | { role: string }
      | undefined;
    const isOwner = await db
      .prepare(`SELECT g.id FROM games g JOIN sellers s ON s.id = g.seller_id WHERE g.id = ? AND s.user_id = ?`)
      .get(build.game_id, verified.payload.userId);
    const ent = await getActiveEntitlement(verified.payload.userId, build.game_id);
    if (!ent && !isOwner && userRow?.role !== "admin") {
      return new NextResponse("ไม่มีสิทธิ์เข้าถึงเกมเว็บเวอร์ชันเต็ม", { status: 403 });
    }
  }

  const fileBuf = await readStoredBuildFile("published", build.storage_key, build.sha256_hash);
  if (!fileBuf) {
    return new NextResponse("ไม่พบไฟล์เกมเว็บในคลังเผยแพร่", { status: 404 });
  }

  return new NextResponse(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    },
  });
}
