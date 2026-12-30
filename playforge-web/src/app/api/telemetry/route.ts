import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/auth";
import { newId, nowIso } from "@/lib/db";
import { getDb } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    const auth = await getCurrentAuth();
    const body = (await request.json()) as {
      eventType?: string;
      gameId?: string;
      metadata?: Record<string, unknown>;
    };

    const allowed = ["game_view", "demo_start", "checkout_start", "purchase_complete", "first_launch"];
    if (!body.eventType || !allowed.includes(body.eventType) || !body.gameId) {
      return NextResponse.json({ error: "Invalid telemetry event" }, { status: 400 });
    }

    const db = getDb();
    await db.prepare(
      `INSERT INTO telemetry_events (id, event_type, user_id, game_id, is_mock, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId(),
      body.eventType,
      auth?.user.id ?? null,
      body.gameId,
      auth?.user.is_mock ?? 0,
      JSON.stringify(body.metadata ?? {}),
      nowIso()
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Telemetry error" }, { status: 500 });
  }
}
