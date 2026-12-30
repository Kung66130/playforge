"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LOCALE_COOKIE_NAME, type Locale } from "@/lib/i18n";

export function ProfileSettingsClient({
  initialLocale,
  initialDisplayName,
}: {
  initialLocale: Locale;
  initialDisplayName: string;
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [savingName, setSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const isEn = locale === "en";

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    setSavingName(true);
    setNameMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      const data = (await res.json()) as { error?: string; displayName?: string };
      if (!res.ok) {
        setNameMsg({
          type: "err",
          text: data.error || (isEn ? "Failed to update name." : "บันทึกชื่อไม่สำเร็จ"),
        });
      } else {
        setDisplayName(data.displayName ?? displayName.trim());
        setNameMsg({
          type: "ok",
          text: isEn ? "Display name updated." : "อัปเดตชื่อที่แสดงเรียบร้อยแล้ว",
        });
        router.refresh();
      }
    } catch {
      setNameMsg({
        type: "err",
        text: isEn ? "Connection error." : "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ",
      });
    } finally {
      setSavingName(false);
    }
  }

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
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#2E3442] bg-[#181C24] p-6">
        <h2 className="text-lg font-bold text-[#F5F6F8]">
          {isEn ? "Display Name" : "ชื่อที่แสดง"}
        </h2>
        <p className="mt-1 text-sm text-[#9AA4B8]">
          {isEn
            ? "This name appears on your profile and across Playforge."
            : "ชื่อนี้จะแสดงบนโปรไฟล์และหน้าต่าง ๆ ของ Playforge"}
        </p>

        <form onSubmit={handleSaveName} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            minLength={2}
            maxLength={60}
            required
            className="flex-1 rounded-xl border border-[#2E3442] bg-[#20242C] px-4 py-2.5 text-sm text-[#F5F6F8] focus:border-[#FF812E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingName}
            className="pf-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            {savingName
              ? isEn
                ? "Saving..."
                : "กำลังบันทึก..."
              : isEn
                ? "Save Name"
                : "บันทึกชื่อ"}
          </button>
        </form>

        {nameMsg && (
          <p
            className={`mt-3 text-xs font-medium ${
              nameMsg.type === "ok" ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {nameMsg.text}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-[#2E3442] bg-[#181C24] p-6">
        <h2 className="text-lg font-bold text-[#F5F6F8]">
          {isEn ? "Language Settings" : "ตั้งค่าภาษา"}
        </h2>
        <p className="mt-1 text-sm text-[#9AA4B8]">
          {isEn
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
    </div>
  );
}
