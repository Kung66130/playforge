"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PlayIcon, WebIcon, WindowsIcon } from "./BrandLogo";
import { WishlistButton } from "./WishlistButton";
import { formatBaht } from "@/lib/money";
import type { PublicGameSummary } from "@/lib/types";

export function GameDetailActions({
  game,
  owned,
  isAuthenticated = false,
}: {
  game: PublicGameSummary;
  owned: boolean;
  isAuthenticated?: boolean;
}) {
  const router = useRouter();
  const free = game.originalPriceSatang === 0;
  const [claiming, setClaiming] = useState(false);
  async function claim(play: boolean) {
    if (!isAuthenticated) {
      router.push("/auth?next=" + encodeURIComponent("/games/" + game.slug));
      return;
    }
    setClaiming(true);
    setCartMsg(null);
    try {
      const response = await fetch(`/api/games/${game.id}/claim`, {method:"POST"});
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (play && game.activeBuilds.webFull) router.push(`/play/${game.activeBuilds.webFull.id}`);
      else router.push("/library");
      router.refresh();
    } catch (error) {
      setCartMsg(error instanceof Error ? error.message : "เพิ่มเกมไม่สำเร็จ");
    } finally {
      setClaiming(false);
    }
  }
  const [selectedShot, setSelectedShot] = useState(
    game.screenshots[0] || game.coverImageUrl
  );
  const [downloading, setDownloading] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [cartMsg, setCartMsg] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState("content_report");
  const [reportMsg, setReportMsg] = useState("");
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  useEffect(() => {
    // Record game_view telemetry once per mount
    fetch("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventType: "game_view", gameId: game.id }),
    }).catch(() => {});
  }, [game.id]);

  async function handleWindowsDownload(buildId: string) {
    setDownloading(true);
    setDownloadMsg(null);
    try {
      const res = await fetch(`/api/builds/${buildId}/access`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ttlSeconds: 120 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDownloadMsg(data.error || "ไม่สามารถสร้างลิงก์ดาวน์โหลดได้");
      } else {
        setDownloadMsg(
          `ออกลิงก์อายุสั้นสำเร็จ (หมดอายุ ${new Date(data.expiresAt).toLocaleTimeString("th-TH")}) • SHA-256: ${String(data.sha256Hash).slice(0, 16)}...`
        );
        window.location.assign(data.accessUrl);
      }
    } catch {
      setDownloadMsg("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setDownloading(false);
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReportStatus(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        gameId: game.id,
        category: reportCategory,
        message: reportMsg,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setReportStatus(data.error || "ไม่สามารถส่งรายงานได้");
    } else {
      setReportStatus("ส่งรายงานไปยังคิวผู้ดูแลระบบเรียบร้อยแล้ว");
      setReportMsg("");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Media Gallery */}
      <div className="space-y-3 lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-[#2E3442] bg-[#161920]">
          <img
            src={selectedShot}
            alt={`ภาพตัวอย่างเกม ${game.title}`}
            className="aspect-video w-full object-cover"
          />
        </div>
        {game.screenshots.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {game.screenshots.map((src, idx) => (
              <button
                key={`${src}-${idx}`}
                type="button"
                onClick={() => setSelectedShot(src)}
                className={`relative h-16 w-28 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  selectedShot === src
                    ? "border-[#FF812E]"
                    : "border-[#2E3442] opacity-75 hover:opacity-100"
                }`}
              >
                <img src={src} alt={`สกรีนช็อต ${idx + 1}`} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {game.trailerNote && (
          <div className="rounded-xl border border-[#2E3442] bg-[#20242C] p-3 text-xs text-[#C7D0E0]">
            <span className="font-bold text-[#FF812E]">ตัวอย่างเกมเพลย์: </span>
            {game.trailerNote}
          </div>
        )}
      </div>

      {/* Right: Purchase / Play / Demo Card */}
      <aside className="pf-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-5">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-[#111318] px-2.5 py-1 font-semibold text-[#FF812E]">
              {game.category}
            </span>
            <span className="rounded-md bg-[#111318] px-2.5 py-1 text-[#A6B0C3]">
              รหัส #{game.gameCode}
            </span>
            {game.isMock && (
              <span className="rounded-md border border-[#FF812E]/40 bg-[#2A1D12] px-2.5 py-1 text-[#FDBA74]">
                ข้อมูลจำลอง
              </span>
            )}
          </div>

          <div>
            <h1 className="text-2xl font-extrabold text-[#F5F6F8]">{game.title}</h1>
            <p className="mt-1 text-sm text-[#A6B0C3]">พัฒนาโดย {game.seller.studioName}</p>
          </div>

          <p className="text-sm leading-relaxed text-[#D4DBE8]">{game.tagline}</p>

          <div className="rounded-xl border border-[#2E3442] bg-[#161920] p-3.5 text-xs leading-relaxed text-[#D4DBE8]">
            <div className="font-bold text-[#FF812E]">แพลตฟอร์มที่ครอบคลุมในราคาเดียว</div>
            <p className="mt-1">{game.platformCoverageNote}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {game.activeBuilds.windowsFull && (
                <span className="inline-flex items-center gap-1 rounded bg-[#20242C] px-2 py-1 text-[11px]">
                  <WindowsIcon className="h-3 w-3 text-[#60A5FA]" />
                  Windows v{game.activeBuilds.windowsFull.version}
                </span>
              )}
              {game.activeBuilds.webFull && (
                <span className="inline-flex items-center gap-1 rounded bg-[#20242C] px-2 py-1 text-[11px]">
                  <WebIcon className="h-3 w-3 text-[#38BDF8]" />
                  Web Full v{game.activeBuilds.webFull.version}
                </span>
              )}
              {game.activeBuilds.webDemo && (
                <span className="inline-flex items-center gap-1 rounded bg-[#2A1D12] px-2 py-1 text-[11px] text-[#FFB27A]">
                  <PlayIcon className="h-2.5 w-2.5 text-[#FF812E]" />
                  Web Demo ฟรี
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Distinct Demo CTA vs Buy / Owned CTA */}
        <div className="mt-6 space-y-3 border-t border-[#2E3442] pt-5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-[#A6B0C3]">
              {game.discountPct > 0 ? `ราคาโปรโมชัน (${game.promoCode})` : "ราคาจำหน่าย"}
            </span>
            <div className="flex items-baseline gap-2">
              {game.discountPct > 0 && (
                <>
                  <span className="rounded bg-[#FF812E] px-2 py-0.5 text-xs font-extrabold text-[#111318]">
                    -{game.discountPct}%
                  </span>
                  <span className="text-sm text-[#8C96AA] line-through">
                    {formatBaht(game.originalPriceSatang)}
                  </span>
                </>
              )}
              <span className="text-3xl font-extrabold text-[#F5F6F8]">
                {free ? "ฟรี" : formatBaht(game.priceSatang)}
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <WishlistButton gameId={game.id} isAuthenticated={isAuthenticated} />
          </div>

          {owned ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-300">
                ✓ บัญชีของคุณมีสิทธิ์เป็นเจ้าของเกมนี้แล้ว
              </div>
              {game.activeBuilds.webFull && (
                <Link
                  href={`/play/${game.activeBuilds.webFull.id}`}
                  className="pf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
                >
                  <WebIcon className="h-4 w-4" />
                  เปิดเล่นเกมเว็บเวอร์ชันเต็ม
                </Link>
              )}
              {game.activeBuilds.windowsFull && (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => handleWindowsDownload(game.activeBuilds.windowsFull!.id)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FF812E] bg-[#161920] px-4 py-3 text-sm font-bold text-[#FF812E] hover:bg-[#FF812E] hover:text-[#111318]"
                >
                  <WindowsIcon className="h-4 w-4" />
                  {downloading
                    ? "กำลังสร้างลิงก์ดาวน์โหลดอายุสั้น..."
                    : `ดาวน์โหลด Windows (v${game.activeBuilds.windowsFull.version})`}
                </button>
              )}
              <Link
                href="/library"
                className="block text-center text-xs font-semibold text-[#A6B0C3] hover:text-[#FF812E]"
              >
                จัดการในคลังเกมและดูประวัติเวอร์ชัน →
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {free ? (
                <>
                  {game.activeBuilds.webFull && (
                    <button type="button" className="pf-btn-primary w-full rounded-xl px-4 py-3" disabled={claiming} onClick={() => claim(true)}>
                      เล่นฟรี
                    </button>
                  )}
                  <button type="button" className="pf-btn-primary w-full rounded-xl px-4 py-3"
                    disabled={claiming || !(game.activeBuilds.webFull || game.activeBuilds.windowsFull)} onClick={() => claim(false)}>
                    เพิ่มเข้าคลังฟรี
                  </button>
                </>
              ) : <>
              <Link
                href={`/checkout/${game.slug}`}
                className="pf-btn-primary flex w-full items-center justify-center rounded-xl px-4 py-3 text-sm"
              >
                ซื้อเกม {formatBaht(game.priceSatang)} (โหมดจำลอง)
              </Link>
              <button
                type="button"
                onClick={async () => {
                  setCartMsg(null);
                  const r = await fetch("/api/cart", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ gameId: game.id }),
                  });
                  const d = await r.json();
                  setCartMsg(
                    r.ok ? "เพิ่มลงตะกร้าแล้ว — ไปที่เมนู ตะกร้า เพื่อชำระหลายเกมพร้อมกัน" : d.error || "กรุณาเข้าสู่ระบบก่อนเพิ่มลงตะกร้า"
                  );
                }}
                className="flex w-full items-center justify-center rounded-xl border border-[#384052] bg-[#161920] px-4 py-2.5 text-xs font-bold text-[#F5F6F8] hover:border-[#FF812E] hover:text-[#FF812E]"
              >
                + เพิ่มลงตะกร้า (ซื้อหลายเกมพร้อมกัน)
              </button>
              </>}
              {cartMsg && <p className="text-center text-xs text-[#FDBA74]">{cartMsg}</p>}
              {game.activeBuilds.webDemo && (
                <Link
                  href={`/play/${game.activeBuilds.webDemo.id}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3E475B] bg-[#161920] px-4 py-3 text-sm font-bold text-[#F5F6F8] hover:border-[#FF812E] hover:text-[#FF812E]"
                >
                  <PlayIcon className="h-4 w-4 text-[#FF812E]" />
                  ทดลองเล่นเดโมฟรีบนเว็บ (ไม่ต้องซื้อ)
                </Link>
              )}
            </div>
          )}

          {downloadMsg && (
            <p className="rounded-lg bg-[#161920] p-2.5 text-xs text-[#FDBA74]">{downloadMsg}</p>
          )}

          <div className="pt-2 text-right">
            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="text-xs text-[#8C96AA] underline hover:text-[#FF812E]"
            >
              แจ้งปัญหาหรือรายงานการละเมิดลิขสิทธิ์
            </button>
          </div>

          {reportOpen && (
            <form
              onSubmit={handleReportSubmit}
              className="space-y-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3 text-xs"
            >
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] px-2.5 py-1.5 text-[#F5F6F8]"
              >
                <option value="content_report">รายงานเนื้อหาไม่เหมาะสม</option>
                <option value="copyright">แจ้งละเมิดลิขสิทธิ์ / สิทธิ์เผยแพร่</option>
                <option value="web_load_error">ปัญหาเปิดเกมเว็บ / เดโม</option>
                <option value="download_error">ปัญหาดาวน์โหลดไฟล์ Windows</option>
              </select>
              <textarea
                required
                minLength={5}
                rows={2}
                value={reportMsg}
                onChange={(e) => setReportMsg(e.target.value)}
                placeholder="ระบุรายละเอียดปัญหา..."
                className="w-full rounded-lg border border-[#2E3442] bg-[#111318] p-2 text-[#F5F6F8]"
              />
              <button type="submit" className="pf-btn-primary rounded-lg px-3 py-1.5 text-xs">
                ส่งรายงาน
              </button>
              {reportStatus && <p className="text-emerald-400">{reportStatus}</p>}
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
