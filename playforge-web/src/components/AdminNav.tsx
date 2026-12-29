"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "คิวตรวจสอบ & อนุมัติ" },
  { href: "/admin/finance", label: "การเงิน & รอบจ่าย" },
  { href: "/admin/calculator", label: "เครื่องคำนวณรายได้ & จุดคุ้มทุน" },
  { href: "/admin/analytics", label: "Closed Beta & Audit Logs" },
  { href: "/admin/operations", label: "ควบคุมฉุกเฉิน (Kill-Switch / KYC / Backup)" },
  { href: "/admin/growth", label: "Phase 2–4 (ผู้ให้บริการ / โปรโมชัน / Launcher)" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="เมนูผู้ดูแลระบบ" className="flex flex-wrap gap-2">
      {LINKS.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              active
                ? "bg-[#FF812E] text-[#111318]"
                : "border border-[#2E3442] bg-[#20242C] text-[#D4DBE8] hover:border-[#FF812E]"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
