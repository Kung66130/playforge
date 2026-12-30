"use client";

import { useEffect, useState, type FormEvent } from "react";

interface ReviewItem {
  id: string;
  rating: number;
  recommended: number;
  comment: string;
  author_name: string;
  updated_at: string;
}

export function GameReviewsSection({ gameId }: { gameId: string }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [summary, setSummary] = useState({ total: 0, avgRating: 0, recommendPct: 0 });
  const [canReview, setCanReview] = useState(false);

  const [rating, setRating] = useState(5);
  const [recommended, setRecommended] = useState(true);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/games/${encodeURIComponent(gameId)}/reviews`).then(async (res) => {
      if (!active || !res.ok) return;
      const d = await res.json();
      setReviews(d.reviews ?? []);
      setSummary(d.summary ?? { total: 0, avgRating: 0, recommendPct: 0 });
      setCanReview(Boolean(d.canReview));
    });
    return () => {
      active = false;
    };
  }, [gameId]);

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/reviews`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating, recommended, comment }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) {
      setFeedback(d.error || "บันทึกรีวิวไม่สำเร็จ");
      return;
    }
    setFeedback("บันทึกรีวิวผู้ซื้อจริงเรียบร้อยแล้ว ขอบคุณครับ!");
    setComment("");
    const refresh = await fetch(`/api/games/${encodeURIComponent(gameId)}/reviews`);
    if (refresh.ok) {
      const rd = await refresh.json();
      setReviews(rd.reviews ?? []);
      setSummary(rd.summary ?? { total: 0, avgRating: 0, recommendPct: 0 });
    }
  }

  return (
    <section className="pf-card space-y-5 rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#F5F6F8]">รีวิวจากผู้ซื้อจริง (Verified Buyers)</h2>
          <p className="mt-0.5 text-xs text-[#A6B0C3]">
            ระบบอนุญาตให้เขียนรีวิวได้เฉพาะบัญชีที่มีสิทธิ์เป็นเจ้าของเกมนี้จริงเท่านั้น
          </p>
        </div>
        {summary.total > 0 && (
          <div className="rounded-xl bg-[#161920] px-4 py-2 text-right">
            <p className="text-lg font-extrabold text-[#FF812E]">
              ★ {summary.avgRating} / 5.0
            </p>
            <p className="text-[11px] text-emerald-300">
              แนะนำ {summary.recommendPct}% ({summary.total} รีวิว)
            </p>
          </div>
        )}
      </div>

      {canReview ? (
        <form onSubmit={submitReview} className="space-y-3 rounded-xl border border-[#2E3442] bg-[#161920] p-4">
          <p className="text-xs font-bold text-emerald-300">✓ คุณเป็นเจ้าของเกมนี้ สามารถให้คะแนนและเขียนรีวิวได้</p>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-[#A6B0C3]">คะแนน:</span>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="rounded-lg border border-[#2E3442] bg-[#111318] px-2.5 py-1 text-[#F5F6F8]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {"★".repeat(n)} ({n} ดาว)
                  </option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[#F5F6F8]">
              <input
                type="checkbox"
                checked={recommended}
                onChange={(e) => setRecommended(e.target.checked)}
                className="accent-[#FF812E]"
              />
              แนะนำเกมนี้ให้ผู้เล่นคนอื่น
            </label>
          </div>
          <textarea
            required
            minLength={5}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="เล่าประสบการณ์หลังลองเล่นเกมนี้..."
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] p-3 text-xs text-[#F5F6F8]"
          />
          {feedback && <p className="text-xs text-[#FDBA74]">{feedback}</p>}
          <button type="submit" disabled={busy} className="pf-btn-primary rounded-xl px-4 py-2 text-xs">
            {busy ? "กำลังบันทึก..." : "ส่งรีวิวผู้ซื้อจริง"}
          </button>
        </form>
      ) : (
        <div className="rounded-xl bg-[#161920] p-3.5 text-xs text-[#A6B0C3]">
          ซื้อเกมนี้ก่อนเพื่อปลดล็อกสิทธิ์เขียนรีวิวและให้คะแนน (ป้องกันรีวิวปลอมจากผู้ที่ไม่ได้ซื้อจริง)
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="text-xs text-[#8C96AA]">ยังไม่มีรีวิวสำหรับเกมนี้ เป็นผู้ซื้อคนแรกที่รีวิวได้เลย!</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <article key={r.id} className="rounded-xl border border-[#2E3442] bg-[#161920] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#F5F6F8]">{r.author_name}</span>
                  <span className="rounded bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    ✓ ผู้ซื้อจริง
                  </span>
                  <span className="text-[#FF812E]">{"★".repeat(r.rating)}</span>
                </div>
                <span className="text-[11px] text-[#8C96AA]">
                  {new Date(r.updated_at).toLocaleDateString("th-TH")}
                </span>
              </div>
              <p className="mt-2 leading-relaxed text-[#D4DBE8]">{r.comment}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
