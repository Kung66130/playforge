import Link from "next/link";
import { WishlistClient } from "@/components/WishlistClient";
import { getCurrentAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function WishlistPage() {
  const auth = await getCurrentAuth();
  if (!auth) {
    return (
      <div className="pf-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">เข้าสู่ระบบเพื่อดูรายการโปรด</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">
          บันทึกเกมที่ชอบไว้ติดตามส่วนลดและเดโมใหม่ได้ในบัญชี Playforge ของคุณ
        </p>
        <Link href="/auth?next=/wishlist" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  return <WishlistClient />;
}
