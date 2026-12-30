"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PlayforgeLogo } from "./BrandLogo";

interface HeaderUser {
  id: string;
  email: string;
  display_name: string;
  role: "player" | "seller" | "admin";
  is_mock: number;
}

export function SiteHeader({
  user,
  hasSellerProfile,
}: {
  user: HeaderUser | null;
  hasSellerProfile: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/games?q=${encodeURIComponent(q)}` : "/games");
    setMobileOpen(false);
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    setLoggingOut(false);
    router.push("/");
    router.refresh();
  }

  const navLinks = [
    { href: "/", label: "ร้านค้า" },
    { href: "/games", label: "ค้นหาเกม" },
    { href: "/fest", label: "กิจกรรมเดโม" },
    { href: "/wishlist", label: "รายการโปรด" },
    { href: "/cart", label: "ตะกร้า" },
    { href: "/library", label: "คลังเกม" },
    { href: "/studio", label: hasSellerProfile ? "สตูดิโอ" : "สมัครผู้ขาย" },
  ];
  if (user?.role === "admin") {
    navLinks.push({ href: "/admin", label: "ผู้ดูแลระบบ" });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#2E3442] bg-[#111318]/95 backdrop-blur">
      {/* Phase 1 Mock Mode Transparency Ribbon */}
      <div className="border-b border-[#3a2818] bg-[#241910] px-3 py-1.5 text-center text-xs text-[#FDBA74]">
        <span className="font-bold text-[#FF812E]">โหมดจำลองพัฒนา (Phase 1 Mock Mode):</span>{" "}
        ข้อมูลเกมและระบบชำระเงินทั้งหมดเป็นข้อมูลจำลองเพื่อทดสอบ ยังไม่มีการตัดเงินจริงหรือจ่ายเงินจริง
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="หน้าแรก Playforge"
            className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#FF812E]"
          >
            <PlayforgeLogo />
          </Link>

          <nav aria-label="เมนูหลัก" className="hidden items-center gap-0.5 xl:flex">
            {navLinks.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#20242C] text-[#FF812E]"
                      : "text-[#D4DBE8] hover:bg-[#20242C] hover:text-[#F5F6F8]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Search + Auth */}
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <form onSubmit={handleSearch} role="search" className="relative">
            <label htmlFor="header-search" className="sr-only">
              ค้นหาเกมใน Playforge
            </label>
            <input
              id="header-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเกม..."
              className="w-44 rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-1.5 pr-14 text-xs text-[#F5F6F8] placeholder-[#8C96AA] focus:border-[#FF812E] focus:outline-none xl:w-52"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-[#2D3340] px-2.5 py-0.5 text-xs font-semibold text-[#F5F6F8] hover:bg-[#FF812E] hover:text-[#111318]"
            >
              ค้นหา
            </button>
          </form>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href={user.role === "admin" ? "/admin" : "/library"}
                className="flex items-center gap-2 rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-1.5 text-xs"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                <span className="max-w-[140px] truncate font-semibold text-[#F5F6F8]">
                  {user.display_name}
                </span>
                <span className="rounded bg-[#111318] px-1.5 py-0.5 text-[10px] uppercase text-[#FF812E]">
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-lg border border-[#2E3442] px-3 py-1.5 text-xs font-medium text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#F5F6F8]"
              >
                ออกจากระบบ
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="pf-btn-primary rounded-lg px-4 py-2 text-sm"
            >
              เข้าสู่ระบบ / สมัคร
            </Link>
          )}
        </div>

        {/* Mobile / Tablet menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label="เปิดเมนูนำทาง"
          className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-2 text-xs font-semibold text-[#F5F6F8] xl:hidden"
        >
          {mobileOpen ? "ปิดเมนู" : "เมนู"}
        </button>
      </div>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#2E3442] bg-[#161920] px-4 py-4 xl:hidden">
          <form onSubmit={handleSearch} role="search" className="mb-3 flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเกม..."
              className="min-w-0 flex-1 rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-2 text-sm text-[#F5F6F8] placeholder-[#8C96AA]"
            />
            <button type="submit" className="pf-btn-primary rounded-lg px-4 py-2 text-sm">
              ค้นหา
            </button>
          </form>

          <nav aria-label="เมนูมือถือ" className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#F5F6F8] hover:bg-[#20242C]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-3 border-t border-[#2E3442] pt-3">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-[#D4DBE8]">
                  {user.display_name} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg border border-[#2E3442] px-3 py-1.5 text-xs text-[#F5F6F8]"
                >
                  ออกจากระบบ
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="pf-btn-primary block rounded-lg px-4 py-2 text-center text-sm"
              >
                เข้าสู่ระบบ / สมัครสมาชิก
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
