import path from "node:path";

export type PlayforgeMode = "mock" | "live";

export const APP_CONFIG = {
  appName: "Playforge",
  currency: "THB" as const,
  mode: (process.env.PLAYFORGE_MODE === "live" ? "live" : "mock") as PlayforgeMode,
  paymentMode: (process.env.PLAYFORGE_PAYMENT_MODE === "live" ? "live" : "mock") as PlayforgeMode,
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

export function assertSafePaymentMode(): void {
  if (APP_CONFIG.paymentMode === "live") {
    const providerKey = process.env.PAYMENT_PROVIDER_SECRET_KEY;
    if (!providerKey) {
      throw new Error(
        "Live payment mode is blocked: missing PAYMENT_PROVIDER_SECRET_KEY and Phase 2 sign-off."
      );
    }
  }
}
