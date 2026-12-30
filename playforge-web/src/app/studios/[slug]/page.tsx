import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowStudioButton } from "@/components/FollowStudioButton";
import { GameCard } from "@/components/GameCard";
import { getCurrentAuth } from "@/lib/auth";
import { listPublishedGames } from "@/lib/queries";
import { getDb } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function StudioStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = getDb();
  const seller = (await db
    .prepare(
      `SELECT id, studio_name, slug, bio, created_at FROM sellers WHERE slug = ? AND status = 'approved'`
    )
    .get(slug)) as
    | { id: string; studio_name: string; slug: string; bio: string; created_at: string }
    | undefined;

  if (!seller) {
    notFound();
  }

  const allGames = await listPublishedGames({ sort: "newest" });
  const studioGames = allGames.filter((g) => g.seller.id === seller.id);

  const countRow = (await db
    .prepare(`SELECT COUNT(*) as cnt FROM studio_follows WHERE seller_id = ?`)
    .get(seller.id)) as { cnt: number };

  const auth = await getCurrentAuth();
  const following = auth
    ? Boolean(
        await db
          .prepare(`SELECT id FROM studio_follows WHERE user_id = ? AND seller_id = ?`)
          .get(auth.user.id, seller.id)
      )
    : false;

  return (
    <div className="space-y-8">
      <nav aria-label="เส้นทางหน้า" className="text-xs text-[#A6B0C3]">
        <Link href="/" className="hover:text-[#FF812E]">ร้านค้า</Link>
        <span className="mx-2">/</span>
        <span className="text-[#F5F6F8]">{seller.studio_name}</span>
      </nav>

      <section className="pf-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6">
        <div className="max-w-2xl">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
            สตูดิโอที่ผ่านการตรวจสอบสิทธิ์
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-[#F5F6F8] sm:text-3xl">
            {seller.studio_name}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#C5CDDC]">{seller.bio}</p>
        </div>

        <FollowStudioButton
          slug={seller.slug}
          initialFollowing={following}
          initialFollowers={Number(countRow?.cnt ?? 0)}
          isAuthenticated={Boolean(auth)}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-[#F5F6F8]">
          ผลงานเกมของสตูดิโอ ({studioGames.length} เกม)
        </h2>
        {studioGames.length === 0 ? (
          <div className="pf-card rounded-2xl p-8 text-center text-sm text-[#A6B0C3]">
            ยังไม่มีเกมที่เผยแพร่ในขณะนี้
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {studioGames.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
