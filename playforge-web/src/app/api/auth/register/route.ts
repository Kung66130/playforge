import { NextResponse } from "next/server";
import { buildSessionCookieOptions, createSession, hashPassword } from "@/lib/auth";
import { newId, nowIso, writeAuditLog } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      displayName?: string;
      isMock?: boolean;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const displayName = (body.displayName ?? "").trim();

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "กรุณากรอกอีเมลให้ถูกต้อง" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร" },
        { status: 400 }
      );
    }
    if (displayName.length < 2) {
      return NextResponse.json({ error: "กรุณากรอกชื่อแสดงผลอย่างน้อย 2 ตัวอักษร" }, { status: 400 });
    }

    const db = getDb();
    const existing = await db.prepare(`SELECT id FROM profiles WHERE email = ?`).get(email);
    if (existing) {
      return NextResponse.json({ error: "อีเมลนี้ถูกใช้งานแล้ว" }, { status: 409 });
    }

    const userId = newId();
    const now = nowIso();
    // Always register as 'player'; role escalation from client input is forbidden.
    const isMock = body.isMock === true ? 1 : 0;

    await db.prepare(
      `INSERT INTO profiles (id, email, password_hash, display_name, role, is_mock, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'player', ?, ?, ?)`
    ).run(userId, email, hashPassword(password), displayName, isMock, now, now);

    await writeAuditLog(db, {
      actorId: userId,
      actorRole: "player",
      action: "auth.register",
      targetType: "profile",
      targetId: userId,
      reason: isMock ? "สมัครสมาชิก (บัญชีจำลอง)" : "สมัครสมาชิกใหม่ (บัญชีทดสอบจริง)",
    });

    const session = await createSession(userId);
    const response = NextResponse.json(
      {
        user: {
          id: userId,
          email,
          display_name: displayName,
          role: "player",
          is_mock: isMock,
        },
      },
      { status: 201 }
    );
    response.cookies.set(session.token ? buildSessionCookieOptions(session.expiresAt).name : "pf_session", session.token, buildSessionCookieOptions(session.expiresAt));
    return response;
  } catch {
    return NextResponse.json({ error: "ไม่สามารถสมัครสมาชิกได้ในขณะนี้" }, { status: 500 });
  }
}
