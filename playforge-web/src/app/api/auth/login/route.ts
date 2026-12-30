import { NextResponse } from "next/server";
import { buildSessionCookieOptions, createSession, verifyPassword } from "@/lib/auth";
import { getDb } from "@/lib/seed";
import type { ProfileRow } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" }, { status: 400 });
    }

    const db = getDb();
    const user = await db
      .prepare(`SELECT id, email, password_hash, display_name, role, is_mock, created_at FROM profiles WHERE email = ?`)
      .get(email) as (ProfileRow & { password_hash: string }) | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });
    }

    const seller = await db.prepare(`SELECT * FROM sellers WHERE user_id = ?`).get(user.id) ?? null;
    const session = await createSession(user.id);
    const cookieOpts = buildSessionCookieOptions(session.expiresAt);

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role: user.role,
        is_mock: user.is_mock,
      },
      seller,
    });
    response.cookies.set(cookieOpts.name, session.token, cookieOpts);
    return response;
  } catch {
    return NextResponse.json({ error: "เกิดข้อผิดพลาดระหว่างเข้าสู่ระบบ" }, { status: 500 });
  }
}
