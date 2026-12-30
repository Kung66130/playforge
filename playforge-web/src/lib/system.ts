import { nowIso } from "./db";
import { getDb } from "./seed";

export interface SystemControls {
  checkoutPaused: boolean;
  checkoutPauseReason: string;
  dailyGmvCapSatang: number; // 0 = unlimited
  requireVerifiedKycForCheckout: boolean;
  emergencyContact: string;
}

const DEFAULTS: Record<string, string> = {
  checkout_paused: "0",
  checkout_pause_reason: "",
  daily_gmv_cap_satang: "5000000", // ฿50,000 default limited-launch cap
  require_verified_kyc_for_checkout: "0",
  emergency_contact: "incident@playforge.local (แจ้งเหตุฉุกเฉิน 24 ชม. • โหมดพัฒนา)",
};

export async function getSystemControls(): Promise<SystemControls> {
  const db = getDb();
  const rows = await db.prepare(`SELECT key, value FROM system_settings`).all() as {
    key: string;
    value: string;
  }[];
  const map = new Map<string, string>(Object.entries(DEFAULTS));
  for (const r of rows) {
    map.set(r.key, r.value);
  }

  return {
    checkoutPaused: map.get("checkout_paused") === "1",
    checkoutPauseReason: map.get("checkout_pause_reason") ?? "",
    dailyGmvCapSatang: Math.max(0, Number(map.get("daily_gmv_cap_satang") ?? "5000000") || 0),
    requireVerifiedKycForCheckout: map.get("require_verified_kyc_for_checkout") === "1",
    emergencyContact: map.get("emergency_contact") ?? DEFAULTS.emergency_contact,
  };
}

export async function setSystemSetting(key: string, value: string, actorId: string | null): Promise<void> {
  const db = getDb();
  const now = nowIso();
  await db.prepare(
    `INSERT INTO system_settings (key, value, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
  ).run(key, value, actorId, now);
}

export async function getTodayGmvSatang(): Promise<number> {
  const db = getDb();
  const todayPrefix = nowIso().slice(0, 10);
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(total_satang), 0) as total
       FROM orders
       WHERE substr(created_at, 1, 10) = ? AND status IN ('pending', 'paid')`
    )
    .get(todayPrefix) as { total: number };
  return row?.total ?? 0;
}
