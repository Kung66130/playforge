import Link from "next/link";
import { notFound } from "next/navigation";
import { GameDetailActions } from "@/components/GameDetailActions";
import { GameReviewsSection } from "@/components/GameReviewsSection";
import { getCurrentAuth } from "@/lib/auth";
import { getActiveEntitlement, getPublishedGameBySlug } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const auth = await getCurrentAuth();
  const game = await getPublishedGameBySlug(slug, {
    allowOwnerOrAdminUserId: auth?.user.id ?? null,
    isAdmin: auth?.user.role === "admin",
  });

  if (!game) {
    notFound();
  }

  const owned = auth ? Boolean(await getActiveEntitlement(auth.user.id, game.id)) : false;

  return (
    <div className="space-y-8">
      <nav aria-label="เส้นทางหน้า" className="flex items-center gap-2 text-xs text-[#A6B0C3]">
        <Link href="/" className="hover:text-[#FF812E]">หน้าร้าน</Link>
        <span>/</span>
        <Link href="/games" className="hover:text-[#FF812E]">ค้นหาเกม</Link>
        <span>/</span>
        <span className="truncate text-[#F5F6F8]">{game.title}</span>
      </nav>

      {game.status !== "published" && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-4 text-sm text-amber-200">
          โหมดดูตัวอย่างสำหรับเจ้าของเกม/ผู้ดูแล — เกมนี้มีสถานะ <strong>{game.status}</strong> และยังไม่แสดงต่อผู้เล่นทั่วไปบนหน้าร้าน
        </div>
      )}

      <GameDetailActions game={game} owned={owned} isAuthenticated={Boolean(auth)} />

      {/* Detailed Metadata Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="pf-card rounded-2xl p-6">
            <h2 className="text-lg font-extrabold text-[#F5F6F8]">เกี่ยวกับเกมนี้</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#D4DBE8]">
              {game.description}
            </p>
            {game.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {game.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/games?q=${encodeURIComponent(tag)}`}
                    className="rounded-md border border-[#2E3442] bg-[#161920] px-2.5 py-1 text-xs text-[#A6B0C3] hover:border-[#FF812E] hover:text-[#F5F6F8]"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="pf-card rounded-2xl p-6">
            <h2 className="text-lg font-extrabold text-[#F5F6F8]">ความโปร่งใสด้านสิทธิ์และการใช้ AI</h2>
            <div className="mt-3 space-y-3 text-sm text-[#D4DBE8]">
              <div className="rounded-xl border border-[#2E3442] bg-[#161920] p-3.5">
                <div className="text-xs font-bold text-[#FF812E]">คำรับรองสิทธิ์การเผยแพร่</div>
                <p className="mt-1 text-xs leading-relaxed">{game.rightsDeclaration}</p>
              </div>
              <div className="rounded-xl border border-[#2E3442] bg-[#161920] p-3.5">
                <div className="text-xs font-bold text-[#FF812E]">การเปิดเผยการใช้ AI (AI Disclosure)</div>
                <p className="mt-1 text-xs leading-relaxed">{game.aiDisclosure}</p>
              </div>
            </div>
          </section>

          <section className="pf-card rounded-2xl p-6">
            <h2 className="text-lg font-extrabold text-[#F5F6F8]">
              เวอร์ชันที่ผ่านการอนุมัติและประวัติการอัปเดต
            </h2>
            <div className="mt-3 space-y-2.5">
              {game.approvedBuildHistory.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E3442] bg-[#161920] p-3.5 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-bold text-[#F5F6F8]">
                      <span>
                        {b.platform === "windows" ? "Windows" : "Web"}{" "}
                        {b.buildType === "demo" ? "(Demo)" : "(Full)"} — v{b.version}
                      </span>
                      {b.isActive && (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                          รุ่นปัจจุบัน
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[#A6B0C3]">{b.changelog || b.fileName}</p>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#7D879B]">
                    <div>{(b.fileSizeBytes / 1024).toFixed(1)} KB</div>
                    <div>SHA256: {b.sha256Hash.slice(0, 12)}…</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <section className="pf-card rounded-2xl p-5 text-xs">
            <h2 className="text-sm font-extrabold text-[#F5F6F8]">ข้อมูลสำคัญ</h2>
            <dl className="mt-3 space-y-2.5">
              <div className="flex justify-between gap-2 border-b border-[#2E3442] pb-2">
                <dt className="text-[#A6B0C3]">ผู้พัฒนา</dt>
                <dd className="text-right font-semibold text-[#F5F6F8]">{game.seller.studioName}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#2E3442] pb-2">
                <dt className="text-[#A6B0C3]">ภาษาที่รองรับ</dt>
                <dd className="text-right font-semibold text-[#F5F6F8]">{game.languages.join(", ")}</dd>
              </div>
              <div className="border-b border-[#2E3442] pb-2">
                <dt className="text-[#A6B0C3]">คำเตือนเนื้อหา</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {game.contentWarnings.length > 0 ? (
                    game.contentWarnings.map((w) => (
                      <span key={w} className="rounded bg-[#161920] px-2 py-0.5 text-[#FDBA74]">
                        {w}
                      </span>
                    ))
                  ) : (
                    <span className="text-[#D4DBE8]">ไม่มีคำเตือนเฉพาะ</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[#A6B0C3]">เงื่อนไขการคืนเงิน</dt>
                <dd className="mt-1 leading-relaxed text-[#D4DBE8]">{game.refundPolicy}</dd>
              </div>
            </dl>
          </section>

          <section className="pf-card rounded-2xl p-5 text-xs">
            <h2 className="text-sm font-extrabold text-[#F5F6F8]">สเปกที่แนะนำ</h2>
            <dl className="mt-3 space-y-2">
              {Object.entries(game.systemRequirements).map(([key, val]) =>
                val ? (
                  <div key={key} className="flex justify-between gap-3 border-b border-[#2E3442] pb-1.5 last:border-0">
                    <dt className="uppercase text-[#A6B0C3]">{key}</dt>
                    <dd className="text-right text-[#F5F6F8]">{val}</dd>
                  </div>
                ) : null
              )}
            </dl>
          </section>
        </div>
      </div>

      <GameReviewsSection gameId={game.id} />
    </div>
  );
}
