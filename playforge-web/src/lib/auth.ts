import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./seed";
import { nowIso } from "./db";
import type { ProfileRow, SellerRow, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "pf_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.prepare(
    `INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`
  ).run(token, userId, expiresAt, now);
  return { token, expiresAt };
}

export async function deleteSession(token: string): Promise<void> {
  const db = getDb();
  await db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

export interface AuthContext {
  user: ProfileRow;
  seller: SellerRow | null;
}

export async function getSessionCookieToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getCurrentAuth(): Promise<AuthContext | null> {
  const token = await getSessionCookieToken();
  if (!token) return null;

  const db = getDb();
  const row = await db
    .prepare(
      `SELECT p.id, p.email, p.display_name, p.role, p.is_mock, p.created_at, s.expires_at
       FROM sessions s
       JOIN profiles p ON p.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (ProfileRow & { expires_at: string }) | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }

  const seller = await db
    .prepare(`SELECT * FROM sellers WHERE user_id = ?`)
    .get(row.id) as SellerRow | undefined;

  return {
    user: {
      id: row.id,
      email: row.email,
      display_name: row.display_name,
      role: row.role,
      is_mock: row.is_mock,
      created_at: row.created_at,
    },
    seller: seller ?? null,
  };
}

export async function requireAuth(roles?: UserRole[]): Promise<
  | { ok: true; auth: AuthContext }
  | { ok: false; status: number; error: string }
> {
  const auth = await getCurrentAuth();
  if (!auth) {
    return { ok: false, status: 401, error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }
  if (roles && !roles.includes(auth.user.role)) {
    return { ok: false, status: 403, error: "บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนนี้" };
  }
  return { ok: true, auth };
}

export async function requireApprovedSeller(): Promise<
  | { ok: true; auth: AuthContext; seller: SellerRow }
  | { ok: false; status: number; error: string }
> {
  const res = await requireAuth();
  if (!res.ok) return res;
  if (!res.auth.seller || res.auth.seller.status !== "approved") {
    return {
      ok: false,
      status: 403,
      error: "ร้านผู้พัฒนาของคุณยังไม่ได้รับการอนุมัติ ไม่สามารถสร้างหรือแก้ไขเกมได้",
    };
  }
  return { ok: true, auth: res.auth, seller: res.auth.seller };
}

export function buildSessionCookieOptions(expiresAt: string) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.PLAYFORGE_ALLOW_HTTP_COOKIE !== "1" ? false : false,
    path: "/",
    expires: new Date(expiresAt),
  };
}
