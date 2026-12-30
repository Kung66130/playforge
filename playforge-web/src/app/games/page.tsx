import Link from "next/link";
import { CatalogFiltersBar } from "@/components/CatalogFiltersBar";
import { GameCard } from "@/components/GameCard";
import { listAllCategories, listPublishedGames } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function GamesCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const category = typeof sp.category === "string" ? sp.category : "all";
  const platform =
    sp.platform === "windows" || sp.platform === "web" ? sp.platform : "all";
  const demo = sp.demo === "1" || sp.demo === "true";
  const maxPrice = typeof sp.maxPrice === "string" ? sp.maxPrice : "";
  const sort =
    sp.sort === "price_asc" || sp.sort === "price_desc" ? sp.sort : "newest";

  const games = await listPublishedGames({
    q,
    category,
    platform,
    demoOnly: demo,
    maxPriceBaht: maxPrice && !Number.isNaN(Number(maxPrice)) ? Number(maxPrice) : undefined,
    sort,
  });
  const categories = await listAllCategories();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F5F6F8]">ค้นหาและเลือกดูเกมทั้งหมด</h1>
          <p className="mt-1 text-sm text-[#A6B0C3]">
            กรองตามหมวดหมู่ ราคา แพลตฟอร์ม Windows/เว็บ และเดโม ตัวกรองจะถูกบันทึกไว้ใน URL เพื่อให้แชร์ลิงก์ได้ทันที
          </p>
        </div>
        <span className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3 py-1.5 text-xs font-semibold text-[#D4DBE8]">
          พบทั้งหมด {games.length} เกม
        </span>
      </div>

      <CatalogFiltersBar
        categories={categories}
        initial={{ q, category, platform, demo, maxPrice, sort }}
      />

      {games.length === 0 ? (
        <div className="pf-card flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
          <p className="text-lg font-bold text-[#F5F6F8]">ไม่พบเกมที่ตรงกับเงื่อนไขการค้นหา</p>
          <p className="mt-2 max-w-md text-sm text-[#A6B0C3]">
            ลองปรับคำค้นหา เพิ่มช่วงราคา หรือล้างตัวกรองทั้งหมดเพื่อกลับมาดูแค็ตตาล็อกเกมที่เผยแพร่แล้ว
          </p>
          <Link
            href="/games"
            className="pf-btn-primary mt-5 rounded-xl px-5 py-2.5 text-sm"
          >
            ล้างตัวกรองทั้งหมด
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  );
}
