"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatBaht } from "@/lib/money";

interface ControlsState {
  checkoutPaused: boolean;
  checkoutPauseReason: string;
  dailyGmvCapSatang: number;
  requireVerifiedKycForCheckout: boolean;
  emergencyContact: string;
}

export function AdminOperationsClient() {
  const [controls, setControls] = useState<ControlsState | null>(null);
  const [todayGmvSatang, setTodayGmvSatang] = useState(0);
  const [pauseReason, setPauseReason] = useState("");
  const [dailyCapBaht, setDailyCapBaht] = useState("50000");
  const [requireKyc, setRequireKyc] = useState(false);
  const [emergencyContact, setEmergencyContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/system");
    if (res.ok) {
      const data = await res.json();
      setControls(data.controls);
      setTodayGmvSatang(data.todayGmvSatang ?? 0);
      setPauseReason(data.controls.checkoutPauseReason || "");
      setDailyCapBaht(String(Math.round((data.controls.dailyGmvCapSatang ?? 0) / 100)));
      setRequireKyc(Boolean(data.controls.requireVerifiedKycForCheckout));
      setEmergencyContact(data.controls.emergencyContact || "");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/system").then(async (res) => {
      if (!active || !res.ok) return;
      const data = await res.json();
      setControls(data.controls);
      setTodayGmvSatang(data.todayGmvSatang ?? 0);
      setPauseReason(data.controls.checkoutPauseReason || "");
      setDailyCapBaht(String(Math.round((data.controls.dailyGmvCapSatang ?? 0) / 100)));
      setRequireKyc(Boolean(data.controls.requireVerifiedKycForCheckout));
      setEmergencyContact(data.controls.emergencyContact || "");
    });
    return () => {
      active = false;
    };
  }, []);

  async function toggleKillSwitch(nextPaused: boolean) {
    setBusy(true);
    setFeedback(null);
    const res = await fetch("/api/admin/system", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        checkoutPaused: nextPaused,
        checkoutPauseReason: nextPaused
          ? pauseReason.trim() || "ปิดรับคำสั่งซื้อชั่วคราวเพื่อตรวจสอบความถูกต้องของระบบ"
          : "",
      }),
    });
    setBusy(false);
    if (res.ok) {
      setFeedback(
        nextPaused
          ? "เปิด Kill-Switch เรียบร้อยแล้ว — การสร้างคำสั่งซื้อใหม่ทั้งหมดถูกระงับชั่วคราวทันที"
          : "ปิด Kill-Switch แล้ว — ระบบกลับมาเปิดรับคำสั่งซื้อตามปกติ"
      );
      await load();
    } else {
      const d = await res.json();
      setFeedback(d.error || "อัปเดตไม่สำเร็จ");
    }
  }

  async function saveLimits(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await fetch("/api/admin/system", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        dailyGmvCapBaht: Number(dailyCapBaht),
        requireVerifiedKycForCheckout: requireKyc,
        emergencyContact,
        auditReason: "ปรับเพดานธุรกรรมรายวันและนโยบาย KYC ในศูนย์ปฏิบัติการ",
      }),
    });
    setBusy(false);
    if (res.ok) {
      setFeedback("บันทึกเพดานธุรกรรมรายวัน นโยบาย KYC และช่องทางฉุกเฉินเรียบร้อยแล้ว (ลง Audit Log แล้ว)");
      await load();
    } else {
      const d = await res.json();
      setFeedback(d.error || "บันทึกไม่สำเร็จ");
    }
  }

  if (!controls) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดแผงควบคุมระบบ...</div>;
  }

  const capPct =
    controls.dailyGmvCapSatang > 0
      ? Math.min(100, Math.round((todayGmvSatang / controls.dailyGmvCapSatang) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl border border-[#FF812E]/40 bg-[#2A1D12] p-3.5 text-xs text-[#FDBA74]">
          {feedback}
        </div>
      )}

      {/* 1. Emergency Kill-Switch (Week 15) */}
      <section
        className={`pf-card rounded-2xl p-6 ${
          controls.checkoutPaused ? "border-rose-500/60 bg-rose-950/20" : "border-[#2E3442]"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                controls.checkoutPaused
                  ? "bg-rose-600 text-white"
                  : "bg-emerald-950 text-emerald-300 border border-emerald-500/40"
              }`}
            >
              {controls.checkoutPaused
                ? "⚠ KILL-SWITCH ทำงานอยู่ (ปิดการซื้อชั่วคราว)"
                : "✓ ระบบรับคำสั่งซื้อเปิดทำงานปกติ"}
            </span>
            <h2 className="mt-3 text-lg font-extrabold text-[#F5F6F8]">
              สวิตช์ฉุกเฉินหยุดการซื้อชั่วคราว (Week 15 Incident Kill-Switch)
            </h2>
            <p className="mt-1 text-xs text-[#A6B0C3]">
              ใช้เมื่อพบยอดไม่ตรง การให้สิทธิ์ผิดบัญชี หรือเหตุขัดข้องจากผู้ให้บริการรับชำระเงิน เมื่อเปิดใช้งาน `POST /api/orders` จะถูกปฏิเสธด้วย 503 ทันที
            </p>
          </div>

          <div className="flex gap-2">
            {controls.checkoutPaused ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => toggleKillSwitch(false)}
                className="pf-btn-primary rounded-xl px-5 py-2.5 text-xs"
              >
                ปิด Kill-Switch (เปิดขายปกติ)
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => toggleKillSwitch(true)}
                className="rounded-xl border border-rose-500 bg-rose-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-rose-500"
              >
                เปิด Kill-Switch หยุดการซื้อทันที
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs text-[#A6B0C3]">ข้อความแจ้งผู้ซื้อเมื่อปิดการซื้อชั่วคราว</label>
          <input
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            placeholder="เช่น ปิดปรับปรุงระบบรับชำระเงินชั่วคราวเพื่อตรวจสอบยอดประจำวัน"
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2.5 text-xs text-[#F5F6F8]"
          />
        </div>
      </section>

      {/* 2. Daily GMV Cap & KYC Gate (Weeks 10 & 16) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveLimits} className="pf-card space-y-4 rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#F5F6F8]">
            เพดานธุรกรรมรายวัน & เงื่อนไข KYC (Weeks 10 & 16)
          </h2>

          <div className="rounded-xl bg-[#161920] p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-[#A6B0C3]">ยอดคำสั่งซื้อวันนี้ (pending + paid):</span>
              <span className="font-bold text-[#F5F6F8]">
                {formatBaht(todayGmvSatang)} /{" "}
                {controls.dailyGmvCapSatang > 0 ? formatBaht(controls.dailyGmvCapSatang) : "ไม่จำกัด"}
              </span>
            </div>
            {controls.dailyGmvCapSatang > 0 && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#111318]">
                <div className="h-full bg-[#FF812E]" style={{ width: `${capPct}%` }} />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#A6B0C3]">
              เพดานยอดขายรวมต่อวัน (บาท • ใส่ 0 หากไม่จำกัด)
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              value={dailyCapBaht}
              onChange={(e) => setDailyCapBaht(e.target.value)}
              className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2 text-sm text-[#F5F6F8]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#2E3442] bg-[#161920] p-3.5 text-xs">
            <input
              type="checkbox"
              checked={requireKyc}
              onChange={(e) => setRequireKyc(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#FF812E]"
            />
            <span>
              <b className="text-[#F5F6F8]">บังคับให้ร้านต้องผ่าน KYC (`verified`) ก่อนเปิดรับคำสั่งซื้อ</b>
              <span className="mt-0.5 block text-[#A6B0C3]">
                แนะนำเปิดใช้งานในสัปดาห์ที่ 10 และ 16 เพื่อกันไม่ให้ร้านที่ยังไม่ผ่านการยืนยันตัวตนรับเงินจริง
              </span>
            </span>
          </label>

          <div>
            <label className="mb-1 block text-xs text-[#A6B0C3]">ผู้รับผิดชอบและช่องทางติดต่อฉุกเฉิน (Section 08)</label>
            <input
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2 text-xs text-[#F5F6F8]"
            />
          </div>

          <button type="submit" disabled={busy} className="pf-btn-primary rounded-xl px-5 py-2.5 text-xs">
            บันทึกการตั้งค่าความปลอดภัย
          </button>
        </form>

        {/* 3. Backup & Incident Drill Card (Week 15) */}
        <section className="pf-card flex flex-col justify-between space-y-4 rounded-2xl p-6">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#F5F6F8]">
              ซ้อมสำรองข้อมูลและรับเหตุขัดข้อง (Week 15 Drill)
            </h2>
            <p className="text-xs leading-relaxed text-[#A6B0C3]">
              ส่งออกข้อมูลตารางทั้งหมดเป็นไฟล์ JSON (ตัดรหัสผ่านและ Session Token ออกอัตโนมัติ) เพื่อเก็บสำรองและตรวจสอบความครบถ้วนของข้อมูลบัญชี สิทธิ์ผู้เล่น และ Audit Logs
            </p>
            <ul className="space-y-1.5 rounded-xl bg-[#161920] p-4 text-xs text-[#D4DBE8]">
              <li>1. ซ้อมเปิด Kill-Switch หยุดการซื้อและตรวจว่า `POST /api/orders` คืน `503`</li>
              <li>2. ซ้อมระงับบิลด์ที่มีปัญหาในหน้าคิวตรวจ (`/admin`) เพื่อหยุดลิงก์ดาวน์โหลดทันที</li>
              <li>3. ซ้อมดาวน์โหลด Backup Snapshot และตรวจว่ายอดขายตรงกับ Ledger</li>
              <li>4. ตรวจสอบช่องทางแจ้งละเมิดลิขสิทธิ์/อุทธรณ์ที่หน้า `/legal`</li>
            </ul>
          </div>

          <a
            href="/api/admin/backup"
            className="pf-btn-primary block rounded-xl px-5 py-3 text-center text-xs"
          >
            ดาวน์โหลด Backup Snapshot (JSON • ไม่มีรหัสผ่าน/ความลับ)
          </a>
        </section>
      </div>
    </div>
  );
}
