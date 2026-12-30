import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { buildSessionCookieOptions, createSession, hashPassword } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import {
  exchangeGoogleCodeForUser,
  getGoogleRedirectUri,
  getRequestOrigin,
  isGoogleOAuthConfigured,
} from "@/lib/google-oauth";
import { getDb } from "@/lib/seed";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthErr = searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("pf_oauth_state")?.value ?? "";
  const rawNext = cookieStore.get("pf_oauth_next")?.value ?? "/";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const redirectWithError = (errCode: string) => {
    const res = NextResponse.redirect(`${origin}/auth?oauth_error=${encodeURIComponent(errCode)}`);
    res.cookies.delete("pf_oauth_state");
    res.cookies.delete("pf_oauth_next");
    return res;
  };

  if (!isGoogleOAuthConfigured()) return redirectWithError("not_configured");
  if (oauthErr) return redirectWithError("cancelled");
  if (!code || !state || !expectedState || !safeEqual(state, expectedState)) {
    return redirectWithError("invalid_state");
  }

  try {
    const redirectUri = getGoogleRedirectUri(request);
    const googleUser = await exchangeGoogleCodeForUser(code, redirectUri);
    const email = googleUser.email.trim().toLowerCase();
    const displayName = (googleUser.name || email.split("@")[0] || "ผู้เล่น Playforge").trim();

    const db = getDb();
    let user = (await db
      .prepare(`SELECT id, role FROM profiles WHERE email = ?`)
      .get(email)) as { id: string; role: string } | undefined;

    const now = nowIso();
    if (!user) {
      const userId = newId();
      // Create verified real player account (random unguessable password hash)
      const randomPw = crypto.randomBytes(32).toString("hex");
      await db
        .prepare(
          `INSERT INTO profiles (id, email, password_hash, display_name, role, is_mock, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'player', 0, ?, ?)`
        )
        .run(userId, email, hashPassword(randomPw), displayName, now, now);

      await writeAuditLog(db, {
        actorId: userId,
        actorRole: "player",
        action: "auth.google_register",
        targetType: "profile",
        targetId: userId,
        reason: "สมัครและเข้าสู่ระบบด้วยบัญชี Google",
      });
      user = { id: userId, role: "player" };
    } else {
      await writeAuditLog(db, {
        actorId: user.id,
        actorRole: user.role,
        action: "auth.google_login",
        targetType: "profile",
        targetId: user.id,
        reason: "เข้าสู่ระบบด้วยบัญชี Google",
      });
    }

    const session = await createSession(user.id);
    const sessionCookie = buildSessionCookieOptions(session.expiresAt);
    const response = NextResponse.redirect(`${origin}${nextPath}`);
    response.cookies.set(sessionCookie.name, session.token, sessionCookie);
    response.cookies.delete("pf_oauth_state");
    response.cookies.delete("pf_oauth_next");
    return response;
  } catch {
    return redirectWithError("exchange_failed");
  }
}
