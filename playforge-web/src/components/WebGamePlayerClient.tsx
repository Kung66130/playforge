"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

interface Props {
  buildId: string;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  version: string;
  buildType: "demo" | "full";
  priceBahtLabel: string;
}

export function WebGamePlayerClient({
  buildId,
  gameId,
  gameSlug,
  gameTitle,
  version,
  buildType,
  priceBahtLabel,
}: Props) {
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [simulatedFail, setSimulatedFail] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const fetchAccess = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSimulatedFail(false);
    try {
      const res = await fetch(`/api/builds/${buildId}/access`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ttlSeconds: 300 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStreamUrl(null);
        setError(data.error || "ไม่สามารถเปิดเกมเว็บนี้ได้");
      } else {
        setStreamUrl(data.accessUrl);
        setExpiresAt(data.expiresAt);
        setReloadNonce((n) => n + 1);
      }
    } catch {
      setError("การเชื่อมต่อล้มเหลว กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }, [buildId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/builds/${buildId}/access`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ttlSeconds: 300 }),
    })
      .then(async (res) => {
        if (!active) return;
        const data = await res.json();
        if (!res.ok) {
          setStreamUrl(null);
          setError(data.error || "ไม่สามารถเปิดเกมเว็บนี้ได้");
        } else {
          setStreamUrl(data.accessUrl);
          setExpiresAt(data.expiresAt);
          setReloadNonce((n) => n + 1);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("การเชื่อมต่อล้มเหลว กรุณาลองใหม่อีกครั้ง");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildId]);

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    setReportFeedback(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        gameId,
        buildId,
        category: "web_load_error",
        message: reportMessage,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setReportFeedback(data.error || "ส่งรายงานไม่สำเร็จ");
    } else {
      setReportFeedback("บันทึกรายงานปัญหาเข้าคิวผู้ดูแลเรียบร้อยแล้ว ขอบคุณที่ช่วยแจ้งครับ");
      setReportMessage("");
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Player Control Strip */}
      <div className="pf-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                buildType === "demo"
                  ? "border border-[#FF812E]/50 bg-[#2A1D12] text-[#FFB27A]"
                  : "border border-emerald-500/50 bg-emerald-950/60 text-emerald-300"
              }`}
            >
              {buildType === "demo" ? "เวอร์ชันเดโม (Demo)" : "เวอร์ชันเต็ม (Full Edition)"}
            </span>
            <span className="text-xs text-[#A6B0C3]">v{version} • Opaque-Origin Sandbox</span>
          </div>
          <h1 className="mt-1 text-xl font-extrabold text-[#F5F6F8]">{gameTitle}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchAccess}
            className="rounded-lg border border-[#353D4F] bg-[#161920] px-3 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
          >
            โหลดเกมใหม่ (Retry)
          </button>
          <button
            type="button"
            onClick={() => setSimulatedFail(true)}
            className="rounded-lg border border-[#353D4F] bg-[#161920] px-3 py-2 text-xs text-[#A6B0C3] hover:border-amber-400 hover:text-amber-300"
          >
            จำลองโหลดล้มเหลว
          </button>
          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            className="rounded-lg border border-[#353D4F] bg-[#161920] px-3 py-2 text-xs font-semibold text-[#FDBA74] hover:border-[#FF812E]"
          >
            รายงานปัญหา
          </button>
          {buildType === "demo" ? (
            <Link
              href={`/checkout/${gameSlug}`}
              className="pf-btn-primary rounded-lg px-4 py-2 text-xs"
            >
              ซื้อเกมเต็ม ({priceBahtLabel})
            </Link>
          ) : (
            <Link
              href="/library"
              className="rounded-lg border border-[#353D4F] bg-[#161920] px-3 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
            >
              กลับคลังเกม
            </Link>
          )}
        </div>
      </div>

      {/* Sandboxed Iframe Stage */}
      <div className="overflow-hidden rounded-2xl border border-[#2E3442] bg-[#0C0E13]">
        {loading ? (
          <div className="flex aspect-video items-center justify-center p-8 text-sm text-[#A6B0C3]">
            กำลังตรวจสอบสิทธิ์และเตรียมพื้นที่ Sandbox แยกจากบัญชีร้าน...
          </div>
        ) : error || simulatedFail ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="rounded-full border border-rose-500/40 bg-rose-950/50 px-4 py-1 text-xs font-bold text-rose-300">
              {simulatedFail ? "จำลองสถานการณ์เกมโหลดล้มเหลว" : "ไม่สามารถเข้าถึงเกมได้"}
            </div>
            <p className="max-w-lg text-base font-bold text-[#F5F6F8]">
              {simulatedFail
                ? "ตัวเกมไม่สามารถเชื่อมต่อหรือโหลดไฟล์ในเบราว์เซอร์ได้ชั่วคราว"
                : error}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={fetchAccess}
                className="pf-btn-primary rounded-xl px-5 py-2.5 text-sm"
              >
                ลองโหลดใหม่อีกครั้ง
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="rounded-xl border border-[#3E475B] bg-[#20242C] px-4 py-2.5 text-sm font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
              >
                รายงานปัญหาให้ทีมงาน
              </button>
              {buildType === "full" && !simulatedFail && (
                <>
                  <Link
                    href={`/games/${gameSlug}`}
                    className="rounded-xl border border-[#FF812E] px-4 py-2.5 text-sm font-bold text-[#FF812E]"
                  >
                    กลับไปหน้าเกม / ลองเดโม
                  </Link>
                  <Link
                    href="/auth"
                    className="rounded-xl border border-[#3E475B] px-4 py-2.5 text-sm text-[#D4DBE8]"
                  >
                    เข้าสู่ระบบ
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <iframe
            key={reloadNonce}
            title={`Playforge Sandboxed Player — ${gameTitle}`}
            src={streamUrl ?? undefined}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="aspect-video w-full border-0 bg-[#0C0E13]"
          />
        )}
      </div>

      {/* Security & Token Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E3442] bg-[#161920] px-4 py-2.5 text-xs text-[#A6B0C3]">
        <span>
          <strong className="text-emerald-400">การแยกพื้นที่ปลอดภัย (Sandbox):</strong>{" "}
          เกมนี้รันด้วย <code className="text-[#F5F6F8]">sandbox=&quot;allow-scripts&quot;</code> (ไม่ให้สิทธิ์{" "}
          <code className="text-[#F5F6F8]">allow-same-origin</code>) จึงไม่สามารถอ่านคุกกี้{" "}
          <code className="text-[#F5F6F8]">pf_session</code> หรือข้อมูลบัญชีร้านได้
        </span>
        {expiresAt && (
          <span>โทเคนเข้าเล่นหมดอายุ: {new Date(expiresAt).toLocaleTimeString("th-TH")}</span>
        )}
      </div>

      {/* Report Issue Drawer */}
      {reportOpen && (
        <form
          onSubmit={submitReport}
          className="pf-card space-y-3 rounded-2xl p-5"
        >
          <h2 className="text-base font-bold text-[#F5F6F8]">รายงานปัญหาการเล่นเกมบนเว็บ</h2>
          <p className="text-xs text-[#A6B0C3]">
            แจ้งอาการค้าง โหลดไม่ขึ้น เสียงไม่มา หรือบั๊ก เพื่อให้ผู้ดูแลและผู้พัฒนาตรวจสอบ
          </p>
          <textarea
            required
            minLength={5}
            rows={3}
            value={reportMessage}
            onChange={(e) => setReportMessage(e.target.value)}
            placeholder="อธิบายปัญหาที่พบ..."
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] p-3 text-sm text-[#F5F6F8]"
          />
          <div className="flex items-center gap-3">
            <button type="submit" className="pf-btn-primary rounded-xl px-4 py-2 text-xs">
              ส่งรายงานปัญหา
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="text-xs text-[#A6B0C3] hover:text-[#F5F6F8]"
            >
              ปิดหน้าต่าง
            </button>
          </div>
          {reportFeedback && <p className="text-xs text-emerald-400">{reportFeedback}</p>}
        </form>
      )}
    </div>
  );
}
