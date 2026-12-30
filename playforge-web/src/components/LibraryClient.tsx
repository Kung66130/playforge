"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { WebIcon, WindowsIcon } from "./BrandLogo";
import { formatBaht } from "@/lib/money";

interface BuildSummary {
  id: string;
  version: string;
  platform: "windows" | "web";
  buildType?: "demo" | "full";
  build_type?: "demo" | "full";
  fileName?: string;
  file_name?: string;
  fileSizeBytes?: number;
  file_size_bytes?: number;
  sha256Hash?: string;
  sha256_hash?: string;
  changelog: string;
  isActive?: boolean;
  is_active?: number;
  createdAt?: string;
}

interface LibraryItem {
  entitlement_id: string;
  order_id: string;
  order_no: string;
  granted_at: string;
  game_id: string;
  slug: string;
  title: string;
  cover_image_url: string;
  studio_name: string;
  platform_coverage_note: string;
  activeWindowsBuild: BuildSummary | null;
  activeWebFullBuild: BuildSummary | null;
  updateHistory: BuildSummary[];
}

interface OrderHistoryRow {
  id: string;
  order_no: string;
  status: string;
  total_satang: number;
  created_at: string;
  game_title_snapshot: string;
  game_slug: string | null;
  refund_id: string | null;
  refund_status: string | null;
  refund_reason: string | null;
  refund_review_note: string | null;
}

export function LibraryClient({freeOnly}: {freeOnly: boolean}) {
  const [tab, setTab] = useState<"games" | "orders">("games");
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [orders, setOrders] = useState<OrderHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [expandedGameId, setExpandedGameId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/library");
    if (res.status === 401) {
      setUnauth(true);
      setLoading(false);
      return;
    }
    const data = await res.json();
    setItems(data.items ?? []);
    setOrders(data.orders ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/library").then(async (res) => {
      if (!active) return;
      if (res.status === 401) {
        setUnauth(true);
        setLoading(false);
        return;
      }
      const data = await res.json();
      setItems(data.items ?? []);
      setOrders(data.orders ?? []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function requestWindowsDownload(buildId: string, ttlSeconds = 120) {
    setStatusMsg(null);
    const res = await fetch(`/api/builds/${buildId}/access`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ttlSeconds }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(`ไม่สามารถออกลิงก์ดาวน์โหลดได้: ${data.error}`);
      return;
    }
    setStatusMsg(
      `ออกลิงก์ดาวน์โหลดอายุสั้น (${ttlSeconds}s) สำเร็จ • ไฟล์ ${data.fileName} • SHA-256: ${String(data.sha256Hash).slice(0, 16)}...`
    );
    window.location.assign(data.accessUrl);
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundOrderId) return;
    setStatusMsg(null);
    const res = await fetch(`/api/orders/${refundOrderId}/refunds`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: refundReason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(`ยื่นขอคืนเงินไม่สำเร็จ: ${data.error}`);
    } else {
      setStatusMsg("ยื่นคำขอคืนเงินเข้าคิวผู้ดูแลเรียบร้อยแล้ว (สถานะรอตรวจ)");
      setRefundOrderId(null);
      setRefundReason("");
      loadLibrary();
    }
  }

  if (loading) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดคลังเกม...</div>;
  }

  if (unauth) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-[#F5F6F8]">เข้าสู่ระบบเพื่อเปิดคลังเกมของคุณ</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">
          คุณสามารถทดลองล็อกอินด้วยบัญชีผู้เล่นจำลอง <code className="text-[#FF812E]">player1@playforge.local</code> ที่มีเกม #00001 ในคลังแล้วได้ทันที
        </p>
        <Link href="/auth" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          เข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">คลังเกมและคำสั่งซื้อของฉัน</h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            แสดงเฉพาะเกมที่มีสิทธิ์ใช้งาน ดาวน์โหลด Windows ซ้ำด้วยลิงก์อายุสั้น เปิดเกมเว็บ ดูประวัติอัปเดต
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("games")}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              tab === "games"
                ? "bg-[#FF812E] text-[#111318]"
                : "border border-[#2E3442] bg-[#20242C] text-[#D4DBE8]"
            }`}
          >
            เกมที่มีสิทธิ์ ({items.length})
          </button>
          {!freeOnly && <button
            type="button"
            onClick={() => setTab("orders")}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              tab === "orders"
                ? "bg-[#FF812E] text-[#111318]"
                : "border border-[#2E3442] bg-[#20242C] text-[#D4DBE8]"
            }`}
          >
            ประวัติคำสั่งซื้อ & คืนเงิน ({orders.length})
          </button>}
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl border border-[#FF812E]/40 bg-[#2A1D12] p-3.5 text-xs text-[#FDBA74]">
          {statusMsg}
        </div>
      )}

      {tab === "games" ? (
        items.length === 0 ? (
          <div className="pf-card rounded-2xl p-10 text-center">
            <p className="text-base font-bold text-[#F5F6F8]">ยังไม่มีเกมที่มีสิทธิ์ในคลัง</p>
            <p className="mt-1 text-xs text-[#A6B0C3]">
              ลองเลือกเกมจากหน้าร้าน ทดลองเล่นเดโม หรือซื้อแบบจำลองเพื่อปลดล็อกสิทธิ์
            </p>
            <Link href="/games" className="pf-btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-xs">
              ไปที่หน้าร้านเกม
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article key={item.entitlement_id} className="pf-card overflow-hidden rounded-2xl p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center">
                  <img
                    src={item.cover_image_url}
                    alt={item.title}
                    className="aspect-video w-full rounded-xl object-cover md:w-52"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A6B0C3]">
                      <span>{item.studio_name}</span>
                      <span>•</span>
                      <span className="font-mono">Order: {item.order_no}</span>
                    </div>
                    <h2 className="text-lg font-extrabold text-[#F5F6F8]">
                      <Link href={`/games/${item.slug}`} className="hover:text-[#FF812E]">
                        {item.title}
                      </Link>
                    </h2>
                    <p className="text-xs text-[#A6B0C3]">{item.platform_coverage_note}</p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.activeWebFullBuild && (
                        <Link
                          href={`/play/${item.activeWebFullBuild.id}`}
                          className="pf-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs"
                        >
                          <WebIcon className="h-3.5 w-3.5" />
                          เปิดเล่นเกมเว็บเต็ม (v{item.activeWebFullBuild.version})
                        </Link>
                      )}
                      {item.activeWindowsBuild && (
                        <button
                          type="button"
                          onClick={() => requestWindowsDownload(item.activeWindowsBuild!.id, 120)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF812E] bg-[#161920] px-4 py-2 text-xs font-bold text-[#FF812E] hover:bg-[#FF812E] hover:text-[#111318]"
                        >
                          <WindowsIcon className="h-3.5 w-3.5" />
                          ดาวน์โหลด Windows (v{item.activeWindowsBuild.version})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGameId((prev) => (prev === item.game_id ? null : item.game_id))
                        }
                        className="rounded-xl border border-[#353D4F] bg-[#161920] px-3 py-2 text-xs text-[#D4DBE8] hover:border-[#FF812E]"
                      >
                        {expandedGameId === item.game_id ? "ซ่อนประวัติอัปเดต" : `ประวัติอัปเดต (${item.updateHistory.length})`}
                      </button>
                    </div>
                  </div>
                </div>

                {expandedGameId === item.game_id && (
                  <div className="mt-4 space-y-2 border-t border-[#2E3442] pt-4 text-xs">
                    <div className="font-bold text-[#F5F6F8]">ประวัติเวอร์ชันที่ผ่านการอนุมัติ</div>
                    {item.updateHistory.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3"
                      >
                        <div>
                          <span className="font-bold text-[#F5F6F8]">
                            {b.platform === "windows" ? "Windows" : "Web"} v{b.version}
                          </span>{" "}
                          {b.isActive && (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                              Active
                            </span>
                          )}
                          <p className="mt-0.5 text-[#A6B0C3]">{b.changelog}</p>
                        </div>
                        <div className="font-mono text-[11px] text-[#7D879B]">
                          SHA256: {(b.sha256Hash || "").slice(0, 12)}…
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div key={ord.id} className="pf-card rounded-2xl p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono font-bold text-[#FF812E]">{ord.order_no}</div>
                  <div className="mt-0.5 text-sm font-bold text-[#F5F6F8]">{ord.game_title_snapshot}</div>
                  <div className="mt-0.5 text-[#A6B0C3]">
                    วันที่สั่งซื้อ: {new Date(ord.created_at).toLocaleString("th-TH")}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-base font-extrabold text-[#F5F6F8]">
                    {ord.total_satang === 0 ? "ฟรี" : formatBaht(ord.total_satang)}
                  </div>
                  <div className="mt-1">
                    <span className="rounded-md bg-[#161920] px-2 py-0.5 font-bold uppercase text-[#D4DBE8]">
                      {ord.status}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#2E3442] pt-3">
                {ord.refund_id ? (
                  <div className="text-[#FDBA74]">
                    คำขอคืนเงิน: <strong className="uppercase">{ord.refund_status}</strong> — เหตุผล: {ord.refund_reason}
                    {ord.refund_review_note && ` (หมายเหตุผู้ดูแล: ${ord.refund_review_note})`}
                  </div>
                ) : ord.total_satang === 0 && ord.status === "paid" ? (
                  <span className="text-[#A6B0C3]">รับเกมฟรี</span>
                ) : ord.status === "paid" ? (
                  <button
                    type="button"
                    onClick={() => setRefundOrderId(ord.id)}
                    className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-950/60"
                  >
                    ยื่นคำขอคืนเงิน
                  </button>
                ) : (
                  <span className="text-[#7D879B]">รายการนี้ไม่ได้อยู่ในสถานะชำระสำเร็จ</span>
                )}
              </div>

              {refundOrderId === ord.id && (
                <form onSubmit={submitRefund} className="mt-3 space-y-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3">
                  <label className="block font-semibold text-[#F5F6F8]">
                    ระบุเหตุผลการขอคืนเงิน (เมื่ออนุมัติ ระบบจะระงับสิทธิ์เกมนี้ทันที)
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={2}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="เช่น เปิดเล่นไม่ได้บนเครื่องของฉัน หรือซื้อผิดเกม"
                    className="w-full rounded-lg border border-[#2E3442] bg-[#111318] p-2 text-[#F5F6F8]"
                  />
                  <div className="flex gap-2">
                    <button type="submit" className="pf-btn-primary rounded-lg px-4 py-1.5">
                      ส่งคำขอคืนเงิน
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefundOrderId(null)}
                      className="rounded-lg border border-[#353D4F] px-3 py-1.5 text-[#A6B0C3]"
                    >
                      ยกเลิก
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
