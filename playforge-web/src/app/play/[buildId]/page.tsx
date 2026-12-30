import Link from "next/link";
import { notFound } from "next/navigation";
import { WebGamePlayerClient } from "@/components/WebGamePlayerClient";
import { formatBaht } from "@/lib/money";
import { getDb } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function PlayBuildPage({
  params,
}: {
  params: Promise<{ buildId: string }>;
}) {
  const { buildId } = await params;
  const db = getDb();
  const row = await db
    .prepare(
      `SELECT b.id, b.version, b.platform, b.build_type, b.review_status, b.scan_status, b.storage_zone,
              g.id as game_id, g.slug as game_slug, g.title as game_title, g.price_satang
       FROM builds b
       JOIN games g ON g.id = b.game_id
       WHERE b.id = ?`
    )
    .get(buildId) as
    | {
        id: string;
        version: string;
        platform: string;
        build_type: "demo" | "full";
        review_status: string;
        scan_status: string;
        storage_zone: string;
        game_id: string;
        game_slug: string;
        game_title: string;
        price_satang: number;
      }
    | undefined;

  if (!row || row.platform !== "web") {
    notFound();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-[#A6B0C3]">
        <Link href="/" className="hover:text-[#FF812E]">หน้าร้าน</Link>
        <span>/</span>
        <Link href={`/games/${row.game_slug}`} className="hover:text-[#FF812E]">{row.game_title}</Link>
        <span>/</span>
        <span className="text-[#F5F6F8]">พื้นที่เล่นเกมเว็บ</span>
      </div>

      <WebGamePlayerClient
        buildId={row.id}
        gameId={row.game_id}
        gameSlug={row.game_slug}
        gameTitle={row.game_title}
        version={row.version}
        buildType={row.build_type}
        priceBahtLabel={formatBaht(row.price_satang)}
      />
    </div>
  );
}
