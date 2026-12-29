"use client";

import { useState, type FormEvent } from "react";

export function LegalReportForm({
  games,
}: {
  games: { id: string; title: string; gameCode: string }[];
}) {
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [category, setCategory] = useState<"copyright" | "appeal" | "content_report">("copyright");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gameId, category, message }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setStatus(`เกิดข้อผิดพลาด: ${data.error}`);
    } else {
      setStatus(`บันทึกคำร้องหมายเลข ${data.reportId} เข้าคิวตรวจสอบของผู้ดูแลระบบเรียบร้อยแล้ว`);
      setMessage("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="pf-card space-y-4 rounded-2xl p-6">
      <div>
        <h2 className="text-lg font-bold text-[#FF812E]">
          ช่องทางแจ้งละเมิดลิขสิทธิ์ เนื้อหาไม่เหมาะสม หรือยื่นอุทธรณ์ (Section 08)
        </h2>
        <p className="mt-1 text-xs text-[#A6B0C3]">
          คำร้องทั้งหมดจะถูกบันทึกเข้าคิวผู้ดูแลระบบพร้อมเวลาและ Audit Log เพื่อดำเนินการตรวจสอบสิทธิ์หรือระงับชั่วคราว
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-[#A6B0C3]">ประเภทคำร้อง</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as "copyright" | "appeal" | "content_report")}
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
          >
            <option value="copyright">แจ้งละเมิดลิขสิทธิ์ / ทรัพย์สินทางปัญญา</option>
            <option value="appeal">ยื่นอุทธรณ์การระงับเกมหรือบัญชีผู้ขาย</option>
            <option value="content_report">แจ้งเนื้อหาไม่เหมาะสมหรือไฟล์ต้องสงสัย</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-[#A6B0C3]">เกมที่เกี่ยวข้อง</label>
          <select
            value={gameId}
            onChange={(e) => setGameId(e.target.value)}
            className="w-full rounded-xl border border-[#2E3442] bg-[#111318] px-3 py-2 text-xs text-[#F5F6F8]"
          >
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                #{g.gameCode} — {g.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-[#A6B0C3]">รายละเอียด หลักฐานสิทธิ์ หรือเหตุผลอุทธรณ์ *</label>
        <textarea
          required
          minLength={5}
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="ระบุรายละเอียดความเป็นเจ้าของลิขสิทธิ์ ลิงก์หลักฐาน หรือเหตุผลการอุทธรณ์ พร้อมอีเมลติดต่อกลับ..."
          className="w-full rounded-xl border border-[#2E3442] bg-[#111318] p-3 text-xs text-[#F5F6F8]"
        />
      </div>

      {status && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-200">
          {status}
        </div>
      )}

      <button type="submit" disabled={busy || !gameId} className="pf-btn-primary rounded-xl px-5 py-2.5 text-xs">
        {busy ? "กำลังส่งคำร้อง..." : "ส่งคำร้องเข้าคิวตรวจสอบ"}
      </button>
    </form>
  );
}
