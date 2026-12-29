"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminNav } from "@/components/AdminNav";
import { formatBaht } from "@/lib/money";

interface FinancePayload {
  orders: {
    id: string;
    order_no: string;
    status: string;
    total_satang: number;
    platform_fee_satang: number;
    seller_net_satang: number;
    game_title_snapshot: string;
    buyer_email: string;
    studio_name: string;
    payment_method: string | null;
    payment_status: string | null;
    is_mock: number;
    created_at: string;
  }[];
  paymentEvents: {
    id: string;
    provider: string;
    provider_event_id: string;
    event_type: string;
    signature_valid: number;
    processed: number;
    created_at: string;
  }[];
  sellerBalances: {
    seller_id: string;
    studio_name: string;
    unsettled_satang: number;
    settled_satang: number;
  }[];
  payouts: {
    id: string;
    payout_no: string;
    studio_name: string;
    gross_satang: number;
    refund_satang: number;
    platform_fee_satang: number;
    net_payout_satang: number;
    status: string;
    provider_transfer_ref: string | null;
    created_at: string;
  }[];
}

export default function AdminFinancePage() {
  const [data, setData] = useState<FinancePayload | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async (q = "") => {
    const res = await fetch(`/api/admin/finance${q ? `?orderNo=${encodeURIComponent(q)}` : ""}`);
    if (res.status === 401 || res.status === 403) {
      setForbidden(true);
      return;
    }
    setData(await res.json());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/finance").then(async (res) => {
      if (!active) return;
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        return;
      }
      setData(await res.json());
    });
    return () => {
      active = false;
    };
  }, []);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    load(orderSearch.trim());
  }

  async function createPayout(sellerId: string) {
    setMsg(null);
    const res = await fetch("/api/admin/payouts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sellerId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(`สร้างรอบจ่ายไม่สำเร็จ: ${json.error}`);
    } else {
      setMsg(`สร้างรอบจ่ายจำลอง ${json.payout.payout_no} เรียบร้อย (ล็อกรายการบัญชีแล้ว ป้องกันการจ่ายซ้ำ)`);
      load(orderSearch.trim());
    }
  }

  async function confirmPayout(payoutId: string, status: "paid" | "failed") {
    setMsg(null);
    const res = await fetch("/api/admin/payouts", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ payoutId, status }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(`อัปเดตรอบจ่ายไม่สำเร็จ: ${json.error}`);
    } else {
      setMsg(`อัปเดตรอบจ่ายเป็น ${status} (อ้างอิง: ${json.payout.provider_transfer_ref}) เรียบร้อยแล้ว`);
      load(orderSearch.trim());
    }
  }

  if (forbidden) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-rose-400">จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ</h1>
        <Link href="/auth" className="pf-btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-sm">
          เข้าสู่ระบบ Admin
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดข้อมูลการเงิน...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">การเงิน กระทบยอด และรอบจ่ายผู้ขาย</h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            ค้นหาจากเลขคำสั่งซื้อ ตรวจ Webhook Events จากผู้ให้บริการ สร้างรอบจ่ายแบบกันจ่ายซ้ำ และส่งออกรายงาน CSV
          </p>
        </div>
        <AdminNav />
      </div>

      {msg && (
        <div role="status" className="rounded-xl border border-[#FF812E]/40 bg-[#2A1D12] p-3.5 text-xs text-[#FDBA74]">
          {msg}
        </div>
      )}

      {/* Search & Export Bar */}
      <form onSubmit={handleSearch} className="pf-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-1 flex-wrap gap-2">
          <input
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="ค้นหาด้วยเลขคำสั่งซื้อ เช่น PF-MOCK..."
            className="min-w-[220px] flex-1 rounded-xl border border-[#2E3442] bg-[#111318] px-3.5 py-2 text-sm text-[#F5F6F8]"
          />
          <button type="submit" className="pf-btn-primary rounded-xl px-4 py-2 text-xs">
            ค้นหาคำสั่งซื้อ
          </button>
        </div>
        <a
          href={`/api/admin/finance?format=csv${orderSearch.trim() ? `&orderNo=${encodeURIComponent(orderSearch.trim())}` : ""}`}
          className="rounded-xl border border-[#FF812E] px-4 py-2 text-xs font-bold text-[#FF812E] hover:bg-[#FF812E] hover:text-[#111318]"
        >
          ส่งออกรายงาน CSV
        </a>
      </form>

      {/* Seller Unsettled Balances & Payout Batch Trigger */}
      <section className="pf-card space-y-3 rounded-2xl p-5">
        <h2 className="text-base font-extrabold text-[#F5F6F8]">ยอดรอจ่ายรายร้าน (Payout Batch)</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {data.sellerBalances.map((sb) => (
            <div key={sb.seller_id} className="rounded-xl border border-[#2E3442] bg-[#161920] p-4 text-xs space-y-2">
              <div className="font-bold text-[#F5F6F8]">{sb.studio_name}</div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">ยอดพร้อมจัดรอบจ่าย</span>
                <span className="font-mono font-bold text-[#FF812E]">
                  {formatBaht(sb.unsettled_satang, { alwaysDecimals: true })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">จัดรอบจ่ายไปแล้ว</span>
                <span className="font-mono text-emerald-300">
                  {formatBaht(sb.settled_satang, { alwaysDecimals: true })}
                </span>
              </div>
              <button
                type="button"
                disabled={sb.unsettled_satang <= 0}
                onClick={() => createPayout(sb.seller_id)}
                className="pf-btn-primary w-full rounded-lg px-3 py-2 text-xs disabled:opacity-40"
              >
                สร้างรอบจ่าย (จำลอง)
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Payout Batches History */}
      {data.payouts.length > 0 && (
        <section className="pf-card overflow-x-auto rounded-2xl p-5">
          <h2 className="mb-3 text-base font-extrabold text-[#F5F6F8]">ประวัติรอบจ่ายผู้ขาย</h2>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
              <tr>
                <th className="py-2 pr-3">เลขรอบจ่าย</th>
                <th className="py-2 pr-3">ร้านผู้พัฒนา</th>
                <th className="py-2 pr-3">ยอดสุทธิ</th>
                <th className="py-2 pr-3">สถานะ / เลขอ้างอิง</th>
                <th className="py-2 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252A36]">
              {data.payouts.map((po) => (
                <tr key={po.id}>
                  <td className="py-2 pr-3 font-mono text-[#FF812E]">{po.payout_no}</td>
                  <td className="py-2 pr-3 text-[#F5F6F8]">{po.studio_name}</td>
                  <td className="py-2 pr-3 font-mono font-bold text-emerald-300">
                    {formatBaht(po.net_payout_satang, { alwaysDecimals: true })}
                  </td>
                  <td className="py-2 pr-3">
                    <span className="uppercase font-bold text-[#F5F6F8]">{po.status}</span>
                    {po.provider_transfer_ref && (
                      <span className="ml-2 font-mono text-[#A6B0C3]">({po.provider_transfer_ref})</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {po.status !== "paid" && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => confirmPayout(po.id, "paid")}
                          className="pf-btn-primary rounded px-2.5 py-1 text-[11px]"
                        >
                          ยืนยันโอนจำลอง
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmPayout(po.id, "failed")}
                          className="rounded border border-rose-500/40 px-2.5 py-1 text-[11px] text-rose-300"
                        >
                          โอนล้มเหลว
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Orders Reconciliation Table */}
      <section className="pf-card overflow-x-auto rounded-2xl p-5">
        <h2 className="mb-3 text-base font-extrabold text-[#F5F6F8]">รายการคำสั่งซื้อและส่วนแบ่ง (หน่วยสตางค์)</h2>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
            <tr>
              <th className="py-2 pr-3">เลขคำสั่งซื้อ</th>
              <th className="py-2 pr-3">เกม / ผู้ขาย</th>
              <th className="py-2 pr-3">ผู้ซื้อ</th>
              <th className="py-2 pr-3">สถานะ</th>
              <th className="py-2 pr-3 text-right">ยอดขาย</th>
              <th className="py-2 pr-3 text-right">ส่วนแบ่งร้าน</th>
              <th className="py-2 text-right">ส่วนแบ่ง Playforge</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252A36]">
            {data.orders.map((o) => (
              <tr key={o.id}>
                <td className="py-2 pr-3 font-mono text-[#FF812E]">{o.order_no}</td>
                <td className="py-2 pr-3">
                  <div className="font-semibold text-[#F5F6F8]">{o.game_title_snapshot}</div>
                  <div className="text-[#A6B0C3]">{o.studio_name}</div>
                </td>
                <td className="py-2 pr-3 text-[#A6B0C3]">{o.buyer_email}</td>
                <td className="py-2 pr-3 font-bold uppercase text-[#D4DBE8]">{o.status}</td>
                <td className="py-2 pr-3 text-right font-mono">{formatBaht(o.total_satang, { alwaysDecimals: true })}</td>
                <td className="py-2 pr-3 text-right font-mono text-emerald-300">{formatBaht(o.seller_net_satang, { alwaysDecimals: true })}</td>
                <td className="py-2 text-right font-mono text-[#FF812E]">{formatBaht(o.platform_fee_satang, { alwaysDecimals: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Provider Webhook Events */}
      <section className="pf-card overflow-x-auto rounded-2xl p-5">
        <h2 className="mb-3 text-base font-extrabold text-[#F5F6F8]">บันทึก Webhook จากผู้ให้บริการ (กันแจ้งซ้ำ)</h2>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
            <tr>
              <th className="py-2 pr-3">เวลา</th>
              <th className="py-2 pr-3">Event ID</th>
              <th className="py-2 pr-3">ประเภท</th>
              <th className="py-2 pr-3">ลายเซ็น</th>
              <th className="py-2">ประมวลผลแล้ว</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252A36]">
            {data.paymentEvents.map((ev) => (
              <tr key={ev.id}>
                <td className="py-2 pr-3 text-[#A6B0C3]">{new Date(ev.created_at).toLocaleString("th-TH")}</td>
                <td className="py-2 pr-3 font-mono text-[#F5F6F8]">{ev.provider_event_id}</td>
                <td className="py-2 pr-3 text-[#D4DBE8]">{ev.event_type}</td>
                <td className="py-2 pr-3">{ev.signature_valid ? "✓ ถูกต้อง" : "✕ ไม่ผ่าน"}</td>
                <td className="py-2">{ev.processed ? "✓ สำเร็จ" : "✕ ปฏิเสธ"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
