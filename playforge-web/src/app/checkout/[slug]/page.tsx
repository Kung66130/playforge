import Link from "next/link";
import { APP_CONFIG } from "@/lib/config";
import { notFound, redirect } from "next/navigation";
import { CheckoutClient } from "@/components/CheckoutClient";
import { getCurrentAuth } from "@/lib/auth";
import { getActiveEntitlement, getPublishedGameBySlug } from "@/lib/queries";
import { getSystemControls } from "@/lib/system";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (APP_CONFIG.freeOnlyMode) redirect(`/games/${encodeURIComponent(slug)}`);
  const game = await getPublishedGameBySlug(slug);
  if (!game) {
    notFound();
  }

  const controls = await getSystemControls();
  if (controls.checkoutPaused) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl border-rose-500/50 p-8 text-center">
        <h1 className="text-xl font-extrabold text-rose-300">ปิดรับคำสั่งซื้อชั่วคราว</h1>
        <p className="mt-2 text-sm text-[#D4DBE8]">
          {controls.checkoutPauseReason || "ระบบปิดรับคำสั่งซื้อชั่วคราวเพื่อตรวจสอบความปลอดภัย กรุณาลองใหม่ภายหลัง"}
        </p>
        <p className="mt-3 text-xs text-[#A6B0C3]">ติดต่อฉุกเฉิน: {controls.emergencyContact}</p>
        <Link href={`/games/${game.slug}`} className="pf-btn-primary mt-5 inline-block rounded-xl px-5 py-2.5 text-sm">
          กลับไปหน้าเกม
        </Link>
      </div>
    );
  }

  const auth = await getCurrentAuth();
  const alreadyOwned = auth ? Boolean(await getActiveEntitlement(auth.user.id, game.id)) : false;

  return (
    <CheckoutClient
      game={game}
      isAuthenticated={Boolean(auth)}
      alreadyOwned={alreadyOwned}
    />
  );
}
