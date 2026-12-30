import { APP_CONFIG } from "@/lib/config";
import { redirect } from "next/navigation";
import Link from "next/link";
import { CartClient } from "@/components/CartClient";
import { getCurrentAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CartPage() {
  if (APP_CONFIG.freeOnlyMode) redirect("/games");
  const auth = await getCurrentAuth();
  if (!auth) {
    return (
      <div className="pf-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">เข้าสู่ระบบเพื่อใช้งานตะกร้าสินค้า</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">เพิ่มหลายเกมเข้าตะกร้าและชำระในคำสั่งซื้อเดียวได้</p>
        <Link href="/auth?next=/cart" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  return <CartClient />;
}
