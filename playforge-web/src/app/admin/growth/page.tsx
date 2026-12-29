import Link from "next/link";
import { AdminGrowthClient } from "@/components/AdminGrowthClient";
import { AdminNav } from "@/components/AdminNav";
import { getCurrentAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminGrowthPage() {
  const auth = await getCurrentAuth();
  if (!auth || auth.user.role !== "admin") {
    return (
      <div className="pf-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">หน้าบริหาร Phase 2–4 สำหรับผู้ดูแลระบบเท่านั้น</h1>
        <Link href="/auth?next=/admin/growth" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">
          ศูนย์ขยายระบบ Phase 2–4 (ผู้ให้บริการ, กระทบยอด, โปรโมชัน & Launcher)
        </h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          รวมเครื่องมือคัดเลือกผู้ให้บริการรับเงินไทย, ตรวจกระทบยอดอัตโนมัติ/ข้อพิพาท, โปรโมชันลดราคา และสเปก Windows Launcher
        </p>
      </div>
      <AdminNav />
      <AdminGrowthClient />
    </div>
  );
}
