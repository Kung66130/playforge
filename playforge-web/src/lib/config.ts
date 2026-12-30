import path from "node:path";

export type PlayforgeMode = "mock" | "live";

const isRenderHosted = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);

export const APP_CONFIG = {
  appName: "Playforge",
  currency: "THB" as const,
  mode: (process.env.PLAYFORGE_MODE === "live" ? "live" : "mock") as PlayforgeMode,
  paymentMode: (process.env.PLAYFORGE_PAYMENT_MODE === "live" ? "live" : "mock") as PlayforgeMode,
  // Free-only mode disables all paid checkout and lets developers list & players claim games for free
  freeOnlyMode: process.env.PLAYFORGE_FREE_ONLY_MODE !== "false",
  paymentProvider: (process.env.PAYMENT_PROVIDER || "mock").trim().toLowerCase(),
  clamavHost: (process.env.CLAMAV_HOST || "").trim(),
  // Strictly NEVER expose dev recovery codes on Render or standard production builds
  allowDevRecoveryCode:
    !isRenderHosted &&
    (process.env.NODE_ENV !== "production" ||
      process.env.PLAYFORGE_ALLOW_DEV_RECOVERY_CODE === "1"),
  // 1500 bps = 15.00% assumed Phase 1 simulation commission rate
  defaultCommissionBps: Number(process.env.PLAYFORGE_COMMISSION_BPS ?? 1500),
  webhookSecret:
    process.env.PLAYFORGE_WEBHOOK_SECRET || "dev_mock_webhook_secret_change_in_prod",
  accessTokenSecret:
    process.env.PLAYFORGE_ACCESS_TOKEN_SECRET || "dev_mock_access_token_secret_change_in_prod",
  sessionSecret:
    process.env.PLAYFORGE_SESSION_SECRET || "dev_mock_session_secret_change_in_prod",
  webGameOrigin: process.env.NEXT_PUBLIC_WEB_GAME_ORIGIN || "",
  defaultAccessTokenTtlSeconds: 120,
  maxUploadBytes: 50 * 1024 * 1024, // 50 MB in local Phase 1 dev
};

export function getDbPath(): string {
  const configured = process.env.PLAYFORGE_DB_PATH || ".playforge-data/playforge.sqlite";
  return path.isAbsolute(configured)
    ? configured
    : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function getStorageRoot(): string {
  const configured = process.env.PLAYFORGE_STORAGE_ROOT || ".playforge-data/storage";
  return path.isAbsolute(configured)
    ? configured
    : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

/**
 * Fail-closed guard: prevents creating real-money orders using mock_psp
 * if PLAYFORGE_PAYMENT_MODE is set to 'live' before a real PSP adapter is integrated.
 */
export function checkPaymentGatewayReady(): { ok: true } | { ok: false; error: string } {
  if (APP_CONFIG.freeOnlyMode) {
    return {
      ok: false,
      error:
        "ขณะนี้ปิดระบบคิดเงินชั่วคราว (Free-Only Mode) สามารถกดรับเกมฟรีเข้าคลังได้ทันที",
    };
  }
  if (APP_CONFIG.paymentMode === "live") {
    return {
      ok: false,
      error:
        "ปิดการสร้างคำสั่งซื้อเงินจริงชั่วคราว เนื่องจากยังไม่ได้เชื่อมต่อ Payment Gateway จริง (ห้ามใช้ mock_psp ในโหมด Live)",
    };
  }
  return { ok: true };
}

/**
 * Fail-closed guard: prevents accepting public file uploads in live mode
 * without a real ClamAV malware scanning host configured.
 */
export function checkMalwareScannerReady(): { ok: true } | { ok: false; error: string } {
  if ((APP_CONFIG.mode === "live" || isRenderHosted || process.env.R2_ACCOUNT_ID || process.env.DATABASE_URL) && !APP_CONFIG.clamavHost) {
    return {
      ok: false,
      error:
        "ปิดรับการอัปโหลดไฟล์เกมในโหมด Live ชั่วคราว เนื่องจากยังไม่ได้เชื่อมต่อระบบสแกนไวรัสจริง (CLAMAV_HOST)",
    };
  }
  return { ok: true };
}
