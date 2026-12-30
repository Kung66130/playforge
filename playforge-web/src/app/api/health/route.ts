import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { isSmtpConfigured } from "@/lib/email-adapter";
import { checkPostgresHealth, isPostgresConfigured, isSupabaseConfigured } from "@/lib/pg-adapter";
import { isR2Configured } from "@/lib/r2-adapter";
import { driveReady, usingDrive } from "@/lib/drive";

export async function GET() {
  const pg = isPostgresConfigured() ? await checkPostgresHealth() : { connected: false };

  const drive = usingDrive() && await driveReady();
  const ready = (isPostgresConfigured() ? pg.connected : APP_CONFIG.mode !== "live") &&
    (!usingDrive() || drive) &&
    (APP_CONFIG.mode !== "live" || ((drive || isR2Configured()) && !!APP_CONFIG.clamavHost));
  return NextResponse.json({
    ok: ready,
    service: "playforge-web",
    mode: APP_CONFIG.mode,
    paymentMode: APP_CONFIG.paymentMode,
    adapters: {
      database: isPostgresConfigured()
        ? pg.connected
          ? "postgresql_connected"
          : "postgresql_error"
        : "sqlite_local_dev",
      supabaseAuth: isSupabaseConfigured() ? "configured" : "local_session_mock",
      storage: usingDrive() ? (drive ? "google_drive_connected" : "google_drive_error") : isR2Configured() ? "cloudflare_r2" : "local_disk_mock",
      malwareScanner: APP_CONFIG.clamavHost ? "clamav_configured" : usingDrive() ? "awaiting_scanner" : "mock_clamav",
      email: isSmtpConfigured() ? "smtp_configured" : "disabled_dev_only",
      paymentGateway:
        APP_CONFIG.paymentMode === "live" ? "blocked_until_psp_wired" : "mock_psp",
    },
  }, { status: ready ? 200 : 503 });
}
