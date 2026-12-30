import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { getCurrentAuth } from "@/lib/auth";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { LOCALE_COOKIE_NAME, NAV_LABELS, normalizeLocale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Playforge — ร้านเกมดิจิทัลไทย (Windows & Web)",
  description:
    "ร้านเกมดิจิทัลสำหรับตลาดไทย รองรับทั้งเกม Windows แบบดาวน์โหลดและเกมเว็บพร้อมทดลองเล่นเดโมทันที",
  applicationName: "Playforge",
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Playforge",
  },
};

export const viewport: Viewport = {
  themeColor: "#0d1117",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const auth = await getCurrentAuth();
  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const t = NAV_LABELS[locale];

  return (
    <html lang={locale}>
      <body className="flex min-h-screen flex-col bg-[#111318] text-[#F5F6F8] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#FF812E] focus:px-4 focus:py-2 focus:font-bold focus:text-[#111318]"
        >
          {t.skipToContent}
        </a>
        <SiteHeader
          user={auth?.user ?? null}
          hasSellerProfile={Boolean(auth?.seller)}
          locale={locale}
        />
        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
