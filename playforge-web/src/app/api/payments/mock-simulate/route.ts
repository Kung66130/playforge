import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { getDb } from "@/lib/seed";
import { POST as handleWebhook, signWebhookPayload } from "../webhook/route";

/**
 * Phase 1 Dev-Only Mock Payment Simulator.
 * Generates a signed webhook payload and routes it through the exact same webhook verifier.
 * Disabled completely when PLAYFORGE_PAYMENT_MODE === 'live'.
 */
export async function POST(request: Request) {
  if (APP_CONFIG.paymentMode !== "mock") {
    return NextResponse.json(
      { error: "Mock simulator is disabled outside mock mode" },
      { status: 403 }
    );
  }

  const guard = await requireAuth();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await request.json()) as {
    orderId?: string;
    scenario?: "succeeded" | "failed" | "cancelled" | "duplicate_succeeded" | "amount_mismatch";
  };

  const db = getDb();
  const order = await db
    .prepare(`SELECT id, buyer_id, total_satang, currency FROM orders WHERE id = ?`)
    .get(body.orderId ?? "") as
    | { id: string; buyer_id: string; total_satang: number; currency: string }
    | undefined;

  if (!order) {
    return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
  }
  if (order.buyer_id !== guard.auth.user.id && guard.auth.user.role !== "admin") {
    return NextResponse.json({ error: "ไม่มีสิทธิ์จำลองผลให้คำสั่งซื้อของบัญชีอื่น" }, { status: 403 });
  }

  const scenario = body.scenario ?? "succeeded";
  const eventType =
    scenario === "failed"
      ? "payment.failed"
      : scenario === "cancelled"
        ? "payment.cancelled"
        : "payment.succeeded";

  const eventId =
    scenario === "duplicate_succeeded"
      ? `mock_evt_dup_${order.id}`
      : `mock_evt_${scenario}_${order.id}_${Date.now()}`;

  const webhookPayload = {
    provider: "mock_psp",
    eventId,
    eventType,
    orderId: order.id,
    amountSatang: scenario === "amount_mismatch" ? order.total_satang + 100 : order.total_satang,
    currency: order.currency,
  };

  const rawBody = JSON.stringify(webhookPayload);
  const sig = signWebhookPayload(rawBody);

  const callWebhook = () =>
    handleWebhook(
      new Request("http://localhost/api/payments/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-playforge-signature": sig,
        },
        body: rawBody,
      })
    );

  if (scenario === "duplicate_succeeded") {
    const first = await callWebhook();
    const firstJson = await first.json();
    const second = await callWebhook();
    const secondJson = await second.json();
    return NextResponse.json({
      scenario,
      firstCall: firstJson,
      secondCall: secondJson,
    });
  }

  const res = await callWebhook();
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
