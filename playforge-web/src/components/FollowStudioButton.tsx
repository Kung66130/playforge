"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function FollowStudioButton({
  slug,
  initialFollowing,
  initialFollowers,
  isAuthenticated,
}: {
  slug: string;
  initialFollowing: boolean;
  initialFollowers: number;
  isAuthenticated: boolean;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [followers, setFollowers] = useState(initialFollowers);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!isAuthenticated) {
      router.push(`/auth?next=/studios/${encodeURIComponent(slug)}`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/studios/${encodeURIComponent(slug)}/follow`, {
        method: following ? "DELETE" : "POST",
      });
      if (res.ok) {
        setFollowing(!following);
        setFollowers((c) => Math.max(0, c + (following ? -1 : 1)));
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
      className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${
        following
          ? "border border-[#FF812E] bg-[#2A1D12] text-[#FFB27A]"
          : "pf-btn-primary"
      }`}
    >
      {following ? `✓ กำลังติดตาม (${followers})` : `+ ติดตามสตูดิโอ (${followers})`}
    </button>
  );
}
