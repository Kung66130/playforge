"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function WishlistButton({
  gameId,
  initialSaved = false,
  isAuthenticated = false,
}: {
  gameId: string;
  initialSaved?: boolean;
  isAuthenticated?: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!isAuthenticated) {
      router.push("/auth?next=/wishlist");
      return;
    }
    setBusy(true);
    try {
      if (saved) {
        const res = await fetch(`/api/wishlist?gameId=${encodeURIComponent(gameId)}`, {
          method: "DELETE",
        });
        if (res.ok) setSaved(false);
      } else {
        const res = await fetch("/api/wishlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ gameId }),
        });
        if (res.ok) setSaved(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={toggle}
      aria-pressed={saved}
      className={`rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
        saved
          ? "border-[#FF812E] bg-[#2A1D12] text-[#FFB27A]"
          : "border-[#384052] bg-[#161920] text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#FF812E]"
      }`}
    >
      {saved ? "♥ อยู่ในรายการโปรดแล้ว" : "♡ เพิ่มในรายการโปรด"}
    </button>
  );
}
