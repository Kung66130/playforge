import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";

declare global {
  var __playforgePgPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getPgPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!globalThis.__playforgePgPool) {
    globalThis.__playforgePgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSLMODE === "disable" ? false : {
        rejectUnauthorized: true,
        ca: process.env.PLAYFORGE_PG_CA_BASE64
          ? Buffer.from(process.env.PLAYFORGE_PG_CA_BASE64, "base64").toString("utf8")
          : undefined,
      },
      connectionTimeoutMillis: 8000,
      options: "-c search_path=playforge",
      max: 4,
    });
  }
  return globalThis.__playforgePgPool;
}

export async function checkPostgresHealth(): Promise<{ connected: boolean; error?: string }> {
  if (!isPostgresConfigured()) {
    return { connected: false };
  }
  try {
    const pool = getPgPool();
    await pool.query("SELECT id FROM profiles LIMIT 0");
    return { connected: true };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : "PostgreSQL connection failed",
    };
  }
}

export function createSupabaseAnonClient() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase URL or Anon Key is not configured");
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
