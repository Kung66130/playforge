import nodemailer from "nodemailer";

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function isEmailConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ sent: boolean; provider: "resend" | "smtp" | "disabled"; error?: string }> {
  if (isResendConfigured()) {
    const from = process.env.RESEND_FROM || process.env.SMTP_FROM || "Playforge <onboarding@resend.dev>";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        ...(params.html ? { html: params.html } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Resend email error:", response.status, detail.slice(0, 300));
      return { sent: false, provider: "resend", error: `Resend HTTP ${response.status}` };
    }
    return { sent: true, provider: "resend" };
  }

  if (!isSmtpConfigured()) {
    return { sent: false, provider: "disabled" };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const from = process.env.SMTP_FROM || process.env.SMTP_USER!;
  await transporter.sendMail({
    from,
    to: params.to,
    subject: params.subject,
    text: params.text,
    ...(params.html ? { html: params.html } : {}),
  });

  return { sent: true, provider: "smtp" };
}

export async function sendRecoveryEmail(params: {
  to: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ sent: boolean; provider: "resend" | "smtp" | "disabled"; error?: string }> {
  const subject = "Playforge — รหัสกู้บัญชีของคุณ";
  const text = [
    "สวัสดีครับ,",
    "",
    `รหัสกู้บัญชี Playforge ของคุณคือ: ${params.code}`,
    `รหัสนี้มีอายุ ${params.expiresMinutes} นาที หากคุณไม่ได้เป็นผู้ร้องขอ สามารถเพิกเฉยอีเมลนี้ได้`,
    "",
    "Playforge Security Team",
  ].join("\n");

  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#111318;color:#f5f6f8;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#fb923c;">Playforge</h2>
      <p style="margin:0 0 16px;">รหัสกู้บัญชีของคุณคือ:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:4px;padding:16px;text-align:center;background:#1c202a;border-radius:8px;color:#ffffff;">
        ${params.code}
      </div>
      <p style="margin:16px 0 0;font-size:13px;color:#a1a1aa;">
        รหัสนี้มีอายุ ${params.expiresMinutes} นาที หากคุณไม่ได้เป็นผู้ร้องขอ สามารถเพิกเฉยอีเมลนี้ได้
      </p>
    </div>
  `.trim();

  return sendEmail({ to: params.to, subject, text, html });
}
