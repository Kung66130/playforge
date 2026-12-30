"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatBaht } from "@/lib/money";
import type { PublicGameSummary } from "@/lib/types";

interface CartOrder {
  id: string;
  order_no: string;
  status: string;
  total_satang: number;
}

export function CartClient() {
  const [items, setItems] = useState<PublicGameSummary[]>([]);
  const [totalSatang, setTotalSatang] = useState(0);
  const [savingsSatang, setSavingsSatang] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<"promptpay" | "card">("promptpay");
  const [order, setOrder] = useState<CartOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/cart").then(async (res) => {
      if (!active) return;
      if (res.ok) {
        const d = await res.json();
        setItems(d.items ?? []);
        setTotalSatang(d.totalSatang ?? 0);
        setSavingsSatang(d.savingsSatang ?? 0);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function removeItem(gameId: string) {
    await fetch(`/api/cart?gameId=${encodeURIComponent(gameId)}`, { method: "DELETE" });
    const res = await fetch("/api/cart");
    if (res.ok) {
      const d = await res.json();
      setItems(d.items ?? []);
      setTotalSatang(d.totalSatang ?? 0);
      setSavingsSatang(d.savingsSatang ?? 0);
    }
  }

  async function checkoutCart() {
    setBusy(true);
    setError(null);
    setMsg(null);
    const res = await fetch("/api/cart/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paymentMethod, idempotencyKey: `cart_ui_${Date.now()}` }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(d.error || "สร้างคำสั่งซื้อจากตะกร้าไม่สำเร็จ");
      return;
    }
    setOrder(d.order);
    setItems([]);
    setTotalSatang(0);
    setMsg(`สร้างคำสั่งซื้อรวม ${d.order.order_no} (${d.itemCount} เกม) สำเร็จ — กดจำลอง Webhook ด้านล่างเพื่อรับสิทธิ์ครบทุกเกม`);
  }

  async function simulateCartPaid() {
    if (!order) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/payments/mock-simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId: order.id, scenario: "succeeded" }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(d.error || "จำลองชำระเงินไม่สำเร็จ");
      return;
    }
    setOrder({ ...order, status: "paid" });
    setMsg("ชำระเงินจำลองสำเร็จ! ระบบออกสิทธิ์ทุกเกมในตะกร้าเข้าคลังเกมเรียบร้อยแล้ว");
  }

  if (loading) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดตะกร้าสินค้า...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">ตะกร้าสินค้า (ซื้อหลายเกมพร้อมกัน)</h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          รวมหลายเกมไว้ในคำสั่งซื้อเดียว คำนวณส่วนลดโปรโมชันฝั่งเซิร์ฟเวอร์อัตโนมัติ (โหมดจำลองไม่ตัดเงินจริง)
        </p>
      </div>

      {error && <div className="rounded-xl bg-rose-950/40 p-3.5 text-xs text-rose-200">{error}</div>}
      {msg && <div className="rounded-xl bg-emerald-950/40 p-3.5 text-xs text-emerald-200">{msg}</div>}

      {order ? (
        <section className="pf-card space-y-4 rounded-2xl border-[#FF812E]/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs text-[#FF812E]">{order.order_no}</p>
              <h2 className="text-lg font-bold text-[#F5F6F8]">
                ยอดรวม {formatBaht(order.total_satang, { alwaysDecimals: true })} • สถานะ:{" "}
                <span className="uppercase text-[#FF812E]">{order.status}</span>
              </h2>
            </div>
            {order.status === "paid" ? (
              <Link href="/library" className="pf-btn-primary rounded-xl px-5 py-2.5 text-xs">
                ไปที่คลังเกม →
              </Link>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={simulateCartPaid}
                className="pf-btn-primary rounded-xl px-5 py-2.5 text-xs"
              >
                จำลองชำระสำเร็จผ่าน Signed Webhook
              </button>
            )}
          </div>
        </section>
      ) : items.length === 0 ? (
        <div className="pf-card rounded-2xl p-10 text-center">
          <p className="text-base font-bold text-[#F5F6F8]">ยังไม่มีเกมในตะกร้า</p>
          <Link href="/games" className="pf-btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-sm">
            เลือกดูเกมในร้าน
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((g) => (
            <div key={g.id} className="pf-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
              <div>
                <Link href={`/games/${g.slug}`} className="font-bold text-[#F5F6F8] hover:text-[#FF812E]">
                  {g.title}
                </Link>
                <p className="text-xs text-[#A6B0C3]">{g.seller.studioName}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  {g.discountPct > 0 && (
                    <span className="mr-2 text-xs text-[#8C96AA] line-through">
                      {formatBaht(g.originalPriceSatang)}
                    </span>
                  )}
                  <span className="font-extrabold text-[#F5F6F8]">{formatBaht(g.priceSatang)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(g.id)}
                  className="rounded-lg border border-[#2E3442] px-3 py-1.5 text-xs text-[#A6B0C3] hover:border-rose-500/50 hover:text-rose-300"
                >
                  ลบออก
                </button>
              </div>
            </div>
          ))}

          <section className="pf-card space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#A6B0C3]">ยอดรวมทั้งหมด ({items.length} เกม)</span>
              <div className="text-right">
                {savingsSatang > 0 && (
                  <p className="text-xs text-emerald-300">ประหยัดจากโปรโมชัน {formatBaht(savingsSatang, { alwaysDecimals: true })}</p>
                )}
                <p className="text-2xl font-extrabold text-[#FF812E]">
                  {formatBaht(totalSatang, { alwaysDecimals: true })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2E3442] pt-4">
              <div className="flex gap-3 text-xs">
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="cartMethod"
                    checked={paymentMethod === "promptpay"}
                    onChange={() => setPaymentMethod("promptpay")}
                    className="accent-[#FF812E]"
                  />
                  PromptPay (จำลอง)
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="cartMethod"
                    checked={paymentMethod === "card"}
                    onChange={() => setPaymentMethod("card")}
                    className="accent-[#FF812E]"
                  />
                  บัตรเครดิต/เดบิต (จำลอง)
                </label>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={checkoutCart}
                className="pf-btn-primary rounded-xl px-6 py-3 text-sm"
              >
                {busy ? "กำลังสร้างคำสั่งซื้อ..." : `ยืนยันสั่งซื้อ ${items.length} เกม (โหมดจำลอง)`}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
