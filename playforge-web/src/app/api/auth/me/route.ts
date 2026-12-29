import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/auth";

export async function GET() {
  const auth = await getCurrentAuth();
  if (!auth) {
    return NextResponse.json({ authenticated: false, user: null, seller: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: auth.user,
    seller: auth.seller,
  });
}
