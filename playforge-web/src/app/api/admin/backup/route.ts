import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

/**
 * GET /api/admin/backup (Week 15 — Recovery & Backup Drill Snapshot)
 * Exports a sanitized JSON snapshot of all operational tables.
 * NEVER exports password hashes, reset tokens, or active session cookies.
 */
export async function GET() {
  const guard = await requireAuth(["admin"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const db = getDb();
  const exportedAt = nowIso();

  const snapshot = {
    schemaVersion: "playforge-phase2-ready-v1",
    exportedAt,
    exportedBy: guard.auth.user.email,
    tables: {
      // Explicitly omit password_hash and reset_token for security
      profiles: await db
        .prepare(`SELECT id, email, display_name, role, is_mock, created_at, updated_at FROM profiles`)
        .all(),
      sellers: await db.prepare(`SELECT * FROM sellers`).all(),
      games: await db.prepare(`SELECT * FROM games`).all(),
      builds: await db.prepare(`SELECT * FROM builds`).all(),
      reviews: await db.prepare(`SELECT * FROM reviews`).all(),
      orders: await db.prepare(`SELECT * FROM orders`).all(),
      order_items: await db.prepare(`SELECT * FROM order_items`).all(),
      payments: await db.prepare(`SELECT * FROM payments`).all(),
      payment_events: await db.prepare(`SELECT * FROM payment_events`).all(),
      entitlements: await db.prepare(`SELECT * FROM entitlements`).all(),
      refunds: await db.prepare(`SELECT * FROM refunds`).all(),
      ledger_entries: await db.prepare(`SELECT * FROM ledger_entries`).all(),
      payouts: await db.prepare(`SELECT * FROM payouts`).all(),
      audit_logs: await db.prepare(`SELECT * FROM audit_logs`).all(),
      issue_reports: await db.prepare(`SELECT * FROM issue_reports`).all(),
      system_settings: await db.prepare(`SELECT * FROM system_settings`).all(),
    },
  };

  await writeAuditLog(db, {
    actorId: guard.auth.user.id,
    actorRole: guard.auth.user.role,
    action: "admin.backup_exported",
    targetType: "system",
    targetId: "database_snapshot",
    reason: "ส่งออกไฟล์สำรองข้อมูล JSON สำหรับซ้อมกู้ระบบ (Week 15)",
  });

  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="playforge-backup-${exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
