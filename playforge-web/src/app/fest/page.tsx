import Link from "next/link";
import { PlayIcon } from "@/components/BrandLogo";
import { GameCard } from "@/components/GameCard";
import { formatBaht } from "@/lib/money";
import { listPublishedGames } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function DemoFestPage() {
  const demoGames = await listPublishedGames({ demoOnly: true });
  const promoGames = demoGames.filter((g) => g.discountPct > 0);

  return (
    <div className="space-y-8">
      <section className="pf-card relative overflow-hidden rounded-2xl border-[#FF812E]/50 bg-gradient-to-br from-[#241710] via-[#1B1D24] to-[#111318] p-6 sm:p-10">
        <span className="rounded-full bg-[#FF812E] px-3 py-1 text-xs font-extrabold text-[#111318]">
          PHASE 3 EVENT • PLAYFORGE DEMO FEST
        </span>
        <h1 className="mt-3 text-3xl font-extrabold text-[#F5F6F8] sm:text-4xl">
          เทศกาลทดลองเล่นเกมไทยบนเว็บ (Demo Fest)
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#D4DBE8]">
          ลองเล่นเดโมได้ทันทีในเบราว์เซอร์โดยไม่ต้องติดตั้ง ปลอดภัยใน Sandbox แยกสิทธิ์
          พร้อมโปรโมชันพิเศษช่วงกิจกรรม เพื่อวัดอัตราการเปลี่ยนจากผู้เล่นเดโมเป็นผู้ซื้อก่อนขยายงบโฆษณา
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {demoGames[0]?.activeBuilds.webDemo && (
            <Link
              href={`/play/${demoGames[0].activeBuilds.webDemo.id}`}
              className="pf-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm"
            >
              <PlayIcon className="h-4 w-4" />
              เริ่มเล่นเดโมเกมเด่นทันที
            </Link>
          )}
          <Link
            href="/games?demo=1"
            className="rounded-xl border border-[#3E475B] bg-[#161920] px-5 py-3 text-sm font-bold text-[#F5F6F8] hover:border-[#FF812E]"
          >
            กรองเกมที่มีเดโมทั้งหมด ({demoGames.length})
          </Link>
        </div>
      </section>

      {promoGames.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-[#FF812E]">
            โปรโมชันพิเศษช่วงกิจกรรม ({promoGames.length} เกม)
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {promoGames.map((g) => (
              <div key={g.id} className="pf-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border-[#FF812E]/40 p-5">
                <div>
                  <span className="rounded bg-[#FF812E] px-2 py-0.5 text-xs font-extrabold text-[#111318]">
                    -{g.discountPct}% • {g.promoCode}
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-[#F5F6F8]">{g.title}</h3>
                  <p className="text-xs text-[#A6B0C3]">{g.promoTitle}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#8C96AA] line-through">{formatBaht(g.originalPriceSatang)}</p>
                  <p className="text-2xl font-extrabold text-[#FF812E]">{formatBaht(g.priceSatang)}</p>
                  <Link href={`/games/${g.slug}`} className="mt-1 inline-block text-xs font-bold text-[#F5F6F8] underline hover:text-[#FF812E]">
                    ดูรายละเอียด →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-[#F5F6F8]">
          รวมทุกเกมที่มีเดโมให้ลองเล่นได้ทันที ({demoGames.length} เกม)
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {demoGames.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      </section>
    </div>
  );
}
