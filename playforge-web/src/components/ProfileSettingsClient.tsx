"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LOCALE_COOKIE_NAME, type Locale } from "@/lib/i18n";

export function ProfileSettingsClient({
  initialLocale,
}: {
  initialLocale: Locale;
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  function handleSelectLocale(next: Locale) {
    setLocale(next);
    document.cookie = `${LOCALE_COOKIE_NAME}=${next}; path=/; max-age=31536000; samesite=lax`;
    setSavedMsg(
      next === "en"
        ? "Language updated to English."
        : "เปลี่ยนภาษาเรียบร้อยแล้ว (ภาษาไทย)"
    );
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-[#2E3442] bg-[#181C24] p-6">
      <h2 className="text-lg font-bold text-[#F5F6F8]">
        {locale === "en" ? "Language Settings" : "ตั้งค่าภาษา"}
      </h2>
      <p className="mt-1 text-sm text-[#9AA4B8]">
        {locale === "en"
          ? "Choose your preferred display language for Playforge."
          : "เลือกภาษาสำหรับแสดงผลเมนูและหน้าโปรไฟล์บน Playforge"}
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => handleSelectLocale("th")}
          aria-pressed={locale === "th"}
          className={`rounded-xl border px-5 py-3 text-sm font-semibold transition-colors ${
            locale === "th"
              ? "border-[#FF812E] bg-[#FF812E]/15 text-[#FF812E]"
              : "border-[#2E3442] bg-[#20242C] text-[#D4DBE8] hover:border-[#FF812E]"
          }`}
        >
          ภาษาไทย (TH)
        </button>
        <button
          type="button"
          onClick={() => handleSelectLocale("en")}
          aria-pressed={locale === "en"}
          className={`rounded-xl border px-5 py-3 text-sm font-semibold transition-colors ${
            locale === "en"
              ? "border-[#FF812E] bg-[#FF812E]/15 text-[#FF812E]"
              : "border-[#2E3442] bg-[#20242C] text-[#D4DBE8] hover:border-[#FF812E]"
          }`}
        >
          English (EN)
        </button>
      </div>

      {savedMsg && (
        <p className="mt-3 text-xs font-medium text-emerald-400">{savedMsg}</p>
      )}
    </section>
  );
}
