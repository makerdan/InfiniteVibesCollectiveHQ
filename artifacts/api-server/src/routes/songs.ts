import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  CreateSongBody,
  CreateSongResponse,
  GetDashboardResponse,
  GetSongParams,
  GetSongResponse,
  ListSongsQueryParams,
  ListSongsResponse,
  UpdateSongBody,
  UpdateSongParams,
  UpdateSongResponse,
} from "@workspace/api-zod";
import {
  db,
  driveAssetsTable,
  releasesTable,
  songsTable,
} from "@workspace/db";
import { toDriveAsset } from "./shared";

const router: IRouter = Router();

function songDto(
  song: typeof songsTable.$inferSelect,
  assetCount: number,
) {
  return {
    id: song.id,
    title: song.title,
    alternateTitle: song.alternateTitle,
    status: song.status,
    notes: song.notes,
    genre: song.genre,
    mood: song.mood,
    language: song.language,
    bpm: song.bpm,
    musicalKey: song.musicalKey,
    explicitFlag: song.explicitFlag,
    createdAt: song.createdAt.toISOString(),
    updatedAt: song.updatedAt.toISOString(),
    assetCount,
  };
}

router.get("/hq/dashboard", async (_req, res): Promise<void> => {
  const [songCounts] = await db
    .select({
      totalSongs: sql<number>`count(*)`,
      inProgressSongs: sql<number>`count(*) filter (where ${songsTable.status} not in ('released', 'approved'))`,
      releasedSongs: sql<number>`count(*) filter (where ${songsTable.status} = 'released')`,
    })
    .from(songsTable);
  const [assetCounts] = await db
    .select({
      indexedFiles: sql<number>`count(*)`,
      unassignedFiles: sql<number>`count(*) filter (where ${driveAssetsTable.songId} is null)`,
      totalDriveBytes: sql<number>`coalesce(sum(${driveAssetsTable.sizeBytes}), 0)`,
    })
    .from(driveAssetsTable);
  const [releaseCounts] = await db
    .select({
      totalReleases: sql<number>`count(*)`,
      draftReleases: sql<number>`count(*) filter (where ${releasesTable.status} = 'draft')`,
      preparingReleases: sql<number>`count(*) filter (where ${releasesTable.status} = 'preparing')`,
      readyReleases: sql<number>`count(*) filter (where ${releasesTable.status} = 'ready')`,
      releasedReleases: sql<number>`count(*) filter (where ${releasesTable.status} = 'released')`,
    })
    .from(releasesTable);
  const upcomingReleases = await db
    .select({
      id: releasesTable.id,
      title: releasesTable.title,
      type: releasesTable.type,
      status: releasesTable.status,
      releaseDate: releasesTable.releaseDate,
    })
    .from(releasesTable)
    .where(
      and(
        sql`${releasesTable.releaseDate} >= CURRENT_DATE`,
        sql`${releasesTable.status} <> 'released'`,
      ),
    )
    .orderBy(releasesTable.releaseDate);
  const recentRows = await db
    .select({ asset: driveAssetsTable, songTitle: songsTable.title })
    .from(driveAssetsTable)
    .leftJoin(songsTable, eq(driveAssetsTable.songId, songsTable.id))
    .orderBy(desc(driveAssetsTable.indexedAt))
    .limit(6);
  const recentAssets = recentRows.map(({ asset, songTitle }) =>
    toDriveAsset(asset, songTitle),
  );
  res.json(
    GetDashboardResponse.parse({
      totalSongs: Number(songCounts?.totalSongs ?? 0),
      inProgressSongs: Number(songCounts?.inProgressSongs ?? 0),
      releasedSongs: Number(songCounts?.releasedSongs ?? 0),
      totalReleases: Number(releaseCounts?.totalReleases ?? 0),
      draftReleases: Number(releaseCounts?.draftReleases ?? 0),
      preparingReleases: Number(releaseCounts?.preparingReleases ?? 0),
      readyReleases: Number(releaseCounts?.readyReleases ?? 0),
      releasedReleases: Number(releaseCounts?.releasedReleases ?? 0),
      indexedFiles: Number(assetCounts?.indexedFiles ?? 0),
      unassignedFiles: Number(assetCounts?.unassignedFiles ?? 0),
      totalDriveBytes: Number(assetCounts?.totalDriveBytes ?? 0),
      recentAssets,
      upcomingReleases,
    }),
  );
});

router.get("/songs", async (req, res): Promise<void> => {
  const parsed = ListSongsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { search, status, limit = 100 } = parsed.data;
  const filters = [];
  if (status) filters.push(eq(songsTable.status, status));
  if (search?.trim()) {
    const query = `%${search.trim()}%`;
    filters.push(
      or(
        ilike(songsTable.title, query),
        ilike(songsTable.alternateTitle, query),
        ilike(songsTable.notes, query),
        ilike(songsTable.genre, query),
      )!,
    );
  }
  const rows = await db
    .select({
      song: songsTable,
      assetCount: sql<number>`count(${driveAssetsTable.id})`,
    })
    .from(songsTable)
    .leftJoin(driveAssetsTable, eq(driveAssetsTable.songId, songsTable.id))
    .where(filters.length ? and(...filters) : undefined)
    .groupBy(songsTable.id)
    .orderBy(desc(songsTable.updatedAt))
    .limit(limit);
  res.json(ListSongsResponse.parse(rows.map(({ song, assetCount }) =>
    songDto(song, Number(assetCount)),
  )));
});

router.post("/songs", async (req, res): Promise<void> => {
  const parsed = CreateSongBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.title !== undefined && !parsed.data.title.trim()) {
    res.status(400).json({ error: "Song title cannot be blank." });
    return;
  }
  const [song] = await db
    .insert(songsTable)
    .values({
      title: parsed.data.title.trim(),
      alternateTitle: parsed.data.alternateTitle?.trim() || null,
      status: parsed.data.status ?? "idea",
      notes: parsed.data.notes ?? null,
      genre: parsed.data.genre?.trim() || null,
      mood: parsed.data.mood?.trim() || null,
      language: parsed.data.language?.trim() || null,
      bpm: parsed.data.bpm ?? null,
      musicalKey: parsed.data.musicalKey?.trim() || null,
      explicitFlag: parsed.data.explicitFlag ?? false,
    })
    .returning();
  const response = songDto(song, 0);
  res.status(201).json(CreateSongResponse.parse(response));
});

router.get("/songs/:songId", async (req, res): Promise<void> => {
  const parsed = GetSongParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [song] = await db
    .select()
    .from(songsTable)
    .where(eq(songsTable.id, parsed.data.songId))
    .limit(1);
  if (!song) {
    res.status(404).json({ error: "Song not found" });
    return;
  }
  const assets = await db
    .select({ asset: driveAssetsTable, songTitle: songsTable.title })
    .from(driveAssetsTable)
    .leftJoin(songsTable, eq(driveAssetsTable.songId, songsTable.id))
    .where(eq(driveAssetsTable.songId, song.id))
    .orderBy(desc(driveAssetsTable.modifiedTime));
  const songData = songDto(song, assets.length);
  res.json(
    GetSongResponse.parse({
      song: songData,
      assets: assets.map(({ asset, songTitle }) =>
        toDriveAsset(asset, songTitle),
      ),
    }),
  );
});

router.patch("/songs/:songId", async (req, res): Promise<void> => {
  const params = GetSongParams.safeParse(req.params);
  const parsed = UpdateSongBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.title !== undefined && !parsed.data.title.trim()) {
    res.status(400).json({ error: "Song title cannot be blank." });
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
    return;
  }
  const [song] = await db
    .update(songsTable)
    .set({
      ...(parsed.data.title !== undefined
        ? { title: parsed.data.title.trim() }
        : {}),
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.alternateTitle !== undefined
        ? { alternateTitle: parsed.data.alternateTitle?.trim() || null }
        : {}),
      ...(parsed.data.genre !== undefined
        ? { genre: parsed.data.genre?.trim() || null }
        : {}),
      ...(parsed.data.mood !== undefined
        ? { mood: parsed.data.mood?.trim() || null }
        : {}),
      ...(parsed.data.language !== undefined
        ? { language: parsed.data.language?.trim() || null }
        : {}),
      ...(parsed.data.bpm !== undefined ? { bpm: parsed.data.bpm } : {}),
      ...(parsed.data.musicalKey !== undefined
        ? { musicalKey: parsed.data.musicalKey?.trim() || null }
        : {}),
      ...(parsed.data.explicitFlag !== undefined
        ? { explicitFlag: parsed.data.explicitFlag }
        : {}),
    })
    .where(eq(songsTable.id, params.data.songId))
    .returning();
  if (!song) {
    res.status(404).json({ error: "Song not found" });
    return;
  }
  const [assetCounts] = await db
    .select({ count: sql<number>`count(*)` })
    .from(driveAssetsTable)
    .where(eq(driveAssetsTable.songId, song.id));
  res.json(
    UpdateSongResponse.parse(songDto(song, Number(assetCounts?.count ?? 0))),
  );
});

export default router;
