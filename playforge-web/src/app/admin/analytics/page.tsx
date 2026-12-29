"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminNav";
import { formatBaht } from "@/lib/money";

interface AnalyticsPayload {
  targets: {
    publishedGamesTarget: number;
    approvedDevelopersTarget: number;
    closedBetaTestersTarget: number;
  };
  accounts: { real: number; mock: number };
  sellers: { realApproved: number; mockApproved: number };
  games: { realPublished: number; mockPublished: number };
  funnel: { event_type: string; is_mock: number; cnt: number }[];
  orders: {
    is_mock: number;
    total_orders: number;
    paid_orders: number;
    refunded_orders: number;
    paid_gmv_satang: number;
  }[];
  auditLogs: {
    id: string;
    actor_email: string | null;
    actor_role: string;
    action: string;
    target_type: string;
    target_id: string;
    reason: string;
    created_at: string;
  }[];
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    fetch("/api/admin/analytics").then(async (res) => {
      if (res.status === 401 || res.status === 403) {
        setForbidden(true);
        return;
      }
      setData(await res.json());
    });
  }, []);

  if (forbidden) {
    return (
      <div className="pf-card mx-auto max-w-xl rounded-2xl p-8 text-center">
        <h1 className="text-xl font-extrabold text-rose-400">จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ</h1>
        <Link href="/auth" className="pf-btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-sm">
          เข้าสู่ระบบ Admin
        </Link>
      </div>
    );
  }

  if (!data) {
    return <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">กำลังโหลดรายงาน Closed Beta...</div>;
  }

  const getFunnel = (eventType: string, isMock: 0 | 1) =>
    data.funnel.find((f) => f.event_type === eventType && f.is_mock === isMock)?.cnt ?? 0;

  const realOrders = data.orders.find((o) => o.is_mock === 0);
  const mockOrders = data.orders.find((o) => o.is_mock === 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">รายงานทดสอบกลุ่มปิด (Week 8) & Audit Logs</h1>
          <p className="mt-1 text-xs text-[#A6B0C3]">
            แยกจำนวนบัญชีและธุรกรรมจริงออกจากบัญชีจำลองเสมอ ตามเกณฑ์ในแผนสัปดาห์ที่ 8
          </p>
        </div>
        <AdminNav />
      </div>

      {/* Closed Beta Target Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="pf-card rounded-2xl p-5">
          <div className="text-xs text-[#A6B0C3]">เกมที่เผยแพร่แล้ว (เป้า {data.targets.publishedGamesTarget} เกม)</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-emerald-400">จริง: {data.games.realPublished}</span>
            <span className="text-sm font-bold text-[#FDBA74]">จำลอง: {data.games.mockPublished}</span>
          </div>
        </div>
        <div className="pf-card rounded-2xl p-5">
          <div className="text-xs text-[#A6B0C3]">นักพัฒนาที่อนุมัติแล้ว (เป้า {data.targets.approvedDevelopersTarget} ราย)</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-emerald-400">จริง: {data.sellers.realApproved}</span>
            <span className="text-sm font-bold text-[#FDBA74]">จำลอง: {data.sellers.mockApproved}</span>
          </div>
        </div>
        <div className="pf-card rounded-2xl p-5">
          <div className="text-xs text-[#A6B0C3]">บัญชีผู้ทดสอบ (เป้า {data.targets.closedBetaTestersTarget} คน)</div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-2xl font-extrabold text-emerald-400">จริง: {data.accounts.real}</span>
            <span className="text-sm font-bold text-[#FDBA74]">จำลอง: {data.accounts.mock}</span>
          </div>
        </div>
      </div>

      {/* Funnel Comparison */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="pf-card rounded-2xl p-5 text-xs space-y-2">
          <h2 className="text-sm font-extrabold text-emerald-400">Funnel ผู้ทดสอบจริง (Real Accounts)</h2>
          {[
            ["เข้าหน้าเกม (game_view)", getFunnel("game_view", 0)],
            ["เริ่มทดลองเดโม (demo_start)", getFunnel("demo_start", 0)],
            ["เข้าหน้าชำระเงิน (checkout_start)", getFunnel("checkout_start", 0)],
            ["ซื้อสำเร็จ (purchase_complete)", getFunnel("purchase_complete", 0)],
            ["เปิดเล่น/โหลดครั้งแรก (first_launch)", getFunnel("first_launch", 0)],
          ].map(([label, val]) => (
            <div key={String(label)} className="flex justify-between border-b border-[#252A36] py-1.5">
              <span className="text-[#D4DBE8]">{label}</span>
              <span className="font-mono font-bold text-[#F5F6F8]">{val}</span>
            </div>
          ))}
          <div className="pt-1 text-[#A6B0C3]">
            คำสั่งซื้อจริงสำเร็จ: {realOrders?.paid_orders ?? 0} • คืนเงิน: {realOrders?.refunded_orders ?? 0} • GMV: {formatBaht(realOrders?.paid_gmv_satang ?? 0)}
          </div>
        </div>

        <div className="pf-card rounded-2xl p-5 text-xs space-y-2">
          <h2 className="text-sm font-extrabold text-[#FF812E]">Funnel ข้อมูลจำลอง (Mock Accounts)</h2>
          {[
            ["เข้าหน้าเกม (game_view)", getFunnel("game_view", 1)],
            ["เริ่มทดลองเดโม (demo_start)", getFunnel("demo_start", 1)],
            ["เข้าหน้าชำระเงิน (checkout_start)", getFunnel("checkout_start", 1)],
            ["ซื้อสำเร็จ (purchase_complete)", getFunnel("purchase_complete", 1)],
            ["เปิดเล่น/โหลดครั้งแรก (first_launch)", getFunnel("first_launch", 1)],
          ].map(([label, val]) => (
            <div key={String(label)} className="flex justify-between border-b border-[#252A36] py-1.5">
              <span className="text-[#D4DBE8]">{label}</span>
              <span className="font-mono font-bold text-[#F5F6F8]">{val}</span>
            </div>
          ))}
          <div className="pt-1 text-[#A6B0C3]">
            คำสั่งซื้อจำลองสำเร็จ: {mockOrders?.paid_orders ?? 0} • คืนเงิน: {mockOrders?.refunded_orders ?? 0} • GMV: {formatBaht(mockOrders?.paid_gmv_satang ?? 0)}
          </div>
        </div>
      </div>

      {/* Immutable Audit Logs */}
      <section className="pf-card overflow-x-auto rounded-2xl p-5">
        <h2 className="mb-3 text-base font-extrabold text-[#F5F6F8]">บันทึกการตรวจสอบย้อนหลัง (Immutable Audit Logs)</h2>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#2E3442] text-[#A6B0C3]">
            <tr>
              <th className="py-2 pr-3">เวลา</th>
              <th className="py-2 pr-3">ผู้ดำเนินการ</th>
              <th className="py-2 pr-3">เหตุการณ์</th>
              <th className="py-2 pr-3">เป้าหมาย</th>
              <th className="py-2">เหตุผล</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252A36]">
            {data.auditLogs.map((log) => (
              <tr key={log.id}>
                <td className="py-2 pr-3 text-[#A6B0C3] whitespace-nowrap">
                  {new Date(log.created_at).toLocaleString("th-TH")}
                </td>
                <td className="py-2 pr-3 text-[#F5F6F8]">
                  {log.actor_email || log.actor_role} ({log.actor_role})
                </td>
                <td className="py-2 pr-3 font-mono text-[#FF812E]">{log.action}</td>
                <td className="py-2 pr-3 font-mono text-[#A6B0C3]">
                  {log.target_type}:{log.target_id.slice(0, 14)}
                </td>
                <td className="py-2 text-[#D4DBE8]">{log.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
