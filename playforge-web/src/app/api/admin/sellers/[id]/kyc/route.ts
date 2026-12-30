import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

/**
 * POST /api/admin/sellers/[id]/kyc (Week 10 — Seller KYC Verification Flow)
 * Updates seller KYC status and external provider sub-merchant reference with full audit logging.
 */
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
    kycStatus?: "not_started" | "pending" | "verified" | "rejected";
    providerSellerRef?: string;
    reason?: string;
  };

  const allowed = ["not_started", "pending", "verified", "rejected"];
  if (!body.kycStatus || !allowed.includes(body.kycStatus)) {
    return NextResponse.json({ error: "สถานะ KYC ไม่ถูกต้อง" }, { status: 400 });
  }

  const reason = (body.reason ?? "").trim();
  if (reason.length < 3) {
    return NextResponse.json({ error: "กรุณาระบุเหตุผลการอัปเดต KYC อย่างน้อย 3 ตัวอักษร" }, { status: 400 });
  }

  const db = getDb();
  const seller = await db
    .prepare(`SELECT id, studio_name, kyc_status, provider_seller_ref FROM sellers WHERE id = ?`)
    .get(id) as
    | { id: string; studio_name: string; kyc_status: string; provider_seller_ref: string | null }
    | undefined;

  if (!seller) {
    return NextResponse.json({ error: "ไม่พบร้านผู้พัฒนาที่ระบุ" }, { status: 404 });
  }

  const nextRef =
    body.providerSellerRef !== undefined
      ? body.providerSellerRef.trim() || null
      : seller.provider_seller_ref || (body.kycStatus === "verified" ? `mock_kyc_${seller.id.slice(0, 8)}` : null);

  const now = nowIso();
  await db.prepare(
    `UPDATE sellers SET kyc_status = ?, provider_seller_ref = ?, updated_at = ? WHERE id = ?`
  ).run(body.kycStatus, nextRef, now, seller.id);

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: `admin.seller_kyc_${body.kycStatus}`,
    targetType: "seller",
    targetId: seller.id,
    reason,
    diff: {
      previousKyc: seller.kyc_status,
      nextKyc: body.kycStatus,
      providerSellerRef: nextRef,
    },
  });

  const updated = await db.prepare(`SELECT * FROM sellers WHERE id = ?`).get(seller.id);
  return NextResponse.json({ seller: updated });
}
