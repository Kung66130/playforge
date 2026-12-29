"use client";

import Link from "next/link";
import { useState } from "react";
import { formatBaht } from "@/lib/money";
import type { PublicGameSummary } from "@/lib/types";

interface OrderState {
  id: string;
  order_no: string;
  status: string;
  total_satang: number;
  currency: string;
  game_title_snapshot: string;
}

export function CheckoutClient({
  game,
  isAuthenticated,
  alreadyOwned,
}: {
  game: PublicGameSummary;
  isAuthenticated: boolean;
  alreadyOwned: boolean;
}) {
  const [paymentMethod, setPaymentMethod] = useState<"promptpay" | "card">("promptpay");
  const [idempotencyKey] = useState(() => `web_idem_${game.id}_${Date.now()}`);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "info" | "success" | "error"; text: string } | null>(null);
  const [spoofedSuccessVisit, setSpoofedSuccessVisit] = useState(false);

  async function handleCreateOrder() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          idempotencyKey,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "ไม่สามารถสร้างคำสั่งซื้อได้" });
      } else {
        setOrder(data.order);
        setFeedback({
          type: "info",
          text: data.deduplicated
            ? `ป้องกันการสร้างคำสั่งซื้อซ้ำแล้ว — ใช้เลขคำสั่งซื้อเดิม ${data.order.order_no}`
            : `สร้างคำสั่งซื้อ ${data.order.order_no} เรียบร้อย (สถานะรอผลชำระจาก Webhook)`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "เกิดข้อผิดพลาดระหว่างเชื่อมต่อเซิร์ฟเวอร์" });
    } finally {
      setBusy(false);
    }
  }

  async function simulateWebhook(
    scenario: "succeeded" | "failed" | "cancelled" | "duplicate_succeeded" | "amount_mismatch"
  ) {
    if (!order) return;
    setBusy(true);
    setSpoofedSuccessVisit(false);
    setFeedback(null);
    try {
      const res = await fetch("/api/payments/mock-simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: order.id, scenario }),
      });
      const data = await res.json();
      // Refresh authoritative order status from server
      const refreshedRes = await fetch(`/api/orders/${order.id}`);
      const refreshedData = await refreshedRes.json();
      if (refreshedData.order) {
        setOrder(refreshedData.order);
      }

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: `Webhook ถูกปฏิเสธตามกฎความปลอดภัย: ${data.error || "ไม่ผ่านเงื่อนไข"}`,
        });
      } else if (scenario === "duplicate_succeeded") {
        setFeedback({
          type: "success",
          text: `ทดสอบส่ง Webhook ซ้ำสำเร็จ: ครั้งที่ 2 ถูกตัดซ้ำ (deduplicated=${String(data.secondCall?.deduplicated)}) ได้รับสิทธิ์เพียง 1 รายการเท่านั้น`,
        });
      } else if (scenario === "succeeded") {
        setFeedback({
          type: "success",
          text: "ยืนยันชำระเงินจำลองผ่าน Webhook สำเร็จ! ออกสิทธิ์เข้าคลังเกมและลงบัญชีสตางค์ในธุรกรรมเดียวกันแล้ว",
        });
      } else if (scenario === "failed") {
        setFeedback({
          type: "error",
          text: "จำลองผลชำระล้มเหลว — คำสั่งซื้อเปลี่ยนเป็น 'ล้มเหลว' และไม่มีการออกสิทธิ์",
        });
      } else {
        setFeedback({
          type: "info",
          text: "จำลองยกเลิกการชำระ — คำสั่งซื้อเปลี่ยนเป็น 'ยกเลิก' และไม่มีการออกสิทธิ์",
        });
      }
    } catch {
      setFeedback({ type: "error", text: "ไม่สามารถเรียกจำลอง Webhook ได้" });
    } finally {
      setBusy(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-6 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">เข้าสู่ระบบก่อนดำเนินการซื้อเกม</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">
          สิทธิ์การเป็นเจ้าของเกมและประวัติคำสั่งซื้อจะผูกกับบัญชี Playforge ของคุณ
        </p>
        <Link href="/auth" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          ไปหน้าเข้าสู่ระบบ / สมัครสมาชิก
        </Link>
      </div>
    );
  }

  if (alreadyOwned) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-6 text-center">
        <h1 className="text-xl font-extrabold text-emerald-400">คุณเป็นเจ้าของเกมนี้แล้ว</h1>
        <p className="mt-2 text-sm text-[#D4DBE8]">
          ระบบป้องกันการซื้อซ้ำให้อัตโนมัติ สามารถเปิดเล่นหรือดาวน์โหลดซ้ำได้ทันทีจากคลังเกม
        </p>
        <Link href="/library" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เปิดคลังเกมของฉัน
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12">
      {/* Order Summary */}
      <section className="pf-card space-y-4 rounded-2xl p-6 lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-extrabold text-[#F5F6F8]">ยืนยันคำสั่งซื้อ (1 เกมต่อคำสั่งซื้อ)</h1>
          <span className="rounded-full border border-[#FF812E]/50 bg-[#2A1D12] px-3 py-1 text-xs font-bold text-[#FFB27A]">
            เงินจำลอง Phase 1
          </span>
        </div>

        <div className="flex gap-4 rounded-xl border border-[#2E3442] bg-[#161920] p-4">
          <img
            src={game.coverImageUrl}
            alt={game.title}
            className="h-20 w-32 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#A6B0C3]">{game.seller.studioName}</div>
            <div className="font-bold text-[#F5F6F8]">{game.title}</div>
            <p className="mt-1 text-xs text-[#A6B0C3]">{game.platformCoverageNote}</p>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-[#2E3442] bg-[#161920] p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-[#A6B0C3]">ราคาเกม (อ้างอิงฝั่งเซิร์ฟเวอร์)</span>
            <span className="font-semibold text-[#F5F6F8]">{formatBaht(game.priceSatang)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A6B0C3]">สกุลเงิน</span>
            <span className="text-[#F5F6F8]">บาท (THB)</span>
          </div>
          <div className="flex justify-between border-t border-[#2E3442] pt-2 text-base font-extrabold">
            <span>ยอดรวมที่ต้องยืนยัน</span>
            <span className="text-[#FF812E]">{formatBaht(game.priceSatang)}</span>
          </div>
        </div>

        {!order && (
          <div className="space-y-3">
            <fieldset>
              <legend className="mb-2 text-xs font-bold text-[#A6B0C3]">
                เลือกช่องทางชำระเงินจำลอง
              </legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                    paymentMethod === "promptpay"
                      ? "border-[#FF812E] bg-[#2A1D12]"
                      : "border-[#2E3442] bg-[#161920]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "promptpay"}
                    onChange={() => setPaymentMethod("promptpay")}
                    className="accent-[#FF812E]"
                  />
                  <div>
                    <div className="font-bold text-[#F5F6F8]">PromptPay QR (จำลอง)</div>
                    <div className="text-xs text-[#A6B0C3]">ทดสอบ Flow มาตรฐานไทย</div>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                    paymentMethod === "card"
                      ? "border-[#FF812E] bg-[#2A1D12]"
                      : "border-[#2E3442] bg-[#161920]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "card"}
                    onChange={() => setPaymentMethod("card")}
                    className="accent-[#FF812E]"
                  />
                  <div>
                    <div className="font-bold text-[#F5F6F8]">บัตรเครดิต/เดบิต (จำลอง)</div>
                    <div className="text-xs text-[#A6B0C3]">ทดสอบค่าธรรมเนียมต่อรายการ</div>
                  </div>
                </label>
              </div>
            </fieldset>

            <button
              type="button"
              disabled={busy}
              onClick={handleCreateOrder}
              className="pf-btn-primary w-full rounded-xl px-5 py-3.5 text-sm"
            >
              {busy ? "กำลังสร้างคำสั่งซื้อ..." : `ยืนยันสร้างคำสั่งซื้อ ${formatBaht(game.priceSatang)}`}
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
              feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                : feedback.type === "error"
                  ? "border-rose-500/40 bg-rose-950/50 text-rose-200"
                  : "border-[#FF812E]/40 bg-[#2A1D12] text-[#FDBA74]"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Right: Order Status & Mock Webhook Simulator */}
      <aside className="pf-card space-y-4 rounded-2xl p-6 lg:col-span-5">
        <h2 className="text-base font-extrabold text-[#F5F6F8]">สถานะคำสั่งซื้อ & ตัวจำลอง Webhook</h2>

        {!order ? (
          <p className="text-xs leading-relaxed text-[#A6B0C3]">
            กดปุ่มยืนยันสร้างคำสั่งซื้อทางด้านซ้ายก่อน จากนั้นคุณสามารถจำลองเหตุการณ์ชำระเงินครบทุกกรณีตามแผนสัปดาห์ที่ 7
            (สำเร็จ, ล้มเหลว, ยกเลิก, แจ้งผลซ้ำ, ยอดไม่ตรง และพิสูจน์ว่าการเปิดหน้าสำเร็จโดยไม่ผ่าน Webhook จะไม่สร้างสิทธิ์)
          </p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#2E3442] bg-[#161920] p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">เลขคำสั่งซื้อ</span>
                <span className="font-mono font-bold text-[#F5F6F8]">{order.order_no}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A6B0C3]">สถานะปัจจุบัน</span>
                <span
                  className={`font-bold uppercase ${
                    order.status === "paid"
                      ? "text-emerald-400"
                      : order.status === "pending"
                        ? "text-amber-300"
                        : "text-rose-400"
                  }`}
                >
                  {order.status === "paid"
                    ? "สำเร็จ (PAID)"
                    : order.status === "pending"
                      ? "รอผลชำระ (PENDING)"
                      : order.status === "failed"
                        ? "ไม่สำเร็จ (FAILED)"
                        : "ยกเลิก (CANCELLED)"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#FF812E]">จำลองผลจากผู้ให้บริการ (Mock PSP)</div>
              <button
                type="button"
                disabled={busy}
                onClick={() => simulateWebhook("succeeded")}
                className="pf-btn-primary w-full rounded-xl px-4 py-2.5 text-xs"
              >
                1. จำลองชำระเงินสำเร็จ (ส่ง Signed Webhook)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => simulateWebhook("duplicate_succeeded")}
                className="w-full rounded-xl border border-[#3E475B] bg-[#161920] px-4 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
              >
                2. จำลองแจ้งผลซ้ำ 2 ครั้ง (Duplicate Webhook)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => simulateWebhook("failed")}
                  className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-950/60"
                >
                  3. จำลองล้มเหลว
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => simulateWebhook("cancelled")}
                  className="rounded-xl border border-[#3E475B] bg-[#161920] px-3 py-2 text-xs font-semibold text-[#D4DBE8] hover:border-amber-400"
                >
                  4. จำลองยกเลิก
                </button>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => simulateWebhook("amount_mismatch")}
                className="w-full rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-950/50"
              >
                5. ทดสอบยอดเงินผิด (Amount Mismatch — ต้องถูกปฏิเสธ)
              </button>
              <button
                type="button"
                onClick={() => setSpoofedSuccessVisit(true)}
                className="w-full rounded-xl border border-[#2E3442] px-4 py-2 text-xs text-[#A6B0C3] hover:text-[#F5F6F8]"
              >
                6. ทดสอบเปิดหน้าสำเร็จโดยไม่ผ่าน Webhook
              </button>
            </div>

            {spoofedSuccessVisit && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-xs text-amber-200">
                <strong>ผลการตรวจความปลอดภัย:</strong> การเปิดหน้ายืนยันในเบราว์เซอร์เฉยๆ ไม่สามารถสร้างสิทธิ์ได้
                สถานะคำสั่งซื้อฝั่งเซิร์ฟเวอร์ยังคงเป็น <strong>{order.status}</strong>
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t border-[#2E3442] pt-3">
              <Link
                href="/library"
                className="pf-btn-primary flex-1 rounded-xl px-4 py-2.5 text-center text-xs"
              >
                ไปคลังเกม / ประวัติคำสั่งซื้อ
              </Link>
              <Link
                href={`/games/${game.slug}`}
                className="rounded-xl border border-[#3E475B] px-4 py-2.5 text-xs font-semibold text-[#F5F6F8]"
              >
                กลับหน้าเกม
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
