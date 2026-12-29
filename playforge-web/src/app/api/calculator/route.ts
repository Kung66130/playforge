import { NextResponse } from "next/server";
import { calculateOwnerEconomics, type OwnerCalculatorInput } from "@/lib/money";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as OwnerCalculatorInput;
    const result = calculateOwnerEconomics(body);
    return NextResponse.json({ result });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถคำนวณสมมติฐานได้" }, { status: 400 });
  }
}
