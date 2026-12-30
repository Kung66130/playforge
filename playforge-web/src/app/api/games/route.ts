import { NextResponse } from "next/server";
import { listAllCategories, listPublishedGames } from "@/lib/queries";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const category = searchParams.get("category") ?? undefined;
  const platformParam = searchParams.get("platform");
  const platform =
    platformParam === "windows" || platformParam === "web" ? platformParam : "all";
  const demoOnly = searchParams.get("demo") === "1" || searchParams.get("demo") === "true";
  const maxPriceRaw = searchParams.get("maxPrice");
  const maxPriceBaht = maxPriceRaw && !Number.isNaN(Number(maxPriceRaw)) ? Number(maxPriceRaw) : undefined;
  const sortParam = searchParams.get("sort");
  const sort =
    sortParam === "price_asc" || sortParam === "price_desc" ? sortParam : "newest";

  const games = await listPublishedGames({
    q,
    category,
    platform,
    demoOnly,
    maxPriceBaht,
    sort,
  });

  return NextResponse.json({
    games,
    categories: await listAllCategories(),
    total: games.length,
  });
}
