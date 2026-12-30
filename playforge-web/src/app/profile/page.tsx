import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentAuth } from "@/lib/auth";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";
import { LOCALE_COOKIE_NAME, ROLE_LABELS, normalizeLocale } from "@/lib/i18n";

export default async function ProfilePage() {
  const auth = await getCurrentAuth();
  if (!auth) {
    redirect("/auth?next=/profile");
  }

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const isEn = locale === "en";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F6F8]">
            {isEn ? "Profile & Settings" : "โปรไฟล์และการตั้งค่า"}
          </h1>
          <p className="mt-1 text-sm text-[#9AA4B8]">
            {isEn
              ? "Manage your account details and language preferences."
              : "จัดการข้อมูลบัญชีและตั้งค่าภาษาของ Playforge"}
          </p>
        </div>
        <Link
          href="/library"
          className="rounded-lg border border-[#2E3442] bg-[#20242C] px-4 py-2 text-xs font-semibold text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#F5F6F8]"
        >
          {isEn ? "Back to Library" : "กลับไปคลังเกม"}
        </Link>
      </div>

      <section className="rounded-2xl border border-[#2E3442] bg-[#181C24] p-6">
        <h2 className="text-lg font-bold text-[#F5F6F8]">
          {isEn ? "Account Information" : "ข้อมูลบัญชี"}
        </h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4 border-b border-[#2E3442] pb-2">
            <dt className="text-[#9AA4B8]">
              {isEn ? "Display Name" : "ชื่อที่แสดง"}
            </dt>
            <dd className="font-semibold text-[#F5F6F8]">
              {auth.user.display_name}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-[#2E3442] pb-2">
            <dt className="text-[#9AA4B8]">{isEn ? "Email" : "อีเมล"}</dt>
            <dd className="font-semibold text-[#F5F6F8]">{auth.user.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#9AA4B8]">{isEn ? "Role" : "บทบาท"}</dt>
            <dd className="rounded bg-[#111318] px-2 py-0.5 text-xs font-semibold text-[#FF812E]">
              {ROLE_LABELS[locale][auth.user.role]}
            </dd>
          </div>
        </dl>
      </section>

      <ProfileSettingsClient
        initialLocale={locale}
        initialDisplayName={auth.user.display_name}
      />
    </div>
  );
}
