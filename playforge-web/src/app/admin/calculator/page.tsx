"use client";

import { useMemo, useState } from "react";
import { AdminNav } from "@/components/AdminNav";
import {
  calculateOwnerEconomics,
  formatBaht,
  type PaymentChannelConfig,
} from "@/lib/money";

const PRESETS = [
  { label: "เกม ฿49 × 100 ชุด (ต้นแบบ)", price: 49, units: 100, refunds: 2, fixed: 2000 },
  { label: "เกม ฿149 × 100 ชุด", price: 149, units: 100, refunds: 2, fixed: 2000 },
  { label: "เกม ฿149 × 500 ชุด", price: 149, units: 500, refunds: 10, fixed: 5000 },
  { label: "เกม ฿149 × 1,000 ชุด", price: 149, units: 1000, refunds: 20, fixed: 8000 },
  { label: "เกม ฿149 × 5,000 ชุด", price: 149, units: 5000, refunds: 100, fixed: 15000 },
  { label: "เกม ฿499 × 500 ชุด", price: 499, units: 500, refunds: 10, fixed: 8000 },
  { label: "Stress Test: เกม ฿29 + ค่าคงที่บัตร ฿10", price: 29, units: 300, refunds: 10, fixed: 4000 },
];

export default function OwnerCalculatorPage() {
  const [priceBaht, setPriceBaht] = useState(149);
  const [monthlyUnits, setMonthlyUnits] = useState(500);
  const [commissionPct, setCommissionPct] = useState(15);
  const [refundUnits, setRefundUnits] = useState(10);
  const [monthlyFixedCostBaht, setMonthlyFixedCostBaht] = useState(5000);
  const [variableCostPerUnitBaht, setVariableCostPerUnitBaht] = useState(1);

  const [channels, setChannels] = useState<PaymentChannelConfig[]>([
    {
      id: "promptpay",
      label: "PromptPay QR",
      sharePct: 70,
      percentFee: 1.65,
      fixedFeeBaht: 0,
      feeBearer: "platform",
    },
    {
      id: "card",
      label: "บัตรเครดิต/เดบิต",
      sharePct: 30,
      percentFee: 3.65,
      fixedFeeBaht: 10,
      feeBearer: "platform",
    },
  ]);

  const result = useMemo(
    () =>
      calculateOwnerEconomics({
        priceBaht,
        monthlyUnits,
        commissionPct,
        refundUnits,
        monthlyFixedCostBaht,
        variableCostPerUnitBaht,
        channels,
      }),
    [
      priceBaht,
      monthlyUnits,
      commissionPct,
      refundUnits,
      monthlyFixedCostBaht,
      variableCostPerUnitBaht,
      channels,
    ]
  );

  function updateChannel(index: number, patch: Partial<PaymentChannelConfig>) {
    setChannels((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">
            เครื่องคำนวณรายได้ ส่วนแบ่ง และจุดคุ้มทุน (Section 07)
          </h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            ตัวเลข 15% เป็นสมมติฐานจำลองจากแผนเดิม ปรับได้ทั้งหมดเพื่อประเมินความคุ้มค่าก่อนยืนยันอัตราคอมมิชชันและผู้ให้บริการรับชำระจริง
          </p>
        </div>
        <AdminNav />
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setPriceBaht(p.price);
              setMonthlyUnits(p.units);
              setRefundUnits(p.refunds);
              setMonthlyFixedCostBaht(p.fixed);
            }}
            className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-1.5 text-xs font-semibold text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#FF812E]"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls */}
        <section className="pf-card space-y-4 rounded-2xl p-5 text-xs lg:col-span-5">
          <h2 className="text-base font-extrabold text-[#F5F6F8]">สมมติฐานรายเดือน</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ราคาเฉลี่ยต่อเกม (บาท)</label>
              <input
                type="number"
                min={0}
                value={priceBaht}
                onChange={(e) => setPriceBaht(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">จำนวนขายต่อเดือน (ชุด)</label>
              <input
                type="number"
                min={0}
                value={monthlyUnits}
                onChange={(e) => setMonthlyUnits(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">อัตราคอมมิชชัน (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={commissionPct}
                onChange={(e) => setCommissionPct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">จำนวนคืนเงินต่อเดือน (ชุด)</label>
              <input
                type="number"
                min={0}
                max={monthlyUnits}
                value={refundUnits}
                onChange={(e) => setRefundUnits(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ต้นทุนคงที่รายเดือน (บาท)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={monthlyFixedCostBaht}
                onChange={(e) => setMonthlyFixedCostBaht(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#A6B0C3]">ต้นทุนผันแปรอื่น/ชุด (บาท)</label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={variableCostPerUnitBaht}
                onChange={(e) => setVariableCostPerUnitBaht(Number(e.target.value))}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-2 text-sm text-[#F5F6F8]"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-[#2E3442] pt-4">
            <h3 className="font-bold text-[#FF812E]">สัดส่วนช่องทางรับชำระและผู้รับภาระค่าธรรมเนียม</h3>
            {channels.map((ch, idx) => (
              <div key={ch.id} className="space-y-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3">
                <div className="flex items-center justify-between font-bold text-[#F5F6F8]">
                  <span>{ch.label}</span>
                  <select
                    value={ch.feeBearer}
                    onChange={(e) =>
                      updateChannel(idx, { feeBearer: e.target.value as "platform" | "seller" })
                    }
                    className="rounded border border-[#2E3442] bg-[#111318] px-2 py-1 text-[11px] text-[#FFB27A]"
                  >
                    <option value="platform">แพลตฟอร์มรับภาระค่าธรรมเนียม</option>
                    <option value="seller">ผู้ขายรับภาระค่าธรรมเนียม</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#A6B0C3]">สัดส่วน (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ch.sharePct}
                      onChange={(e) => updateChannel(idx, { sharePct: Number(e.target.value) })}
                      className="w-full rounded border border-[#2E3442] bg-[#111318] px-2 py-1 text-[#F5F6F8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#A6B0C3]">ค่าธรรมเนียม %</label>
                    <input
                      type="number"
                      min={0}
                      step={0.05}
                      value={ch.percentFee}
                      onChange={(e) => updateChannel(idx, { percentFee: Number(e.target.value) })}
                      className="w-full rounded border border-[#2E3442] bg-[#111318] px-2 py-1 text-[#F5F6F8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#A6B0C3]">ค่าคงที่/รายการ (฿)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={ch.fixedFeeBaht}
                      onChange={(e) => updateChannel(idx, { fixedFeeBaht: Number(e.target.value) })}
                      className="w-full rounded border border-[#2E3442] bg-[#111318] px-2 py-1 text-[#F5F6F8]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Outputs */}
        <section className="space-y-4 lg:col-span-7">
          {result.warnings.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-amber-500/50 bg-amber-950/40 p-4 text-xs text-amber-200">
              {result.warnings.map((w, i) => (
                <p key={i}>⚠️ {w}</p>
              ))}
            </div>
          )}

          {/* Breakeven Highlight */}
          <div className="pf-card rounded-2xl border-[#FF812E]/50 p-5">
            <div className="text-xs font-bold uppercase text-[#FF812E]">จุดคุ้มทุนรายเดือน (Breakeven)</div>
            <div className="mt-1 text-3xl font-extrabold text-[#F5F6F8]">
              {result.breakevenUnitsPerMonth !== null
                ? `${result.breakevenUnitsPerMonth.toLocaleString("en-US")} ชุด / เดือน`
                : "ไม่มีจุดคุ้มทุน"}
            </div>
            <p className="mt-1 text-xs text-[#D4DBE8]">{result.breakevenMessage}</p>
          </div>

          {/* Per-Unit Formula Breakdown */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="pf-card rounded-xl p-4 text-xs space-y-1.5">
              <div className="font-bold text-[#F5F6F8]">สมการส่วนเหลือต่อชุด (Unit Economics)</div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">ค่าตัวกลางเฉลี่ยหลังคืนเงิน</span>
                <span className="font-mono text-[#F5F6F8]">{formatBaht(result.avgCommissionAfterRefundPerUnitSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">หัก ค่ารับชำระที่แพลตฟอร์มรับผิดชอบ</span>
                <span className="font-mono text-rose-400">-{formatBaht(result.platformPaymentFeePerUnitSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">หัก ต้นทุนผันแปรอื่นต่อชุด</span>
                <span className="font-mono text-rose-400">-{formatBaht(result.variableCostPerUnitSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between border-t border-[#2E3442] pt-1.5 font-extrabold">
                <span>ส่วนเหลือต่อชุด</span>
                <span className={result.contributionMarginPerUnitSatang > 0 ? "text-emerald-400" : "text-rose-400"}>
                  {formatBaht(result.contributionMarginPerUnitSatang, { alwaysDecimals: true })}
                </span>
              </div>
            </div>

            <div className="pf-card rounded-xl p-4 text-xs space-y-1.5">
              <div className="font-bold text-[#F5F6F8]">แยกยอดขาย GMV กับรายได้แพลตฟอร์ม</div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">ยอดขายรวม (GMV ก่อนคืน)</span>
                <span className="font-mono text-[#F5F6F8]">{formatBaht(result.gmvGrossSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">ยอดขายสุทธิหลังคืน ({result.netUnits} ชุด)</span>
                <span className="font-mono text-[#D4DBE8]">{formatBaht(result.gmvNetSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">รายได้แพลตฟอร์ม (ค่าคอมฯ สุทธิ)</span>
                <span className="font-mono font-bold text-[#FF812E]">{formatBaht(result.netPlatformCommissionSatang, { alwaysDecimals: true })}</span>
              </div>
              <div className="flex justify-between border-t border-[#2E3442] pt-1.5 font-extrabold">
                <span>กำไร/ขาดทุนสุทธิแพลตฟอร์มหลังหักต้นทุนทั้งหมด</span>
                <span className={result.monthlyPlatformNetAfterAllCostsSatang >= 0 ? "text-emerald-400" : "text-rose-400"}>
                  {formatBaht(result.monthlyPlatformNetAfterAllCostsSatang, { alwaysDecimals: true })}
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Cost & Seller Split Summary */}
          <div className="pf-card rounded-xl p-4 text-xs space-y-1.5">
            <div className="font-bold text-[#F5F6F8]">สรุปกระแสเงินรายเดือนเพิ่มเติม</div>
            <div className="flex justify-between">
              <span className="text-[#A6B0C3]">ส่วนแบ่งผู้ขายรวม (ก่อนหักค่ารับชำระฝั่งผู้ขาย)</span>
              <span className="font-mono text-emerald-300">{formatBaht(result.totalSellerGrossBeforeChannelFeeSatang, { alwaysDecimals: true })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A6B0C3]">ค่ารับชำระรวมที่แพลตฟอร์มจ่าย</span>
              <span className="font-mono text-rose-300">{formatBaht(result.totalPlatformPaymentFeeSatang, { alwaysDecimals: true })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A6B0C3]">ต้นทุนคงที่ + ต้นทุนผันแปรรายเดือน</span>
              <span className="font-mono text-rose-300">
                {formatBaht(result.monthlyFixedCostSatang + result.totalVariableCostSatang, { alwaysDecimals: true })}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
