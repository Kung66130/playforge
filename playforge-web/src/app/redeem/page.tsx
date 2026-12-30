"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function RedeemKeyPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ gameTitle: string; gameSlug: string; orderNo: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await fetch("/api/keys/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(d.error || "ไม่สามารถแลกรหัสคีย์นี้ได้");
      return;
    }
    setSuccess({ gameTitle: d.gameTitle, gameSlug: d.gameSlug, orderNo: d.orderNo });
    setCode("");
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">แลกรหัส Game Key</h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          กรอกรหัสคีย์จากผู้พัฒนาเกม (เช่น `PF-XXXX-XXXX-XXXX`) เพื่อปลดล็อกเกมเข้าคลังของคุณทันที
        </p>
      </div>

      <form onSubmit={handleSubmit} className="pf-card space-y-4 rounded-2xl p-6">
        <div>
          <label htmlFor="redeem-code" className="mb-1 block text-xs font-semibold text-[#A6B0C3]">
            รหัส Game Key
          </label>
          <input
            id="redeem-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="PF-XXXX-XXXX-XXXX"
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-4 py-3 font-mono text-base tracking-wider text-[#F5F6F8] placeholder-[#6B7487]"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {success && (
          <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4 text-xs text-emerald-200">
            <p className="font-bold">✓ แลกรหัสสำเร็จ! คุณได้รับสิทธิ์เกม &quot;{success.gameTitle}&quot; แล้ว ({success.orderNo})</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/library" className="pf-btn-primary rounded-lg px-4 py-2 text-xs">
                ไปที่คลังเกม →
              </Link>
              <Link
                href={`/games/${success.gameSlug}`}
                className="rounded-lg border border-emerald-500/40 px-4 py-2 text-xs text-emerald-200"
              >
                ดูหน้าเกม
              </Link>
            </div>
          </div>
        )}

        <button type="submit" disabled={busy} className="pf-btn-primary w-full rounded-xl py-3 text-sm">
          {busy ? "กำลังตรวจสอบคีย์..." : "ยืนยันแลก Game Key"}
        </button>
      </form>
    </div>
  );
}
