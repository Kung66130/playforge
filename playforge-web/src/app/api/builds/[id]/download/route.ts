import { NextResponse } from "next/server";
import { getActiveEntitlement } from "@/lib/queries";
import { getDb } from "@/lib/seed";
import { readStoredBuildFile, verifySignedAccessToken } from "@/lib/storage";
import type { BuildRow } from "@/lib/types";
import { streamPublished, usingDrive } from "@/lib/drive";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") ?? "";

  const verified = verifySignedAccessToken(token);
  if (!verified.valid) {
    return NextResponse.json({ error: verified.reason }, { status: 403 });
  }
  if (verified.payload.buildId !== id || verified.payload.purpose !== "download") {
    return NextResponse.json({ error: "ลิงก์ดาวน์โหลดไม่ตรงกับไฟล์นี้" }, { status: 403 });
  }

  const db = getDb();
  const build = await db.prepare(`SELECT * FROM builds WHERE id = ?`).get(id) as BuildRow | undefined;
  if (
    !build ||
    build.review_status !== "approved" ||
    build.scan_status !== "clean" ||
    build.storage_zone !== "published"
  ) {
    return NextResponse.json({ error: "ไฟล์นี้ไม่พร้อมให้ดาวน์โหลด" }, { status: 403 });
  }

  // Re-verify active entitlement on download (blocks links if refunded right after token issuance)
  if (verified.payload.userId) {
    const userRow = await db.prepare(`SELECT role FROM profiles WHERE id = ?`).get(verified.payload.userId) as
      | { role: string }
      | undefined;
    const isOwner = await db
      .prepare(`SELECT g.id FROM games g JOIN sellers s ON s.id = g.seller_id WHERE g.id = ? AND s.user_id = ?`)
      .get(build.game_id, verified.payload.userId);
    const ent = await getActiveEntitlement(verified.payload.userId, build.game_id);
    if (!ent && !isOwner && userRow?.role !== "admin") {
      return NextResponse.json({ error: "สิทธิ์การเข้าถึงถูกเพิกถอนแล้ว" }, { status: 403 });
    }
  } else {
    return NextResponse.json({ error: "ต้องยืนยันตัวตนเพื่อดาวน์โหลดไฟล์ Windows" }, { status: 401 });
  }

  if (usingDrive()) {
    const range = request.headers.get("range");
    if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new Response(null,{status:416});
    const remote = await streamPublished(build.storage_key,build.sha256_hash,range);
    if (!remote?.ok) return new Response(null,{status:remote?.status === 416 ? 416 : 502});
    const headers = new Headers({
      "Content-Type":"application/zip", "Cache-Control":"private, no-store",
      "Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(build.file_name),
      "X-Playforge-SHA256":build.sha256_hash, "Accept-Ranges":"bytes",
    });
    for (const key of ["content-length","content-range"]) {
      const value=remote.headers.get(key);
      if(value) headers.set(key,value);
    }
    return new Response(remote.body,{status:remote.status,headers});
  }
  const fileBuf = await readStoredBuildFile("published", build.storage_key, build.sha256_hash);
  if (!fileBuf) {
    return NextResponse.json({ error: "ไม่พบไฟล์ในพื้นที่จัดเก็บ" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": build.mime_type || "application/zip",
      "Content-Disposition": `attachment; filename="${build.file_name}"`,
      "Content-Length": String(fileBuf.length),
      "X-Playforge-SHA256": build.sha256_hash,
      "Cache-Control": "no-store",
    },
  });
}
