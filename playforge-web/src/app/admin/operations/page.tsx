import Link from "next/link";
import { AdminNav } from "@/components/AdminNav";
import { AdminOperationsClient } from "@/components/AdminOperationsClient";
import { getCurrentAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminOperationsPage() {
  const auth = await getCurrentAuth();
  if (!auth || auth.user.role !== "admin") {
    return (
      <div className="pf-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">ศูนย์ควบคุมเหตุฉุกเฉินสำหรับผู้ดูแลระบบเท่านั้น</h1>
        <Link href="/auth?next=/admin/operations" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">
          ควบคุมเหตุฉุกเฉิน เพดานธุรกรรม และสำรองข้อมูล (Phase 2 Readiness)
        </h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          รองรับการซ้อมรับเหตุขัดข้อง (Week 15), เงื่อนไข KYC ก่อนเปิดขาย (Week 10) และเพดานธุรกรรมรายวัน (Week 16)
        </p>
      </div>
      <AdminNav />
      <AdminOperationsClient />
    </div>
  );
}
