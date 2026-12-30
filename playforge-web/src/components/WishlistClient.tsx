"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GameCard } from "./GameCard";
import type { PublicGameSummary } from "@/lib/types";

export function WishlistClient() {
  const [games, setGames] = useState<PublicGameSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/wishlist").then(async (res) => {
      if (!active) return;
      if (res.ok) {
        const data = await res.json();
        setGames(data.games ?? []);
      }
      setLoading(false);
    });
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
          เก็บเกมที่สนใจไว้ติดตามราคาโปรโมชันและอัปเดตเดโมใหม่ (Phase 3 Growth Feature)
        </p>
      </div>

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
