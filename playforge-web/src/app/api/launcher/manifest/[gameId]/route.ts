import { NextResponse } from "next/server";
import { getDb } from "@/lib/seed";
import type { BuildRow, GameRow } from "@/lib/types";

/**
 * GET /api/launcher/manifest/[gameId] (Phase 4 — Windows Auto-Update Launcher Spec)
 * Returns an authoritative JSON update manifest for the latest approved Windows build
 * plus previous approved rollback versions and SHA-256 verification metadata.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await context.params;
  const db = getDb();

  const game = await db
    .prepare(
      `SELECT * FROM games WHERE (id = ? OR slug = ? OR game_code = ?) AND status = 'published'`
    )
    .get(gameId, gameId, gameId) as GameRow | undefined;

  if (!game) {
    return NextResponse.json({ error: "ไม่พบเกมสำหรับออก Update Manifest" }, { status: 404 });
  }

  const winBuilds = await db
    .prepare(
      `SELECT * FROM builds
       WHERE game_id = ? AND platform = 'windows' AND build_type = 'full'
         AND review_status = 'approved' AND scan_status = 'clean' AND storage_zone = 'published'
       ORDER BY is_active DESC, created_at DESC`
    )
    .all(game.id) as BuildRow[];

  const latest = winBuilds.find((b) => b.is_active === 1) ?? winBuilds[0] ?? null;

  return NextResponse.json({
    manifestVersion: "1.0",
    channel: "stable",
    game: {
      id: game.id,
      gameCode: game.game_code,
      slug: game.slug,
      title: game.title,
    },
    latestWindowsBuild: latest
      ? {
          buildId: latest.id,
          version: latest.version,
          fileName: latest.file_name,
          fileSizeBytes: latest.file_size_bytes,
          sha256: latest.sha256_hash,
          changelog: latest.changelog,
          publishedAt: latest.reviewed_at ?? latest.created_at,
          accessEndpoint: `/api/builds/${latest.id}/access`,
        }
      : null,
    rollbackCandidates: winBuilds
      .filter((b) => !latest || b.id !== latest.id)
      .map((b) => ({
        buildId: b.id,
        version: b.version,
        fileName: b.file_name,
        fileSizeBytes: b.file_size_bytes,
        sha256: b.sha256_hash,
        changelog: b.changelog,
      })),
  });
}
