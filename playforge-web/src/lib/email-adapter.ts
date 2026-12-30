import nodemailer from "nodemailer";

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendRecoveryEmail(params: {
  to: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ sent: boolean; provider: "smtp" | "disabled" }> {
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
    subject: "Playforge — รหัสกู้บัญชีของคุณ",
    text: [
      "สวัสดีครับ,",
      "",
      `รหัสกู้บัญชี Playforge ของคุณคือ: ${params.code}`,
      `รหัสนี้มีอายุ ${params.expiresMinutes} นาที หากคุณไม่ได้เป็นผู้ร้องขอ สามารถเพิกเฉยอีเมลนี้ได้`,
      "",
      "Playforge Security Team",
    ].join("\n"),
  });

  return { sent: true, provider: "smtp" };
}
