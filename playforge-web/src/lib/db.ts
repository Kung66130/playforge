import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getDbPath } from "./config";

declare global {
  var __playforgeDb: DatabaseSync | undefined;
  var __playforgeDbPath: string | undefined;
  var __playforgeSeeded: boolean | undefined;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'seller', 'admin')),
  is_mock INTEGER NOT NULL DEFAULT 0,
  reset_token TEXT,
  reset_token_expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sellers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  studio_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL DEFAULT '',
  payout_account_note TEXT NOT NULL DEFAULT '',
  rights_statement TEXT NOT NULL DEFAULT '',
  provider_seller_ref TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'not_started',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  review_note TEXT,
  reviewed_by TEXT REFERENCES profiles(id),
  reviewed_at TEXT,
  is_mock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  game_code TEXT NOT NULL UNIQUE,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  price_satang INTEGER NOT NULL CHECK (price_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  languages_json TEXT NOT NULL DEFAULT '["ไทย"]',
  content_warnings_json TEXT NOT NULL DEFAULT '[]',
  system_requirements_json TEXT NOT NULL DEFAULT '{}',
  refund_policy TEXT NOT NULL DEFAULT 'ขอคืนเงินได้ภายใน 14 วัน หากยังไม่ได้ใช้งานเกินเกณฑ์หรือไฟล์มีปัญหาไม่สามารถเปิดเล่นได้',
  rights_declaration TEXT NOT NULL DEFAULT '',
  ai_disclosure TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  screenshots_json TEXT NOT NULL DEFAULT '[]',
  trailer_note TEXT NOT NULL DEFAULT '',
  platform_coverage_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'published', 'revision_requested', 'suspended')),
  review_note TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  is_mock INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS builds (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'web')),
  build_type TEXT NOT NULL CHECK (build_type IN ('demo', 'full')),
  storage_zone TEXT NOT NULL DEFAULT 'quarantine' CHECK (storage_zone IN ('quarantine', 'published')),
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  sha256_hash TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  scan_status TEXT NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending', 'clean', 'infected', 'failed')),
  scan_detail TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected', 'superseded', 'suspended')),
  review_note TEXT,
  reviewed_by TEXT REFERENCES profiles(id),
  reviewed_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 0,
  changelog TEXT NOT NULL DEFAULT '',
  rights_confirmed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('seller', 'game', 'build', 'refund')),
  target_id TEXT NOT NULL,
  reviewer_id TEXT NOT NULL REFERENCES profiles(id),
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'revision_requested', 'rejected', 'suspended')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  buyer_id TEXT NOT NULL REFERENCES profiles(id),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  total_satang INTEGER NOT NULL CHECK (total_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  commission_bps INTEGER NOT NULL CHECK (commission_bps >= 0 AND commission_bps <= 10000),
  is_mock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (buyer_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id),
  game_title_snapshot TEXT NOT NULL,
  unit_price_satang INTEGER NOT NULL CHECK (unit_price_satang >= 0),
  commission_bps_snapshot INTEGER NOT NULL,
  platform_fee_satang INTEGER NOT NULL CHECK (platform_fee_satang >= 0),
  seller_net_satang INTEGER NOT NULL CHECK (seller_net_satang >= 0),
  platform_coverage_snapshot TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_payment_id TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed', 'cancelled', 'refunded')),
  amount_satang INTEGER NOT NULL CHECK (amount_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB',
  provider_fee_satang INTEGER NOT NULL DEFAULT 0,
  raw_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider, provider_payment_id)
);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id),
  event_type TEXT NOT NULL,
  signature_valid INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  granted_at TEXT NOT NULL,
  revoked_at TEXT,
  revoke_reason TEXT,
  UNIQUE (user_id, game_id, order_id)
);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  payout_no TEXT NOT NULL UNIQUE,
  seller_id TEXT NOT NULL REFERENCES sellers(id),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  gross_satang INTEGER NOT NULL DEFAULT 0,
  refund_satang INTEGER NOT NULL DEFAULT 0,
  platform_fee_satang INTEGER NOT NULL DEFAULT 0,
  net_payout_satang INTEGER NOT NULL CHECK (net_payout_satang >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'paid', 'failed')),
  provider_transfer_ref TEXT,
  created_by TEXT NOT NULL REFERENCES profiles(id),
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  buyer_id TEXT NOT NULL REFERENCES profiles(id),
  amount_satang INTEGER NOT NULL CHECK (amount_satang > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected')),
  timing_bucket TEXT NOT NULL DEFAULT 'before_payout' CHECK (timing_bucket IN ('before_payout', 'after_payout')),
  reviewed_by TEXT REFERENCES profiles(id),
  review_note TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id),
  refund_id TEXT REFERENCES refunds(id),
  payout_id TEXT REFERENCES payouts(id),
  seller_id TEXT NOT NULL REFERENCES sellers(id),
  entry_type TEXT NOT NULL CHECK (
    entry_type IN (
      'sale_gross',
      'platform_commission',
      'seller_earning',
      'payment_fee',
      'refund_reversal_gross',
      'refund_reversal_commission',
      'refund_reversal_seller',
      'payout_settlement'
    )
  ),
  amount_satang INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'THB',
  reference_entry_id TEXT REFERENCES ledger_entries(id),
  note TEXT NOT NULL DEFAULT '',
  is_mock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES profiles(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  diff_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS issue_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT REFERENCES profiles(id),
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  build_id TEXT REFERENCES builds(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telemetry_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  user_id TEXT REFERENCES profiles(id),
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  is_mock INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT REFERENCES profiles(id),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wishlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS promotions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
  discount_pct INTEGER NOT NULL CHECK (discount_pct >= 1 AND discount_pct <= 90),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES profiles(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider_dispute_ref TEXT NOT NULL,
  reason TEXT NOT NULL,
  amount_satang INTEGER NOT NULL CHECK (amount_satang > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'won', 'lost')),
  resolution_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_reviews (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  recommended INTEGER NOT NULL DEFAULT 1,
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (game_id, user_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS game_keys (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'revoked')),
  redeemed_by TEXT REFERENCES profiles(id),
  redeemed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS studio_follows (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, seller_id)
);

CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, published_at);
CREATE INDEX IF NOT EXISTS idx_builds_game ON builds(game_id, platform, build_type);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id, status);
CREATE INDEX IF NOT EXISTS idx_ledger_seller ON ledger_entries(seller_id, payout_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
`;

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getRawDb(): DatabaseSync {
  const dbPath = getDbPath();
  if (globalThis.__playforgeDb && globalThis.__playforgeDbPath === dbPath) {
    return globalThis.__playforgeDb;
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  globalThis.__playforgeDb = db;
  globalThis.__playforgeDbPath = dbPath;
  globalThis.__playforgeSeeded = false;
  return db;
}

import { postgres, pgTransaction } from "./postgres";
type Database = DatabaseSync | typeof postgres;

export async function withTransaction<T>(db: Database, fn: () => Promise<T>): Promise<T> {
  if (!("exec" in db)) return pgTransaction(fn);
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = await fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors if connection already rolled back
    }
    throw err;
  }
}

export async function writeAuditLog(
  db: Database,
  entry: {
    actorId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    reason?: string;
    diff?: Record<string, unknown>;
  }
): Promise<void> {
  await db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, target_type, target_id, reason, diff_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    entry.actorId,
    entry.actorRole,
    entry.action,
    entry.targetType,
    entry.targetId,
    entry.reason ?? "",
    JSON.stringify(entry.diff ?? {}),
    nowIso()
  );
}
