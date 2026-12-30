import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentAuth } from "@/lib/auth";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";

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

      <ProfileSettingsClient
        initialLocale={locale}
        initialDisplayName={auth.user.display_name}
        email={auth.user.email}
        role={auth.user.role}
      />
    </div>
  );
}
