import type { Metadata } from "next";
import { getCurrentAuth } from "@/lib/auth";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Playforge — ร้านเกมดิจิทัลไทย (Windows & Web)",
  description:
    "ร้านเกมดิจิทัลสำหรับตลาดไทย รองรับทั้งเกม Windows แบบดาวน์โหลดและเกมเว็บพร้อมทดลองเล่นเดโมทันที",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getCurrentAuth();

  return (
    <html lang="th">
      <body className="flex min-h-screen flex-col bg-[#111318] text-[#F5F6F8] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#FF812E] focus:px-4 focus:py-2 focus:font-bold focus:text-[#111318]"
        >
          ข้ามไปยังเนื้อหาหลัก
        </a>
        <SiteHeader
          user={auth?.user ?? null}
          hasSellerProfile={Boolean(auth?.seller)}
        />
        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
