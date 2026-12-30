"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

const DEMO_ACCOUNTS = [
  { email: "player1@playforge.local", pw: "Player1234!", label: "ผู้เล่น 1 (มีเกม #00001 ในคลังแล้ว)", role: "player" },
  { email: "player2@playforge.local", pw: "Player1234!", label: "ผู้เล่น 2 (บัญชีว่างสำหรับทดสอบซื้อ)", role: "player" },
  { email: "seller1@playforge.local", pw: "Seller1234!", label: "ผู้ขาย 1 — สตูดิโอเขี้ยวไฟ", role: "seller" },
  { email: "seller2@playforge.local", pw: "Seller1234!", label: "ผู้ขาย 2 — เมฆาอินดี้ แล็บ", role: "seller" },
  { email: "pending-seller@playforge.local", pw: "Seller1234!", label: "ผู้สมัครร้าน (สถานะรอตรวจ)", role: "player" },
  { email: "admin@playforge.local", pw: "Admin1234!", label: "ผู้ดูแลระบบ Playforge", role: "admin" },
];

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";
  const oauthError = searchParams.get("oauth_error");
  const oauthErrorText =
    oauthError === "not_configured"
      ? "ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_ID และ GOOGLE_CLIENT_SECRET บนเซิร์ฟเวอร์ (ใส่ค่าใน .env.local หรือ Render Environment Variables เพื่อเปิดใช้งานปุ่ม Google)"
      : oauthError === "cancelled"
        ? "ยกเลิกการเข้าสู่ระบบด้วย Google"
        : oauthError === "invalid_state"
          ? "เซสชันการยืนยันตัวตน Google หมดอายุหรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง"
          : oauthError
            ? "ไม่สามารถเข้าสู่ระบบด้วย Google ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง"
            : null;
  const [mode, setMode] = useState<"login" | "register" | "recover">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [isMockAccount, setIsMockAccount] = useState(false);

  // Recovery states
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mockCodeDisplay, setMockCodeDisplay] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function doLogin(targetEmail: string, targetPw: string) {
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: targetEmail, password: targetPw }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setMessage({ type: "err", text: data.error || "เข้าสู่ระบบไม่สำเร็จ" });
      return;
    }
    const role = data.user?.role;
    router.push(role === "admin" ? "/admin" : role === "seller" ? "/studio" : "/library");
    router.refresh();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === "login") {
      await doLogin(email, password);
      return;
    }

    if (mode === "register") {
      setBusy(true);
      setMessage(null);
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, displayName, isMock: isMockAccount }),
      });
      const data = await res.json();
      setBusy(false);
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "สมัครสมาชิกไม่สำเร็จ" });
        return;
      }
      router.push("/library");
      router.refresh();
      return;
    }

    // Recovery mode
    setBusy(true);
    setMessage(null);
    const action = recoveryCode.trim() ? "reset" : "request";
    const res = await fetch("/api/auth/recover", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action,
        email,
        code: recoveryCode,
        newPassword,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setMessage({ type: "err", text: data.error || "กู้บัญชีไม่สำเร็จ" });
      return;
    }
    if (data.mockRecoveryCode) {
      setMockCodeDisplay(data.mockRecoveryCode);
      setRecoveryCode(data.mockRecoveryCode);
    }
    setMessage({ type: "ok", text: data.message });
    if (action === "reset") {
      setMode("login");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">เข้าสู่ระบบ / สมัครสมาชิก Playforge</h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">จัดการบัญชีผู้เล่น สมัครเป็นผู้พัฒนา หรือสลับบัญชีจำลองเพื่อทดสอบระบบ</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
      {/* Main Form */}
      <section className="pf-card rounded-2xl p-6 lg:col-span-7">
        <div className="mb-5 flex flex-wrap gap-2 border-b border-[#2E3442] pb-4">
          {[
            { id: "login", label: "เข้าสู่ระบบ" },
            { id: "register", label: "สมัครสมาชิกใหม่" },
            { id: "recover", label: "กู้คืนบัญชี" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id as "login" | "register" | "recover");
                setMessage(null);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                mode === t.id
                  ? "bg-[#FF812E] text-[#111318]"
                  : "border border-[#2E3442] bg-[#161920] text-[#D4DBE8]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {oauthErrorText && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {oauthErrorText}
          </div>
        )}

        {mode !== "recover" && (
          <div className="mb-5 space-y-4">
            <a
              href={`/api/auth/google?next=${encodeURIComponent(nextUrl)}`}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#3A4356] bg-[#161920] px-4 py-3 text-sm font-bold text-[#F5F6F8] transition hover:border-[#FF812E] hover:bg-[#1E232E]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
              </svg>
              เข้าสู่ระบบ / สมัครด้วยบัญชี Google
            </a>
            <div className="flex items-center gap-3 text-xs text-[#7D879B]">
              <span className="h-px flex-1 bg-[#2E3442]" />
              <span>หรือใช้อีเมลและรหัสผ่าน</span>
              <span className="h-px flex-1 bg-[#2E3442]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
                ชื่อแสดงผล (Display Name)
              </label>
              <input
                id="auth-name"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="เช่น ก้องภพ"
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-sm text-[#F5F6F8]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
              อีเมล
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-sm text-[#F5F6F8]"
            />
          </div>

          {mode !== "recover" && (
            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
                รหัสผ่าน {mode === "register" ? "(อย่างน้อย 8 ตัวอักษร)" : ""}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-sm text-[#F5F6F8]"
              />
            </div>
          )}

          {mode === "register" && (
            <label className="flex items-start gap-2.5 rounded-xl border border-[#2E3442] bg-[#161920] p-3 text-xs text-[#D4DBE8]">
              <input
                type="checkbox"
                checked={isMockAccount}
                onChange={(e) => setIsMockAccount(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#FF812E]"
              />
              <span>
                ระบุว่าเป็นบัญชีจำลอง (ถ้าไม่ติ๊ก จะถูกนับเป็น <strong>ผู้ทดสอบจริง Closed Beta</strong> แยกจากบัญชีจำลองในรายงานสัปดาห์ที่ 8)
              </span>
            </label>
          )}

          {mode === "recover" && (
            <div className="space-y-3 rounded-xl border border-[#2E3442] bg-[#161920] p-4">
              <p className="text-xs text-[#A6B0C3]">
                ขั้นที่ 1: กรอกอีเมลแล้วกด &quot;ขอรหัสกู้บัญชี&quot; • ขั้นที่ 2: กรอกรหัสที่ได้รับพร้อมรหัสผ่านใหม่
              </p>
              {mockCodeDisplay && (
                <div className="rounded-lg border border-[#FF812E]/50 bg-[#2A1D12] p-2.5 text-xs text-[#FDBA74]">
                  รหัสกู้บัญชี (Mock Dev Mode): <strong className="font-mono text-[#FF812E]">{mockCodeDisplay}</strong>
                </div>
              )}
              <div>
                <label htmlFor="rec-code" className="mb-1 block text-xs text-[#A6B0C3]">
                  รหัสกู้บัญชี (เว้นว่างไว้เพื่อขอรหัสใหม่)
                </label>
                <input
                  id="rec-code"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="PF-123456"
                  className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                />
              </div>
              {recoveryCode.trim() && (
                <div>
                  <label htmlFor="rec-newpw" className="mb-1 block text-xs text-[#A6B0C3]">
                    รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)
                  </label>
                  <input
                    id="rec-newpw"
                    type="password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                  />
                </div>
              )}
            </div>
          )}

          {message && (
            <div
              role="alert"
              className={`rounded-xl border p-3 text-xs ${
                message.type === "ok"
                  ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                  : "border-rose-500/40 bg-rose-950/50 text-rose-200"
              }`}
            >
              {message.text}
            </div>
          )}

          <button type="submit" disabled={busy} className="pf-btn-primary w-full rounded-xl px-5 py-3 text-sm">
            {busy
              ? "กำลังดำเนินการ..."
              : mode === "login"
                ? "เข้าสู่ระบบ"
                : mode === "register"
                  ? "สมัครสมาชิก"
                  : recoveryCode.trim()
                    ? "ยืนยันตั้งรหัสผ่านใหม่"
                    : "ขอรหัสกู้บัญชี"}
          </button>
        </form>
      </section>

      {/* Quick Phase 1 Mock Switcher */}
      <aside className="pf-card space-y-3 rounded-2xl p-6 lg:col-span-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#F5F6F8]">บัญชีทดลอง (Phase 1 Dev)</h2>
          <span className="rounded bg-[#2A1D12] px-2 py-0.5 text-[10px] font-bold text-[#FF812E]">
            MOCK ONLY
          </span>
        </div>
        <p className="text-xs text-[#A6B0C3]">
          คลิกเพื่อเข้าสู่ระบบทันทีสำหรับทดสอบบทบาท ผู้เล่น / ผู้ขาย / แอดมิน และสิทธิ์ข้ามบัญชี
        </p>
        <div className="space-y-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              disabled={busy}
              onClick={() => doLogin(acc.email, acc.pw)}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#2E3442] bg-[#161920] px-3.5 py-2.5 text-left transition hover:border-[#FF812E]"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-[#F5F6F8]">{acc.label}</div>
                <div className="truncate font-mono text-[11px] text-[#8C96AA]">{acc.email}</div>
              </div>
              <span className="shrink-0 rounded bg-[#20242C] px-2 py-0.5 text-[10px] font-bold uppercase text-[#FF812E]">
                {acc.role}
              </span>
            </button>
          ))}
        </div>
      </aside>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดหน้าเข้าสู่ระบบ...</div>}>
      <AuthPageInner />
    </Suspense>
  );
}
