"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { formatBaht } from "@/lib/money";

interface PromoRow {
  id: string;
  code: string;
  title: string;
  game_id: string | null;
  game_title: string | null;
  discount_pct: number;
  starts_at: string;
  ends_at: string;
  is_active: number;
}

interface ReconData {
  allBalanced: boolean;
  checks: {
    id: string;
    label: string;
    passed: boolean;
    expectedSatang: number;
    actualSatang: number;
  }[];
  disputes: {
    id: string;
    order_no: string;
    provider_dispute_ref: string;
    game_title_snapshot: string;
    buyer_email: string;
    amount_satang: number;
    reason: string;
    status: string;
    created_at: string;
  }[];
}

const THAI_PROVIDERS = [
  {
    name: "Stripe Thailand (Connect)",
    promptPay: "1.65% (อ้างอิงหน้าเว็บ)",
    card: "3.65% + ฿10",
    splitSupport: "รองรับ Marketplace / Connect (ต้องขออนุมัติหมวดเกมดิจิทัล)",
    settlement: "T+7 ถึง T+14 วัน (ขึ้นกับความเสี่ยง)",
    note: "เอกสาร API ดีมาก รองรับ Webhook + Dispute API ครบ",
  },
  {
    name: "Omise / Opn Payments",
    promptPay: "1.65% (ต่อรองตามวอลุ่ม)",
    card: "3.65% (ไม่มีค่าคงที่ ฿10 ช่วยเกมราคาต่ำ)",
    splitSupport: "รองรับ Transfer / Sub-merchant ตามเงื่อนไขสัญญา",
    settlement: "T+7 ถึง T+15 วัน",
    note: "เหมาะกับเกมราคาต่ำ ฿49–฿99 หากไม่มีค่าธรรมเนียมคงที่ต่อรายการ",
  },
  {
    name: "2C2P / ผู้ให้บริการไทยอื่นๆ",
    promptPay: "ขอใบเสนอราคาเป็นลายลักษณ์อักษร",
    card: "ขอใบเสนอราคาเป็นลายลักษณ์อักษร",
    splitSupport: "ต้องสอบถามเงื่อนไขการแยกเงินผู้ขายและเงินสำรอง",
    settlement: "T+7 ถึง T+30 วัน",
    note: "ต้องยืนยันเป็นลายลักษณ์อักษรก่อนเริ่ม Week 10",
  },
];

export function AdminGrowthClient() {
  const [tab, setTab] = useState<"phase2" | "phase3" | "phase4">("phase2");
  const [recon, setRecon] = useState<ReconData | null>(null);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [games, setGames] = useState<{ id: string; game_code: string; title: string }[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Dispute form
  const [disputeOrder, setDisputeOrder] = useState("PF-MOCK-2026-0001");
  const [disputeReason, setDisputeReason] = useState("จำลองข้อพิพาท Chargeback เพื่อทดสอบคิว Week 13");

  // Promo form
  const [promoCode, setPromoCode] = useState("");
  const [promoTitle, setPromoTitle] = useState("");
  const [promoGameId, setPromoGameId] = useState("ALL");
  const [promoDiscount, setPromoDiscount] = useState("15");

  // Phase 4 Launcher ROI Evaluator + Live Manifest preview
  const [repeatWinUsers, setRepeatWinUsers] = useState(1200);
  const [avgUpdatesPerMonth, setAvgUpdatesPerMonth] = useState(2);
  const [launcherMaintCostBaht, setLauncherMaintCostBaht] = useState(15000);
  const [codeSignAnnualBaht, setCodeSignAnnualBaht] = useState(18000);
  const [manifestGameId, setManifestGameId] = useState("game-00001");
  const [manifestJson, setManifestJson] = useState<string>("");

  const loadAll = useCallback(async () => {
    const [rRes, pRes] = await Promise.all([
      fetch("/api/admin/reconciliation"),
      fetch("/api/admin/promotions"),
    ]);
    if (rRes.ok) setRecon(await rRes.json());
    if (pRes.ok) {
      const pData = await pRes.json();
      setPromos(pData.promotions ?? []);
      setGames(pData.games ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/reconciliation"),
      fetch("/api/admin/promotions"),
    ]).then(async ([rRes, pRes]) => {
      if (!active) return;
      if (rRes.ok) setRecon(await rRes.json());
      if (pRes.ok) {
        const pData = await pRes.json();
        setPromos(pData.promotions ?? []);
        setGames(pData.games ?? []);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void fetch(`/api/launcher/manifest/${manifestGameId}`)
      .then((r) => r.json())
      .then((d) => setManifestJson(JSON.stringify(d, null, 2)))
      .catch(() => {});
  }, [manifestGameId]);

  const launcherEval = useMemo(() => {
    const monthlyTotalCost = launcherMaintCostBaht + Math.round(codeSignAnnualBaht / 12);
    const costPerActiveWinUser = repeatWinUsers > 0 ? monthlyTotalCost / repeatWinUsers : Infinity;
    const totalAutoUpdates = repeatWinUsers * avgUpdatesPerMonth;
    const recommend = repeatWinUsers >= 1000 && costPerActiveWinUser <= 20;
    return {
      monthlyTotalCost,
      costPerActiveWinUser,
      totalAutoUpdates,
      recommend,
    };
  }, [repeatWinUsers, avgUpdatesPerMonth, launcherMaintCostBaht, codeSignAnnualBaht]);

  async function handleRecordDispute(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/reconciliation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: disputeOrder, reason: disputeReason }),
    });
    const d = await res.json();
    if (!res.ok) setFeedback(`เปิดข้อพิพาทไม่สำเร็จ: ${d.error}`);
    else {
      setFeedback(`บันทึกข้อพิพาทจำลอง ${d.dispute.provider_dispute_ref} เรียบร้อยแล้ว`);
      await loadAll();
    }
  }

  async function handleCreatePromo(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/promotions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: promoCode,
        title: promoTitle,
        gameId: promoGameId,
        discountPct: Number(promoDiscount),
        daysValid: 14,
      }),
    });
    const d = await res.json();
    if (!res.ok) setFeedback(`สร้างโปรโมชันไม่สำเร็จ: ${d.error}`);
    else {
      setFeedback(`สร้างโปรโมชัน ${d.promotion.code} เรียบร้อยแล้ว (มีผลกับราคาหน้าร้านและ Checkout ทันที)`);
      setPromoCode("");
      setPromoTitle("");
      await loadAll();
    }
  }

  async function togglePromo(id: string, isActive: boolean) {
    await fetch("/api/admin/promotions", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "phase2", label: "Phase 2: เปรียบเทียบผู้ให้บริการ, กระทบยอด & ข้อพิพาท" },
          { id: "phase3", label: "Phase 3: จัดการโปรโมชัน & แคมเปญส่วนลด" },
          { id: "phase4", label: "Phase 4: ประเมิน Windows Launcher & Update Manifest" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as "phase2" | "phase3" | "phase4")}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              tab === t.id
                ? "bg-[#20242C] text-[#FF812E] border border-[#FF812E]"
                : "border border-[#2E3442] bg-[#161920] text-[#D4DBE8]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#FF812E]/40 bg-[#2A1D12] p-3 text-xs text-[#FDBA74]">
          {feedback}
        </div>
      )}

      {/* PHASE 2 TAB */}
      {tab === "phase2" && (
        <div className="space-y-6">
          {/* Week 12 Automated Reconciliation Checks */}
          <section className="pf-card space-y-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#F5F6F8]">
                ตรวจกระทบยอดบัญชีอัตโนมัติ (Week 12 Integrity Checks)
              </h2>
              {recon && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    recon.allBalanced
                      ? "bg-emerald-950 text-emerald-300 border border-emerald-500/40"
                      : "bg-rose-950 text-rose-300 border border-rose-500/40"
                  }`}
                >
                  {recon.allBalanced ? "✓ ยอดบัญชีตรงกัน 100%" : "⚠ พบความคลาดเคลื่อน"}
                </span>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {recon?.checks.map((c) => (
                <div key={c.id} className="rounded-xl bg-[#161920] p-3.5 text-xs">
                  <p className="font-bold text-[#F5F6F8]">
                    <span className={c.passed ? "text-emerald-400" : "text-rose-400"}>
                      {c.passed ? "✓" : "✕"}
                    </span>{" "}
                    {c.label}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#A6B0C3]">
                    คาดหวัง: {c.id === "zero_orphan_entitlements" ? c.expectedSatang : formatBaht(c.expectedSatang, { alwaysDecimals: true })} •
                    จริง: {c.id === "zero_orphan_entitlements" ? c.actualSatang : formatBaht(c.actualSatang, { alwaysDecimals: true })}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Week 9 Thai Payment Provider Comparison */}
          <section className="pf-card overflow-x-auto rounded-2xl p-5">
            <h2 className="mb-3 text-base font-bold text-[#F5F6F8]">
              ตารางเปรียบเทียบผู้ให้บริการรับเงินไทย (Week 9 — สำหรับขอใบเสนอราคาเป็นลายลักษณ์อักษร)
            </h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
                <tr>
                  <th className="py-2 pr-3">ผู้ให้บริการ</th>
                  <th className="py-2 pr-3">PromptPay</th>
                  <th className="py-2 pr-3">บัตรเครดิต/เดบิต</th>
                  <th className="py-2 pr-3">การแบ่งเงินผู้ขาย</th>
                  <th className="py-2 pr-3">รอบเงินเข้า</th>
                  <th className="py-2">ข้อสังเกต</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252A36]">
                {THAI_PROVIDERS.map((p) => (
                  <tr key={p.name}>
                    <td className="py-2.5 pr-3 font-bold text-[#FF812E]">{p.name}</td>
                    <td className="py-2.5 pr-3">{p.promptPay}</td>
                    <td className="py-2.5 pr-3">{p.card}</td>
                    <td className="py-2.5 pr-3 text-[#D4DBE8]">{p.splitSupport}</td>
                    <td className="py-2.5 pr-3">{p.settlement}</td>
                    <td className="py-2.5 text-[#A6B0C3]">{p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Week 13 Disputes / Chargeback Tracker */}
          <section className="pf-card space-y-4 rounded-2xl p-5">
            <h2 className="text-base font-bold text-[#F5F6F8]">
              บันทึกข้อพิพาท / Chargeback (Week 13 — โหมดซ้อมจำลอง)
            </h2>
            <form onSubmit={handleRecordDispute} className="flex flex-wrap gap-2">
              <input
                required
                value={disputeOrder}
                onChange={(e) => setDisputeOrder(e.target.value)}
                placeholder="เลขคำสั่งซื้อ เช่น PF-MOCK-2026-0001"
                className="w-56 rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              />
              <input
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="เหตุผลข้อพิพาท..."
                className="min-w-[220px] flex-1 rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              />
              <button type="submit" className="pf-btn-primary rounded-xl px-4 py-2 text-xs">
                บันทึกข้อพิพาทจำลอง
              </button>
            </form>
            {recon && recon.disputes.length > 0 && (
              <div className="space-y-2">
                {recon.disputes.map((d) => (
                  <div key={d.id} className="rounded-xl bg-[#161920] p-3 text-xs">
                    <span className="font-mono font-bold text-[#FF812E]">{d.provider_dispute_ref}</span> •{" "}
                    <span className="font-mono">{d.order_no}</span> • {d.game_title_snapshot} ({formatBaht(d.amount_satang)}) •{" "}
                    <span className="uppercase text-amber-300">{d.status}</span>
                    <p className="mt-1 text-[#A6B0C3]">{d.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PHASE 3 TAB */}
      {tab === "phase3" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreatePromo} className="pf-card space-y-4 rounded-2xl p-6 lg:col-span-5">
            <h2 className="text-base font-bold text-[#F5F6F8]">สร้างแคมเปญส่วนลดใหม่</h2>
            <div>
              <label className="mb-1 block text-xs text-[#A6B0C3]">รหัสแคมเปญ (เช่น SONGKRAN15)</label>
              <input
                required
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A6B0C3]">ชื่อโปรโมชัน</label>
              <input
                required
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
                placeholder="เทศกาลลดราคาเกมอินดี้ไทย"
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A6B0C3]">ใช้กับเกม</label>
              <select
                value={promoGameId}
                onChange={(e) => setPromoGameId(e.target.value)}
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              >
                <option value="ALL">ทั้งร้าน (ทุกเกม)</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    #{g.game_code} — {g.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A6B0C3]">ส่วนลด (%)</label>
              <input
                type="number"
                min={1}
                max={90}
                required
                value={promoDiscount}
                onChange={(e) => setPromoDiscount(e.target.value)}
                className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
              />
            </div>
            <button type="submit" className="pf-btn-primary w-full rounded-xl py-2.5 text-xs">
              เปิดใช้งานโปรโมชันทันที
            </button>
          </form>

          <section className="pf-card space-y-3 rounded-2xl p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-[#F5F6F8]">รายการโปรโมชันทั้งหมด ({promos.length})</h2>
            {promos.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#161920] p-4 text-xs">
                <div>
                  <span className="rounded bg-[#FF812E] px-2 py-0.5 font-extrabold text-[#111318]">
                    -{p.discount_pct}% • {p.code}
                  </span>
                  <p className="mt-1 font-bold text-[#F5F6F8]">{p.title}</p>
                  <p className="text-[11px] text-[#A6B0C3]">
                    ขอบเขต: {p.game_title || "ทุกเกมทั้งร้าน"} • สถานะ: {p.is_active ? "เปิดใช้งาน" : "ปิดชั่วคราว"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => togglePromo(p.id, !p.is_active)}
                  className="rounded-lg border border-[#384052] px-3 py-1.5 font-bold text-[#F5F6F8] hover:border-[#FF812E]"
                >
                  {p.is_active ? "ปิดโปรโมชัน" : "เปิดโปรโมชัน"}
                </button>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* PHASE 4 TAB */}
      {tab === "phase4" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="pf-card space-y-4 rounded-2xl p-6 lg:col-span-6">
            <h2 className="text-base font-bold text-[#F5F6F8]">
              ตัวประเมินความคุ้มค่า Windows Auto-Update Launcher (Phase 4)
            </h2>
            <p className="text-xs text-[#A6B0C3]">
              เปรียบเทียบจำนวนผู้ใช้ Windows ซ้ำกับต้นทุนดูแลและใบรับรอง Code Signing ก่อนตัดสินใจลงทุนพัฒนา Desktop Launcher
            </p>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block text-[#A6B0C3]">ผู้ใช้ Windows ซ้ำต่อเดือน (คน)</label>
                <input
                  type="number"
                  min={0}
                  value={repeatWinUsers}
                  onChange={(e) => setRepeatWinUsers(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                />
              </div>
              <div>
                <label className="block text-[#A6B0C3]">ความถี่อัปเดตเฉลี่ย (ครั้ง/เดือน)</label>
                <input
                  type="number"
                  min={1}
                  value={avgUpdatesPerMonth}
                  onChange={(e) => setAvgUpdatesPerMonth(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                />
              </div>
              <div>
                <label className="block text-[#A6B0C3]">ต้นทุนดูแล + CDN Launcher/เดือน (บาท)</label>
                <input
                  type="number"
                  min={0}
                  value={launcherMaintCostBaht}
                  onChange={(e) => setLauncherMaintCostBaht(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                />
              </div>
              <div>
                <label className="block text-[#A6B0C3]">ค่า Windows EV Code Signing/ปี (บาท)</label>
                <input
                  type="number"
                  min={0}
                  value={codeSignAnnualBaht}
                  onChange={(e) => setCodeSignAnnualBaht(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
                />
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 text-xs ${
                launcherEval.recommend
                  ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                  : "border-amber-500/40 bg-amber-950/30 text-amber-200"
              }`}
            >
              <p className="text-sm font-extrabold">
                {launcherEval.recommend
                  ? "✓ คุ้มค่าที่จะเริ่มพัฒนา Desktop Launcher"
                  : "⏳ แนะนำให้ใช้เว็บดาวน์โหลด .zip ต่อไปก่อน (ยังไม่ถึงจุดคุ้มค่า Launcher)"}
              </p>
              <p className="mt-1">
                ต้นทุนเฉลี่ยรวม: <b>฿{launcherEval.monthlyTotalCost.toLocaleString("en-US")}/เดือน</b> • ต้นทุนต่อผู้ใช้ Windows ซ้ำ:{" "}
                <b>฿{Number.isFinite(launcherEval.costPerActiveWinUser) ? launcherEval.costPerActiveWinUser.toFixed(2) : "-"} / คน</b> •
                อัปเดตอัตโนมัติ ~{launcherEval.totalAutoUpdates.toLocaleString("en-US")} ครั้ง/เดือน
              </p>
            </div>
          </section>

          <section className="pf-card space-y-3 rounded-2xl p-6 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#F5F6F8]">
                ตัวอย่าง Launcher Update Manifest API (พร้อมใช้จริง)
              </h2>
              <select
                value={manifestGameId}
                onChange={(e) => setManifestGameId(e.target.value)}
                className="rounded-lg border border-[#2E3442] bg-[#111318] px-2.5 py-1.5 text-xs text-[#F5F6F8]"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    #{g.game_code} — {g.title}
                  </option>
                ))}
              </select>
            </div>
            <p className="font-mono text-[11px] text-[#FF812E]">
              GET /api/launcher/manifest/{manifestGameId}
            </p>
            <pre className="max-h-[360px] overflow-auto rounded-xl bg-[#111318] p-3 font-mono text-[11px] text-emerald-300">
              {manifestJson || "กำลังโหลด Manifest..."}
            </pre>
          </section>
        </div>
      )}
    </div>
  );
}
