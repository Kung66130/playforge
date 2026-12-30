import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { nowIso, writeAuditLog } from "@/lib/db";
import { sendRecoveryEmail } from "@/lib/email-adapter";
import { getDb } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "request" | "reset";
      email?: string;
      code?: string;
      newPassword?: string;
    };

    const db = getDb();
    const email = (body.email ?? "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "กรุณาระบุอีเมลของบัญชี" }, { status: 400 });
    }

    if (body.action === "reset") {
      const code = (body.code ?? "").trim();
      const newPassword = body.newPassword ?? "";
      if (!code || newPassword.length < 8) {
        return NextResponse.json(
          { error: "กรุณากรอกรหัสกู้บัญชีและรหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร" },
          { status: 400 }
        );
      }

      const user = await db
        .prepare(
          `SELECT id, role, reset_token, reset_token_expires_at FROM profiles WHERE email = ?`
        )
        .get(email) as
        | { id: string; role: string; reset_token: string | null; reset_token_expires_at: string | null }
        | undefined;

      if (
        !user ||
        !user.reset_token ||
        user.reset_token !== code ||
        !user.reset_token_expires_at ||
        new Date(user.reset_token_expires_at).getTime() < Date.now()
      ) {
        return NextResponse.json({ error: "รหัสกู้บัญชีไม่ถูกต้องหรือหมดอายุแล้ว" }, { status: 400 });
      }

      const now = nowIso();
      await db.prepare(
        `UPDATE profiles
         SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL, updated_at = ?
         WHERE id = ?`
      ).run(hashPassword(newPassword), now, user.id);

      // Invalidate old sessions after password reset
      await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);

      await writeAuditLog(db, {
        actorId: user.id,
        actorRole: user.role,
        action: "auth.password_reset",
        targetType: "profile",
        targetId: user.id,
        reason: "รีเซ็ตรหัสผ่านผ่านรหัสกู้บัญชี",
      });

      return NextResponse.json({ ok: true, message: "ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบอีกครั้ง" });
    }

    // Default: request recovery code
    const user = await db.prepare(`SELECT id, role FROM profiles WHERE email = ?`).get(email) as
      | { id: string; role: string }
      | undefined;

    if (!user) {
      // Do not leak account existence in live mode; provide helpful feedback in mock dev mode
      return NextResponse.json({
        ok: true,
        message: "หากอีเมลนี้อยู่ในระบบ ระบบจะสร้างรหัสกู้บัญชีให้เรียบร้อย",
      });
    }

    const code = `PF-${crypto.randomInt(100000, 999999)}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await db.prepare(
      `UPDATE profiles SET reset_token = ?, reset_token_expires_at = ?, updated_at = ? WHERE id = ?`
    ).run(code, expiresAt, nowIso(), user.id);

    // Send real email via SMTP if configured (never expose code in API response on public servers)
    const emailResult = await sendRecoveryEmail({ to: email, code, expiresMinutes: 15 });

    return NextResponse.json({
      ok: true,
      message: emailResult.sent
        ? "ส่งรหัสกู้บัญชีไปยังอีเมลของคุณเรียบร้อยแล้ว (มีอายุ 15 นาที)"
        : APP_CONFIG.allowDevRecoveryCode
          ? "สร้างรหัสกู้บัญชีจำลองสำหรับเครื่องพัฒนาเรียบร้อยแล้ว (มีอายุ 15 นาที)"
          : "หากอีเมลนี้อยู่ในระบบ ระบบจะส่งคำแนะนำการกู้บัญชีผ่านอีเมล (ปิดการแสดงรหัสผ่าน API บนเซิร์ฟเวอร์สาธารณะ)",
      // Strictly restricted to non-Render local development / explicit test opt-in
      mockRecoveryCode: !emailResult.sent && APP_CONFIG.allowDevRecoveryCode ? code : undefined,
      expiresAt,
    });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถดำเนินการกู้บัญชีได้" }, { status: 500 });
  }
}
