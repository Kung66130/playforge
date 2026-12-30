import Link from "next/link";
import { formatBaht } from "@/lib/money";
import type { PublicGameSummary } from "@/lib/types";
import { PlayIcon, WebIcon, WindowsIcon } from "./BrandLogo";

export function GameCard({ game }: { game: PublicGameSummary }) {
  return (
    <article className="pf-card group flex flex-col overflow-hidden rounded-xl transition-all hover:border-[#FF812E]/70 hover:bg-[#252A34]">
      <Link href={`/games/${game.slug}`} className="relative block aspect-video overflow-hidden bg-[#111318]">
        <img
          src={game.coverImageUrl}
          alt={`ภาพปกเกม ${game.title}`}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <span className="rounded-md bg-[#111318]/90 px-2 py-0.5 text-[11px] font-semibold text-[#F5F6F8] backdrop-blur">
            {game.category}
          </span>
          {game.isMock && (
            <span className="rounded-md bg-[#2A1F14]/90 px-2 py-0.5 text-[11px] font-semibold text-[#FDBA74] border border-[#FF812E]/40">
              ตัวอย่างจำลอง
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <p className="text-xs text-[#A6B0C3]">{game.seller.studioName}</p>
          <Link href={`/games/${game.slug}`} className="mt-1 block">
            <h3 className="line-clamp-1 text-base font-bold text-[#F5F6F8] group-hover:text-[#FF812E]">
              {game.title}
            </h3>
          </Link>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#A6B0C3]">
            {game.tagline}
          </p>
        </div>

        <div className="mt-4 space-y-3">
          {/* Platform Badges */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {game.platforms.hasWindows && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#353D4F] bg-[#161920] px-2 py-0.5 text-[#D4DBE8]">
                <WindowsIcon className="h-3 w-3 text-[#60A5FA]" />
                Windows
              </span>
            )}
            {game.platforms.hasWebFull && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#353D4F] bg-[#161920] px-2 py-0.5 text-[#D4DBE8]">
                <WebIcon className="h-3 w-3 text-[#38BDF8]" />
                เกมเว็บ
              </span>
            )}
            {game.platforms.hasWebDemo && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#FF812E]/40 bg-[#2A1D12] px-2 py-0.5 font-semibold text-[#FFB27A]">
                <PlayIcon className="h-2.5 w-2.5 text-[#FF812E]" />
                มีเดโม
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#2E3442] pt-3">
            {game.originalPriceSatang > 0 && <div className="flex items-baseline gap-2">
              {game.discountPct > 0 && (
                <span className="rounded bg-[#FF812E] px-1.5 py-0.5 text-[10px] font-extrabold text-[#111318]">
                  -{game.discountPct}%
                </span>
              )}
              <span className="text-lg font-extrabold text-[#F5F6F8]">
                {game.originalPriceSatang === 0 ? "ฟรี" : formatBaht(game.priceSatang)}
              </span>
              {game.discountPct > 0 && (
                <span className="text-xs text-[#8C96AA] line-through">
                  {formatBaht(game.originalPriceSatang)}
                </span>
              )}
            </div>}
            <div className="flex items-center gap-2">
              {game.activeBuilds.webDemo && (
                <Link
                  href={`/play/${game.activeBuilds.webDemo.id}`}
                  className="rounded-lg border border-[#3A4356] bg-[#161920] px-2.5 py-1.5 text-xs font-semibold text-[#F5F6F8] hover:border-[#FF812E] hover:text-[#FF812E]"
                >
                  ทดลองเล่น
                </Link>
              )}
              <Link
                href={`/games/${game.slug}`}
                className="pf-btn-primary rounded-lg px-3 py-1.5 text-xs"
              >
                ดูรายละเอียด
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
