import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { newId, nowIso, withTransaction, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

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
    return NextResponse.json({ error: "ผลการพิจารณาไม่ถูกต้อง" }, { status: 400 });
  }
  if (reason.length < 3) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการพิจารณาอย่างน้อย 3 ตัวอักษร" }, { status: 400 });
  }

  const db = getDb();
  const seller = await db.prepare(`SELECT * FROM sellers WHERE id = ?`).get(id) as
    | { id: string; user_id: string; status: string; studio_name: string }
    | undefined;

  if (!seller) {
    return NextResponse.json({ error: "ไม่พบร้านผู้พัฒนาที่ระบุ" }, { status: 404 });
  }

  const now = nowIso();
  await withTransaction(db, async () => {
    await db.prepare(
      `UPDATE sellers
       SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(decision, reason, guard.auth.user.id, now, now, seller.id);

    if (decision === "approved") {
      await db.prepare(
        `UPDATE profiles SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'seller' END, updated_at = ? WHERE id = ?`
      ).run(now, seller.user_id);
    }

    await db.prepare(
      `INSERT INTO reviews (id, target_type, target_id, reviewer_id, decision, reason, created_at)
       VALUES (?, 'seller', ?, ?, ?, ?, ?)`
    ).run(newId(), seller.id, guard.auth.user.id, decision, reason, now);

    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: `admin.seller_${decision}`,
      targetType: "seller",
      targetId: seller.id,
      reason,
      diff: { previousStatus: seller.status, nextStatus: decision },
    });
  });

  const updated = await db.prepare(`SELECT * FROM sellers WHERE id = ?`).get(seller.id);
  return NextResponse.json({ seller: updated });
}
