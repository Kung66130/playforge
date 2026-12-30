import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { nowIso } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function PATCH(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = (await request.json()) as { displayName?: string };
    const displayName = (body.displayName ?? "").trim();

    if (displayName.length < 2 || displayName.length > 60) {
      return NextResponse.json(
        { error: "ชื่อที่แสดงต้องมีความยาว 2–60 ตัวอักษร" },
        { status: 400 }
      );
    }

    const db = getDb();
    await db
      .prepare(`UPDATE profiles SET display_name = ?, updated_at = ? WHERE id = ?`)
      .run(displayName, nowIso(), guard.auth.user.id);

    return NextResponse.json({ ok: true, displayName });
  } catch {
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกชื่อที่แสดงได้" },
      { status: 500 }
    );
  }
}
