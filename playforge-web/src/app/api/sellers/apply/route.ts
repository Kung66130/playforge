import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `studio-${Date.now().toString(36)}`;
}

export async function POST(request: Request) {
  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = (await request.json()) as {
      studioName?: string;
      bio?: string;
      contactEmail?: string;
      contactPhone?: string;
      payoutAccountNote?: string;
      rightsStatement?: string;
      // Intentionally ignore any client-supplied status/role attempt
      status?: string;
    };

    const studioName = (body.studioName ?? "").trim();
    const contactEmail = (body.contactEmail ?? guard.auth.user.email).trim();
    const rightsStatement = (body.rightsStatement ?? "").trim();

    if (studioName.length < 2) {
      return NextResponse.json({ error: "กรุณาระบุชื่อร้าน/สตูดิโออย่างน้อย 2 ตัวอักษร" }, { status: 400 });
    }
    if (!rightsStatement) {
      return NextResponse.json(
        { error: "กรุณากรอกคำรับรองสิทธิ์การเผยแพร่เชิงพาณิชย์" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = await db
      .prepare(`SELECT id, status FROM sellers WHERE user_id = ?`)
      .get(guard.auth.user.id) as { id: string; status: string } | undefined;

    const now = nowIso();
    if (existing) {
      if (existing.status === "approved") {
        return NextResponse.json({ error: "บัญชีของคุณได้รับอนุมัติเป็นผู้ขายแล้ว" }, { status: 409 });
      }
      if (existing.status === "suspended") {
        return NextResponse.json({ error: "บัญชีผู้ขายนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" }, { status: 403 });
      }
      // Auto-approve studio creation; moderation is enforced on game/build uploads
      await db.prepare(
        `UPDATE sellers
         SET studio_name = ?, bio = ?, contact_email = ?, contact_phone = ?,
             payout_account_note = ?, rights_statement = ?, status = 'approved',
             review_note = NULL, updated_at = ?
         WHERE id = ?`
      ).run(
        studioName,
        (body.bio ?? "").trim(),
        contactEmail,
        (body.contactPhone ?? "").trim(),
        (body.payoutAccountNote ?? "").trim(),
        rightsStatement,
        now,
        existing.id
      );

      if (guard.auth.user.role === "player") {
        await db
          .prepare(`UPDATE profiles SET role = 'seller', updated_at = ? WHERE id = ?`)
          .run(now, guard.auth.user.id);
      }

      const updated = await db.prepare(`SELECT * FROM sellers WHERE id = ?`).get(existing.id);
      return NextResponse.json({ seller: updated });
    }

    const sellerId = newId();
    const slug = `${slugify(studioName)}-${sellerId.slice(0, 6)}`;

    // Auto-approve studio creation so developers can start building; moderation happens on game & build uploads.
    await db.prepare(
      `INSERT INTO sellers (
        id, user_id, studio_name, slug, bio, contact_email, contact_phone,
        payout_account_note, rights_statement, kyc_status, status, is_mock, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'approved', ?, ?, ?)`
    ).run(
      sellerId,
      guard.auth.user.id,
      studioName,
      slug,
      (body.bio ?? "").trim(),
      contactEmail,
      (body.contactPhone ?? "").trim(),
      (body.payoutAccountNote ?? "").trim(),
      rightsStatement,
      guard.auth.user.is_mock,
      now,
      now
    );

    if (guard.auth.user.role === "player") {
      await db
        .prepare(`UPDATE profiles SET role = 'seller', updated_at = ? WHERE id = ?`)
        .run(now, guard.auth.user.id);
    }

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "seller.auto_approved",
      targetType: "seller",
      targetId: sellerId,
      reason: `เปิดร้านผู้พัฒนาอัตโนมัติ: ${studioName}`,
    });

    const seller = await db.prepare(`SELECT * FROM sellers WHERE id = ?`).get(sellerId);
    return NextResponse.json({ seller }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถบันทึกคำขอเปิดร้านได้" }, { status: 500 });
  }
}
