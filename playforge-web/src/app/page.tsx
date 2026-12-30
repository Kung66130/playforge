import Link from "next/link";
import { PlayIcon, WebIcon, WindowsIcon } from "@/components/BrandLogo";
import { GameCard } from "@/components/GameCard";
import { formatBaht } from "@/lib/money";
import { listAllCategories, listPublishedGames } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const games = await listPublishedGames({ sort: "newest" });
  const categories = await listAllCategories();
  const featured = games.find((g) => g.featured) ?? games[0] ?? null;

  return (
    <div className="space-y-10">
      {/* Hero Featured Game */}
      {featured && (
        <section
          aria-label="เกมเด่นแนะนำ"
          className="pf-card overflow-hidden rounded-2xl border-[#3A4254]"
        >
          <div className="grid items-stretch lg:grid-cols-12">
            <div className="flex items-center justify-center bg-[#0D0F14] lg:col-span-7">
              <img
                src={featured.coverImageUrl}
                alt={`ภาพปกเกมเด่น ${featured.title}`}
                className="aspect-video w-full object-contain"
              />
            </div>

            <div className="flex flex-col justify-between p-6 lg:col-span-5">
              <div>
                <div className="mb-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#FF812E] px-3 py-1 text-xs font-extrabold text-[#111318]">
                    เกมเด่นประจำสัปดาห์
                  </span>
                  <span className="rounded-full border border-[#FF812E]/40 bg-[#111318] px-3 py-1 text-xs font-semibold text-[#FDBA74]">
                    ข้อมูลจำลอง #{featured.gameCode}
                  </span>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#FF812E]">
                  {featured.category} • {featured.seller.studioName}
                </p>
                <h1 className="mt-2 text-2xl font-extrabold leading-tight text-[#F5F6F8] sm:text-3xl">
                  {featured.title}
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#C7D0E0]">
                  {featured.description}
                </p>

                <div className="mt-4 rounded-xl border border-[#2E3442] bg-[#161920] p-3 text-xs text-[#D4DBE8]">
                  <span className="font-bold text-[#FF812E]">สิทธิ์ที่ได้รับต่อ 1 การซื้อ: </span>
                  {featured.platformCoverageNote}
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  {featured.platforms.hasWindows && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#353D4F] bg-[#161920] px-2.5 py-1 text-[#F5F6F8]">
                      <WindowsIcon className="h-3.5 w-3.5 text-[#60A5FA]" />
                      Windows (ดาวน์โหลด v{featured.activeBuilds.windowsFull?.version})
                    </span>
                  )}
                  {featured.platforms.hasWebFull && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#353D4F] bg-[#161920] px-2.5 py-1 text-[#F5F6F8]">
                      <WebIcon className="h-3.5 w-3.5 text-[#38BDF8]" />
                      เกมเว็บเต็มรูปแบบ
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 border-t border-[#2E3442] pt-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-[#A6B0C3]">ราคาจำหน่าย (บาท)</span>
                  <span className="text-2xl font-extrabold text-[#F5F6F8]">
                    {formatBaht(featured.priceSatang)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {featured.activeBuilds.webDemo && (
                    <Link
                      href={`/play/${featured.activeBuilds.webDemo.id}`}
                      className="pf-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
                    >
                      <PlayIcon className="h-4 w-4" />
                      ทดลองเล่นเดโมทันที
                    </Link>
                  )}
                  <Link
                    href={`/games/${featured.slug}`}
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-[#3E475B] bg-[#161920] px-4 py-3 text-sm font-bold text-[#F5F6F8] hover:border-[#FF812E] hover:text-[#FF812E]"
                  >
                    ดูรายละเอียดเกม
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Quick Filter Chips */}
      <section aria-label="หมวดหมู่และทางลัด">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-[#F5F6F8]">สำรวจตามหมวดหมู่และแพลตฟอร์ม</h2>
          <Link href="/games" className="text-xs font-semibold text-[#FF812E] hover:underline">
            ดูแค็ตตาล็อกทั้งหมด →
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/games?demo=1"
            className="rounded-lg border border-[#FF812E]/50 bg-[#2A1D12] px-3.5 py-2 text-xs font-bold text-[#FFB27A] hover:bg-[#FF812E] hover:text-[#111318]"
          >
            มีเดโมเล่นฟรีทันที
          </Link>
          <Link
            href="/games?platform=web"
            className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3.5 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
          >
            เล่นผ่านเบราว์เซอร์ (Web)
          </Link>
          <Link
            href="/games?platform=windows"
            className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3.5 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
          >
            ดาวน์โหลดลง Windows
          </Link>
          <Link
            href="/games?maxPrice=150"
            className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3.5 py-2 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E]"
          >
            ราคาไม่เกิน ฿150
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat}
              href={`/games?category=${encodeURIComponent(cat)}`}
              className="rounded-lg border border-[#2E3442] bg-[#20242C] px-3.5 py-2 text-xs font-semibold text-[#D4DBE8] hover:border-[#FF812E] hover:text-[#F5F6F8]"
            >
              {cat}
            </Link>
          ))}
        </div>
      </section>

      {/* New Releases Grid */}
      <section aria-label="เกมออกใหม่ทั้งหมด">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-[#F5F6F8]">เกมออกใหม่ (ข้อมูลตัวอย่างภาษาไทย)</h2>
            <p className="mt-1 text-xs text-[#A6B0C3]">
              ทุกเกมด้านล่างเป็นข้อมูลจำลองสำหรับทดสอบ Phase 1 รองรับทั้งทดลองเล่นเดโมและซื้อจำลอง
            </p>
          </div>
          <Link
            href="/games?sort=newest"
            className="text-xs font-semibold text-[#FF812E] hover:underline"
          >
            กรองและเรียงลำดับทั้งหมด →
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      </section>

      {/* Platform Guarantees */}
      <section
        aria-label="มาตรฐานร้านเกม Playforge"
        className="grid gap-4 md:grid-cols-3"
      >
        <div className="pf-card rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#FF812E]">1. ตรวจสิทธิ์และสแกนทุกเวอร์ชัน</h3>
          <p className="mt-2 text-xs leading-relaxed text-[#A6B0C3]">
            ไฟล์ทุกอัปเดตถูกเก็บแยกในพื้นที่กักกัน (Quarantine) ตรวจขนาด ชนิดไฟล์ SHA-256 และผลสแกน
            ต้องผ่านผู้ดูแลอนุมัติก่อนจึงเผยแพร่ให้ผู้เล่นเข้าถึงได้
          </p>
        </div>
        <div className="pf-card rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#FF812E]">2. ลองเดโมเว็บได้ทันทีแบบแยก Sandbox</h3>
          <p className="mt-2 text-xs leading-relaxed text-[#A6B0C3]">
            เกมเว็บรันในพื้นที่ Sandbox แยก Origin ออกจากร้านค้า ป้องกันไม่ให้โค้ดเกมเข้าถึงคุกกี้บัญชีผู้ใช้
            ลองเล่นก่อนซื้อได้มั่นใจ
          </p>
        </div>
        <div className="pf-card rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#FF812E]">3. เปิดกว้างสำหรับนักพัฒนาไทย</h3>
          <p className="mt-2 text-xs leading-relaxed text-[#A6B0C3]">
            รองรับทั้งสตูดิโออิสระและเกมที่ใช้เครื่องมือ AI โดยเปิดเผยข้อมูลสิทธิ์อย่างโปร่งใส
            พร้อมระบบรายงานยอดขายและรอบจ่ายที่ตรวจสอบย้อนกลับได้ถึงทุกรายการ
          </p>
        </div>
      </section>
    </div>
  );
}
