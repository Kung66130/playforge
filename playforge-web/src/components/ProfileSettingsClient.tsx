"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LOCALE_COOKIE_NAME, ROLE_LABELS, type Locale } from "@/lib/i18n";

export function ProfileSettingsClient({
  initialLocale,
  initialDisplayName,
  email,
  role,
}: {
  initialLocale: Locale;
  initialDisplayName: string;
  email: string;
  role: "player" | "seller" | "admin";
}) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [draftName, setDraftName] = useState(initialDisplayName);
  const [editingName, setEditingName] = useState(false);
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
        body: JSON.stringify({ displayName: draftName }),
      });
      const data = (await res.json()) as { error?: string; displayName?: string };
      if (!res.ok) {
        setNameMsg({
          type: "err",
          text: data.error || (isEn ? "Failed to update name." : "บันทึกชื่อไม่สำเร็จ"),
        });
      } else {
        const nextName = data.displayName ?? draftName.trim();
        setDisplayName(nextName);
        setDraftName(nextName);
        setEditingName(false);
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
          {isEn ? "Account Information" : "ข้อมูลบัญชี"}
        </h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E3442] pb-3">
            <dt className="text-[#9AA4B8]">
              {isEn ? "Display Name" : "ชื่อที่แสดง"}
            </dt>
            <dd className="flex items-center gap-2">
              {editingName ? (
                <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    minLength={2}
                    maxLength={60}
                    required
                    autoFocus
                    className="rounded-lg border border-[#FF812E] bg-[#20242C] px-3 py-1.5 text-sm text-[#F5F6F8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="pf-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                  >
                    {savingName
                      ? isEn
                        ? "Saving..."
                        : "กำลังบันทึก..."
                      : isEn
                        ? "Save"
                        : "บันทึก"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(displayName);
                      setEditingName(false);
                      setNameMsg(null);
                    }}
                    className="rounded-lg border border-[#2E3442] px-3 py-1.5 text-xs text-[#A6B0C3] hover:text-[#F5F6F8]"
                  >
                    {isEn ? "Cancel" : "ยกเลิก"}
                  </button>
                </form>
              ) : (
                <>
                  <span className="font-semibold text-[#F5F6F8]">{displayName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(displayName);
                      setEditingName(true);
                      setNameMsg(null);
                    }}
                    aria-label={isEn ? "Edit display name" : "แก้ไขชื่อที่แสดง"}
                    title={isEn ? "Edit display name" : "แก้ไขชื่อที่แสดง"}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#2E3442] bg-[#20242C] text-[#A6B0C3] transition-colors hover:border-[#FF812E] hover:text-[#FF812E]"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    >
                      <path d="M2.695 14.763l-1.262 3.154a.5.5 0 00.65.65l3.155-1.262a4 4 0 001.343-.885L17.5 5.5a2.121 2.121 0 00-3-3L3.58 13.42a4 4 0 00-.885 1.343z" />
                    </svg>
                  </button>
                </>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-[#2E3442] pb-2">
            <dt className="text-[#9AA4B8]">{isEn ? "Email" : "อีเมล"}</dt>
            <dd className="font-semibold text-[#F5F6F8]">{email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#9AA4B8]">{isEn ? "Role" : "บทบาท"}</dt>
            <dd className="rounded bg-[#111318] px-2 py-0.5 text-xs font-semibold text-[#FF812E]">
              {ROLE_LABELS[locale][role]}
            </dd>
          </div>
        </dl>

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
