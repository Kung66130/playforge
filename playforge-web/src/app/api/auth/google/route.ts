import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildGoogleAuthUrl,
  getGoogleRedirectUri,
  getRequestOrigin,
  isGoogleOAuthConfigured,
} from "@/lib/google-oauth";

function sanitizeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const { searchParams } = new URL(request.url);
  const nextPath = sanitizeNext(searchParams.get("next"));

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      `${origin}/auth?oauth_error=not_configured&next=${encodeURIComponent(nextPath)}`
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = getGoogleRedirectUri(request);
  const googleUrl = buildGoogleAuthUrl(state, redirectUri);

  const response = NextResponse.redirect(googleUrl);
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 600, // 10 minutes
  };
  response.cookies.set("pf_oauth_state", state, cookieOpts);
  response.cookies.set("pf_oauth_next", nextPath, cookieOpts);
  return response;
}
