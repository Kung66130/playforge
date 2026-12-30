import { NextResponse } from "next/server";
import { deleteSession, getSessionCookieToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST() {
  const token = await getSessionCookieToken();
  if (token) {
    await deleteSession(token);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return response;
}
