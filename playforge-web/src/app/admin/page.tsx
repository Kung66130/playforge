"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminNav";
import { formatBaht } from "@/lib/money";

interface QueueData {
  sellers: {
    id: string;
    studio_name: string;
    user_email: string;
    contact_email: string;
    rights_statement: string;
    kyc_status: string;
    provider_seller_ref: string | null;
    status: string;
    review_note: string | null;
  }[];
  games: {
    id: string;
    game_code: string;
    slug: string;
    title: string;
    studio_name: string;
    price_satang: number;
    status: string;
    rights_declaration: string;
    ai_disclosure: string;
    review_note: string | null;
  }[];
  builds: {
    id: string;
    game_code: string;
    game_title: string;
    studio_name: string;
    version: string;
    platform: string;
    build_type: string;
    storage_zone: string;
    file_name: string;
    file_size_bytes: number;
    sha256_hash: string;
    scan_status: string;
    scan_detail: string | null;
    review_status: string;
    review_note: string | null;
    is_active: number;
  }[];
  refunds: {
    id: string;
    order_no: string;
    game_title_snapshot: string;
    buyer_email: string;
    amount_satang: number;
    reason: string;
    status: string;
    timing_bucket: string;
    review_note: string | null;
  }[];
  issueReports: {
    id: string;
    game_title: string;
    reporter_email: string | null;
    category: string;
    message: string;
    status: string;
    created_at: string;
  }[];
}

export default function AdminPage() {
  const [data, setData] = useState<QueueData | null>(null);
  const [tab, setTab] = useState<"sellers" | "games" | "builds" | "refunds">("sellers");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/queues");
    if (res.status === 401 || res.status === 403) {
      setForbidden(true);
      return;
    }
    setData(await res.json());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/queues").then(async (res) => {
      if (!active) return;
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        return;
      }
      setData(await res.json());
    });
    return () => {
      active = false;
    };
  }, []);

  async function act(endpoint: string, id: string, decision: string, defaultReason: string) {
    setStatusMsg(null);
    const reason = (reasons[id] ?? "").trim() || defaultReason;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg(`ดำเนินการไม่สำเร็จ: ${json.error}`);
    } else {
      setStatusMsg(`บันทึกผล (${decision}) พร้อมลง Audit Log เรียบร้อยแล้ว`);
      load();
    }
  }

  if (forbidden) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-rose-400">จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (Admin)</h1>
        <p className="mt-2 text-sm text-[#A6B0C3]">
          กรุณาเข้าสู่ระบบด้วยบัญชี <code className="text-[#FF812E]">admin@playforge.local</code> ที่หน้าเข้าสู่ระบบ
        </p>
        <Link href="/auth" className="pf-btn-primary mt-5 inline-block rounded-xl px-6 py-3 text-sm">
          ไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดคิวตรวจสอบ...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">ศูนย์ผู้ดูแลระบบ Playforge</h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            ตรวจหลักฐานสิทธิ์ ผลสแกน และพิจารณาอนุมัติ/ส่งกลับแก้ไข/ระงับ ทุกการกระทำจะบันทึกผู้ดำเนินการ เวลา และเหตุผลใน Audit Log
          </p>
        </div>
        <AdminNav />
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl border border-[#FF812E]/40 bg-[#2A1D12] p-3.5 text-xs text-[#FDBA74]">
          {statusMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[#2E3442] pb-3">
        {[
          { id: "sellers", label: `คิวผู้ขาย (${data.sellers.filter((s) => s.status === "pending").length} รอตรวจ)` },
          { id: "games", label: `คิวเกม (${data.games.filter((g) => g.status === "pending_review").length} รอตรวจ)` },
          { id: "builds", label: `คิวบิลด์รุ่นใหม่ (${data.builds.filter((b) => b.review_status === "pending").length} รอตรวจ)` },
          { id: "refunds", label: `คำร้องคืนเงิน (${data.refunds.filter((r) => r.status === "requested").length} รอตรวจ) & แจ้งปัญหา` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as "sellers" | "games" | "builds" | "refunds")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === t.id ? "bg-[#20242C] text-[#FF812E] border border-[#FF812E]" : "bg-[#161920] text-[#A6B0C3] border border-[#2E3442]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SELLERS QUEUE */}
      {tab === "sellers" && (
        <div className="space-y-3">
          {data.sellers.map((s) => (
            <div key={s.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#F5F6F8] text-sm">{s.studio_name}</span>
                  <span className="ml-2 rounded bg-[#161920] px-2 py-0.5 font-bold uppercase text-[#FF812E]">{s.status}</span>
                  <span
                    className={`ml-2 rounded px-2 py-0.5 font-bold uppercase ${
                      s.kyc_status === "verified"
                        ? "bg-emerald-950 text-emerald-300"
                        : "bg-amber-950 text-amber-200"
                    }`}
                  >
                    KYC: {s.kyc_status}
                  </span>
                  <div className="mt-0.5 text-[#A6B0C3]">
                    บัญชี: {s.user_email} • ติดต่อ: {s.contact_email}
                    {s.provider_seller_ref ? ` • Ref: ${s.provider_seller_ref}` : ""}
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-[#161920] p-3 text-[#D4DBE8]">
                <strong className="text-[#FF812E]">คำรับรองสิทธิ์:</strong> {s.rights_statement}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={reasons[s.id] ?? ""}
                  onChange={(e) => setReasons({ ...reasons, [s.id]: e.target.value })}
                  placeholder="ระบุเหตุผลการอนุมัติ / ปฏิเสธ / ระงับ / KYC..."
                  className="min-w-[220px] flex-1 rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
                />
                <button
                  type="button"
                  onClick={() => act(`/api/admin/sellers/${s.id}/review`, s.id, "approved", "ตรวจหลักฐานผู้ขายครบถ้วน อนุมัติเปิดร้าน")}
                  className="pf-btn-primary rounded-lg px-3.5 py-1.5"
                >
                  อนุมัติร้าน
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setStatusMsg(null);
                    const r = await fetch(`/api/admin/sellers/${s.id}/kyc`, {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({
                        kycStatus: "verified",
                        reason: (reasons[s.id] ?? "").trim() || "ยืนยันตัวตน KYC ผู้ขายผ่าน (Phase 2 Sandbox)",
                      }),
                    });
                    const j = await r.json();
                    setStatusMsg(
                      r.ok ? "อัปเดตสถานะ KYC ผู้ขายเป็น verified พร้อมลง Audit Log แล้ว" : `ดำเนินการไม่สำเร็จ: ${j.error}`
                    );
                    if (r.ok) load();
                  }}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-1.5 font-bold text-emerald-300"
                >
                  ยืนยัน KYC ผ่าน
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/sellers/${s.id}/review`, s.id, "rejected", "ข้อมูลสิทธิ์ยังไม่ครบถ้วน กรุณาส่งเพิ่มเติม")}
                  className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-amber-200"
                >
                  ส่งกลับแก้ไข
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/sellers/${s.id}/review`, s.id, "suspended", "ระงับร้านชั่วคราวเพื่อตรวจสอบ")}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-rose-300"
                >
                  ระงับ
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* GAMES QUEUE */}
      {tab === "games" && (
        <div className="space-y-3">
          {data.games.map((g) => (
            <div key={g.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[#A6B0C3]">#{g.game_code}</span>{" "}
                  <Link href={`/games/${g.slug}`} className="text-sm font-bold text-[#F5F6F8] hover:text-[#FF812E]">
                    {g.title}
                  </Link>
                  <span className="ml-2 rounded bg-[#161920] px-2 py-0.5 font-bold uppercase text-[#FF812E]">{g.status}</span>
                  <div className="mt-0.5 text-[#A6B0C3]">{g.studio_name} • {formatBaht(g.price_satang)}</div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-[#161920] p-3 text-[#D4DBE8]">
                  <strong className="text-[#FF812E]">สิทธิ์เผยแพร่:</strong> {g.rights_declaration}
                </div>
                <div className="rounded-xl bg-[#161920] p-3 text-[#D4DBE8]">
                  <strong className="text-[#FF812E]">AI Disclosure:</strong> {g.ai_disclosure}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={reasons[g.id] ?? ""}
                  onChange={(e) => setReasons({ ...reasons, [g.id]: e.target.value })}
                  placeholder="ระบุเหตุผลการตรวจเกม..."
                  className="min-w-[220px] flex-1 rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
                />
                <button
                  type="button"
                  onClick={() => act(`/api/admin/games/${g.id}/review`, g.id, "approved", "อนุมัติเผยแพร่บนหน้าร้าน Playforge")}
                  className="pf-btn-primary rounded-lg px-3.5 py-1.5"
                >
                  อนุมัติเผยแพร่
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/games/${g.id}/review`, g.id, "revision_requested", "ส่งกลับแก้ไขรายละเอียดเกมและข้อมูลสิทธิ์")}
                  className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-amber-200"
                >
                  ส่งกลับแก้ไข
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/games/${g.id}/review`, g.id, "suspended", "ระงับการจำหน่ายชั่วคราว")}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-rose-300"
                >
                  ระงับเกม
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* BUILDS QUEUE */}
      {tab === "builds" && (
        <div className="space-y-3">
          {data.builds.map((b) => (
            <div key={b.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-sm text-[#F5F6F8]">
                    #{b.game_code} {b.game_title} — {b.platform}/{b.build_type} v{b.version}
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="rounded bg-[#161920] px-2 py-0.5 text-[#A6B0C3]">zone: {b.storage_zone}</span>
                    <span className={`rounded px-2 py-0.5 font-bold ${b.scan_status === "clean" ? "bg-emerald-950 text-emerald-300" : "bg-rose-950 text-rose-300"}`}>
                      scan: {b.scan_status}
                    </span>
                    <span className="rounded bg-[#161920] px-2 py-0.5 font-bold text-[#FF812E]">review: {b.review_status}</span>
                    {b.is_active === 1 && <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">ACTIVE</span>}
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-[#7D879B]">
                  <div>{b.file_name} ({(b.file_size_bytes / 1024).toFixed(1)} KB)</div>
                  <div>SHA256: {b.sha256_hash.slice(0, 20)}…</div>
                </div>
              </div>
              {b.scan_detail && <p className="text-[#D4DBE8]">{b.scan_detail}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={reasons[b.id] ?? ""}
                  onChange={(e) => setReasons({ ...reasons, [b.id]: e.target.value })}
                  placeholder="เหตุผลการตรวจบิลด์..."
                  className="min-w-[220px] flex-1 rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
                />
                <button
                  type="button"
                  disabled={b.scan_status !== "clean"}
                  onClick={() => act(`/api/admin/builds/${b.id}/review`, b.id, "approved", "ผ่านการตรวจไฟล์และผลสแกน ย้ายเข้า Published และเปิดใช้งาน")}
                  className="pf-btn-primary rounded-lg px-3.5 py-1.5 disabled:opacity-40"
                >
                  อนุมัติ & เผยแพร่รุ่นนี้
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/builds/${b.id}/review`, b.id, "rejected", "ปฏิเสธบิลด์เนื่องจากไม่ผ่านเกณฑ์ตรวจสอบ")}
                  className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-amber-200"
                >
                  ปฏิเสธ
                </button>
                <button
                  type="button"
                  onClick={() => act(`/api/admin/builds/${b.id}/review`, b.id, "suspended", "ระงับบิลด์เนื่องจากพบปัญหาฉุกเฉิน")}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-rose-300"
                >
                  ระงับไฟล์
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* REFUNDS & ISSUE REPORTS */}
      {tab === "refunds" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#F5F6F8]">คิวพิจารณาคืนเงิน</h2>
            {data.refunds.length === 0 ? (
              <p className="pf-card rounded-xl p-5 text-xs text-[#A6B0C3]">ยังไม่มีคำขอคืนเงินในคิว</p>
            ) : (
              data.refunds.map((r) => (
                <div key={r.id} className="pf-card space-y-3 rounded-2xl p-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#FF812E]">{r.order_no}</span>{" "}
                      <span className="font-bold text-[#F5F6F8]">{r.game_title_snapshot}</span>
                      <div className="mt-0.5 text-[#A6B0C3]">
                        ผู้ซื้อ: {r.buyer_email} • ประเภทช่วงเวลา: <strong className="text-[#F5F6F8]">{r.timing_bucket}</strong> • สถานะ: <strong className="uppercase text-[#FF812E]">{r.status}</strong>
                      </div>
                    </div>
                    <div className="text-base font-extrabold text-[#F5F6F8]">{formatBaht(r.amount_satang)}</div>
                  </div>
                  <p className="rounded-xl bg-[#161920] p-3 text-[#D4DBE8]">เหตุผลผู้ซื้อ: {r.reason}</p>
                  {r.status === "requested" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={reasons[r.id] ?? ""}
                        onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })}
                        placeholder="เหตุผลการอนุมัติหรือปฏิเสธคืนเงิน..."
                        className="min-w-[220px] flex-1 rounded-lg border border-[#2E3442] bg-[#111318] px-3 py-1.5 text-[#F5F6F8]"
                      />
                      <button
                        type="button"
                        onClick={() => act(`/api/admin/refunds/${r.id}/review`, r.id, "approved", "อนุมัติคืนเงิน ระงับสิทธิ์เกมและกลับรายการบัญชี")}
                        className="pf-btn-primary rounded-lg px-3.5 py-1.5"
                      >
                        อนุมัติคืนเงิน & ระงับสิทธิ์
                      </button>
                      <button
                        type="button"
                        onClick={() => act(`/api/admin/refunds/${r.id}/review`, r.id, "rejected", "ไม่เข้าเกณฑ์เงื่อนไขการคืนเงิน")}
                        className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-rose-300"
                      >
                        ปฏิเสธคำขอ
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#F5F6F8]">รายงานปัญหาและแจ้งละเมิดจากผู้ใช้</h2>
            {data.issueReports.length === 0 ? (
              <p className="pf-card rounded-xl p-5 text-xs text-[#A6B0C3]">ยังไม่มีรายงานปัญหา</p>
            ) : (
              data.issueReports.map((ir) => (
                <div key={ir.id} className="pf-card rounded-xl p-4 text-xs">
                  <div className="flex justify-between gap-2 font-bold text-[#F5F6F8]">
                    <span>[{ir.category}] {ir.game_title}</span>
                    <span className="text-[#A6B0C3]">{new Date(ir.created_at).toLocaleString("th-TH")}</span>
                  </div>
                  <p className="mt-1 text-[#D4DBE8]">{ir.message}</p>
                  <p className="mt-1 text-[#7D879B]">ผู้แจ้ง: {ir.reporter_email || "ผู้เยี่ยมชม (Guest)"}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
