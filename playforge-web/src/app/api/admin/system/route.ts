import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/db";
import { bahtToSatang } from "@/lib/money";
import { getDb } from "@/lib/seed";
import { getSystemControls, getTodayGmvSatang, setSystemSetting } from "@/lib/system";

export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  return NextResponse.json({
    controls: await getSystemControls(),
    todayGmvSatang: await getTodayGmvSatang(),
  });
}

export async function PATCH(request: Request) {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = (await request.json()) as {
      checkoutPaused?: boolean;
      checkoutPauseReason?: string;
      dailyGmvCapBaht?: number;
      requireVerifiedKycForCheckout?: boolean;
      emergencyContact?: string;
      auditReason?: string;
    };

    const prev = await getSystemControls();
    const db = getDb();

    if (typeof body.checkoutPaused === "boolean") {
      await setSystemSetting("checkout_paused", body.checkoutPaused ? "1" : "0", guard.auth.user.id);
    }
    if (typeof body.checkoutPauseReason === "string") {
      await setSystemSetting("checkout_pause_reason", body.checkoutPauseReason.trim(), guard.auth.user.id);
    }
    if (typeof body.dailyGmvCapBaht === "number" && Number.isFinite(body.dailyGmvCapBaht) && body.dailyGmvCapBaht >= 0) {
      await setSystemSetting("daily_gmv_cap_satang", String(bahtToSatang(body.dailyGmvCapBaht)), guard.auth.user.id);
    }
    if (typeof body.requireVerifiedKycForCheckout === "boolean") {
      await setSystemSetting(
        "require_verified_kyc_for_checkout",
        body.requireVerifiedKycForCheckout ? "1" : "0",
        guard.auth.user.id
      );
    }
    if (typeof body.emergencyContact === "string" && body.emergencyContact.trim()) {
      await setSystemSetting("emergency_contact", body.emergencyContact.trim(), guard.auth.user.id);
    }

    const next = await getSystemControls();
    await writeAuditLog(db, {
      actorId: guard.auth.user.id,
      actorRole: guard.auth.user.role,
      action: "admin.system_controls_updated",
      targetType: "system",
      targetId: "controls",
      reason:
        (body.auditReason ?? "").trim() ||
        (next.checkoutPaused !== prev.checkoutPaused
          ? next.checkoutPaused
            ? `เปิด Kill-Switch ระงับการซื้อชั่วคราว: ${next.checkoutPauseReason || "เหตุฉุกเฉิน"}`
            : "ปิด Kill-Switch กลับมาเปิดรับคำสั่งซื้อตามปกติ"
          : "อัปเดตการตั้งค่าความปลอดภัยและเพดานธุรกรรม"),
      diff: { prev, next },
    });

    return NextResponse.json({
      controls: next,
      todayGmvSatang: await getTodayGmvSatang(),
    });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถอัปเดตการตั้งค่าระบบได้" }, { status: 400 });
  }
}
