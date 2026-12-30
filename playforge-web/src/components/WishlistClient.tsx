"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GameCard } from "./GameCard";
import type { PublicGameSummary } from "@/lib/types";

export function WishlistClient() {
  const [games, setGames] = useState<PublicGameSummary[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; title: string; message: string; href: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/wishlist"), fetch("/api/notifications")]).then(
      async ([wRes, nRes]) => {
        if (!active) return;
        if (wRes.ok) {
          const data = await wRes.json();
          setGames(data.games ?? []);
        }
        if (nRes.ok) {
          const nData = await nRes.json();
          setAlerts(
            (nData.notifications ?? []).filter(
              (n: { type: string }) => n.type === "wishlist_discount"
            )
          );
        }
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  async function removeGame(gameId: string) {
    await fetch(`/api/wishlist?gameId=${encodeURIComponent(gameId)}`, { method: "DELETE" });
    setGames((prev) => prev.filter((g) => g.id !== gameId));
  }

  if (loading) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดรายการโปรด...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#F5F6F8]">รายการโปรดของคุณ ({games.length})</h1>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          เก็บเกมที่สนใจไว้ติดตามราคาโปรโมชันและอัปเดตเดโมใหม่ พร้อมแจ้งเตือนอัตโนมัติเมื่อลดราคา
        </p>
      </div>

      {alerts.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-[#FF812E]/50 bg-[#2A1D12] p-4">
          <p className="text-xs font-extrabold text-[#FF812E]">
            🔔 แจ้งเตือน! มีเกมในรายการโปรดของคุณกำลังลดราคา ({alerts.length} รายการ)
          </p>
          {alerts.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F5F6F8]">
              <span>{a.message}</span>
              <Link href={a.href} className="font-bold text-[#FF812E] underline">
                ไปที่หน้าเกม →
              </Link>
            </div>
          ))}
        </section>
      )}

      {games.length === 0 ? (
        <div className="pf-card rounded-2xl p-10 text-center">
          <p className="text-base font-bold text-[#F5F6F8]">ยังไม่มีเกมในรายการโปรด</p>
          <p className="mt-1 text-xs text-[#A6B0C3]">กดปุ่ม &quot;เพิ่มในรายการโปรด&quot; จากหน้าเกมที่สนใจเพื่อบันทึกไว้ที่นี่</p>
          <Link href="/games" className="pf-btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-sm">
            เลือกชมเกมในร้าน
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((g) => (
            <div key={g.id} className="space-y-2">
              <GameCard game={g} />
              <button
                type="button"
                onClick={() => removeGame(g.id)}
                className="w-full rounded-lg border border-[#2E3442] bg-[#161920] py-1.5 text-xs text-[#A6B0C3] hover:border-rose-500/50 hover:text-rose-300"
              >
                นำออกจากรายการโปรด
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
