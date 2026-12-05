import { and, desc, eq, gte, ilike, inArray, lte, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateReleaseBody,
  CreateReleaseResponse,
  GetReleaseParams,
  GetReleaseResponse,
  ListReleasesQueryParams,
  ListReleasesResponse,
  UpdateReleaseBody,
  UpdateReleaseParams,
  UpdateReleaseResponse,
  UpdateReleaseTracklistBody,
  UpdateReleaseTracklistParams,
  UpdateReleaseTracklistResponse,
} from "@workspace/api-zod";
import {
  creativeAssetsTable,
  db,
  releasesTable,
  releaseTracksTable,
  songsTable,
} from "@workspace/db";
import { toCreativeAsset } from "./shared";

const router: IRouter = Router();

function releaseDto(
  release: typeof releasesTable.$inferSelect,
  creativeAssetCount: number,
  songCount: number,
) {
  return {
    id: release.id,
    title: release.title,
    type: release.type,
    status: release.status,
    releaseDate: release.releaseDate,
    notes: release.notes,
    creativeAssetCount,
    songCount,
    createdAt: release.createdAt.toISOString(),
    updatedAt: release.updatedAt.toISOString(),
  };
}

function validDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const dateValue = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(dateValue.getTime()) &&
    dateValue.toISOString().slice(0, 10) === value
  );
}

router.get("/releases", async (req, res): Promise<void> => {
  const parsed = ListReleasesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { search, type, status, dateFrom, dateTo, sort, page, pageSize } =
    parsed.data;
  if (
    (dateFrom != null && !validDateOnly(dateFrom)) ||
    (dateTo != null && !validDateOnly(dateTo))
  ) {
    res.status(400).json({ error: "Enter release dates as YYYY-MM-DD." });
    return;
  }
  if (dateFrom && dateTo && dateFrom > dateTo) {
    res.status(400).json({ error: "The start date must be on or before the end date." });
    return;
  }

  const filters = [];
  if (search?.trim()) {
    filters.push(ilike(releasesTable.title, `%${search.trim()}%`));
  }
  if (type) filters.push(eq(releasesTable.type, type));
  if (status) filters.push(eq(releasesTable.status, status));
  if (dateFrom) filters.push(gte(releasesTable.releaseDate, dateFrom));
  if (dateTo) filters.push(lte(releasesTable.releaseDate, dateTo));

  const orderBy =
    sort === "title"
      ? [sql`lower(${releasesTable.title}) asc`, sql`${releasesTable.id} asc`]
      : sort === "date_asc"
        ? [
            sql`${releasesTable.releaseDate} asc nulls last`,
            sql`lower(${releasesTable.title}) asc`,
            sql`${releasesTable.id} asc`,
          ]
        : sort === "date_desc"
          ? [
              sql`${releasesTable.releaseDate} desc nulls last`,
              sql`lower(${releasesTable.title}) asc`,
              sql`${releasesTable.id} asc`,
            ]
          : [desc(releasesTable.updatedAt), sql`${releasesTable.id} asc`];

  const [countResult] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(releasesTable)
    .where(filters.length ? and(...filters) : undefined);
  const total = Number(countResult?.total ?? 0);
  const totalPages = Math.ceil(total / pageSize);
  const rows = await db
    .select({
      release: releasesTable,
      creativeAssetCount: sql<number>`count(${creativeAssetsTable.id})`,
      songCount: sql<number>`(
        select count(*)::int
        from ${releaseTracksTable}
        where ${releaseTracksTable.releaseId} = ${releasesTable.id}
      )`,
    })
    .from(releasesTable)
    .leftJoin(
      creativeAssetsTable,
      eq(creativeAssetsTable.releaseId, releasesTable.id),
    )
    .where(filters.length ? and(...filters) : undefined)
    .groupBy(releasesTable.id)
    .orderBy(...orderBy)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  res.json(
    ListReleasesResponse.parse(
      {
        items: rows.map(({ release, creativeAssetCount, songCount }) =>
          releaseDto(release, Number(creativeAssetCount), Number(songCount)),
        ),
        page,
        pageSize,
        total,
        totalPages,
      },
    ),
  );
});

router.post("/releases", async (req, res): Promise<void> => {
  const parsed = CreateReleaseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!parsed.data.title.trim()) {
    res.status(400).json({ error: "Release title cannot be blank." });
    return;
  }
  if (
    parsed.data.releaseDate != null &&
    !validDateOnly(parsed.data.releaseDate)
  ) {
    res.status(400).json({ error: "Enter the release date as YYYY-MM-DD." });
    return;
  }
  const [release] = await db
    .insert(releasesTable)
    .values({
      title: parsed.data.title.trim(),
      type: parsed.data.type,
      status: parsed.data.status ?? "draft",
      releaseDate: parsed.data.releaseDate ?? null,
      notes: parsed.data.notes ?? null,
    })
    .returning();
  res
    .status(201)
    .json(CreateReleaseResponse.parse(releaseDto(release, 0, 0)));
});

router.get("/releases/:releaseId", async (req, res): Promise<void> => {
  const params = GetReleaseParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [release] = await db
    .select()
    .from(releasesTable)
    .where(eq(releasesTable.id, params.data.releaseId))
    .limit(1);
  if (!release) {
    res.status(404).json({ error: "Release not found." });
    return;
  }
  const assets = await db
    .select({
      asset: creativeAssetsTable,
      songTitle: songsTable.title,
      releaseTitle: releasesTable.title,
    })
    .from(creativeAssetsTable)
    .leftJoin(songsTable, eq(creativeAssetsTable.songId, songsTable.id))
    .leftJoin(
      releasesTable,
      eq(creativeAssetsTable.releaseId, releasesTable.id),
    )
    .where(eq(creativeAssetsTable.releaseId, release.id))
    .orderBy(desc(creativeAssetsTable.updatedAt));
  const tracks = await db
    .select({
      position: releaseTracksTable.position,
      songId: songsTable.id,
      songTitle: songsTable.title,
      songStatus: songsTable.status,
    })
    .from(releaseTracksTable)
    .innerJoin(songsTable, eq(releaseTracksTable.songId, songsTable.id))
    .where(eq(releaseTracksTable.releaseId, release.id))
    .orderBy(releaseTracksTable.position);
  res.json(
    GetReleaseResponse.parse({
      release: releaseDto(release, assets.length, tracks.length),
      assets: assets.map(({ asset, songTitle, releaseTitle }) =>
        toCreativeAsset(asset, songTitle, releaseTitle),
      ),
      tracks,
    }),
  );
});

router.put("/releases/:releaseId/tracklist", async (req, res): Promise<void> => {
  const params = UpdateReleaseTracklistParams.safeParse(req.params);
  const parsed = UpdateReleaseTracklistBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { releaseId } = params.data;
  const { songIds } = parsed.data;
  if (new Set(songIds).size !== songIds.length) {
    res.status(400).json({ error: "A song can only appear once in a release." });
    return;
  }
  const [release] = await db
    .select({ id: releasesTable.id })
    .from(releasesTable)
    .where(eq(releasesTable.id, releaseId))
    .limit(1);
  if (!release) {
    res.status(404).json({ error: "Release not found." });
    return;
  }
  const existingSongs = songIds.length
    ? await db
        .select({ id: songsTable.id })
        .from(songsTable)
        .where(inArray(songsTable.id, songIds))
    : [];
  if (existingSongs.length !== songIds.length) {
    res.status(404).json({ error: "One or more songs were not found." });
    return;
  }

  const tracks = await db.transaction(async (tx) => {
    const [lockedRelease] = await tx
      .select({ id: releasesTable.id })
      .from(releasesTable)
      .where(eq(releasesTable.id, releaseId))
      .for("update")
      .limit(1);
    if (!lockedRelease) {
      return null;
    }

    await tx
      .delete(releaseTracksTable)
      .where(eq(releaseTracksTable.releaseId, releaseId));
    if (songIds.length) {
      await tx.insert(releaseTracksTable).values(
        songIds.map((songId, index) => ({
          releaseId,
          songId,
          position: index + 1,
        })),
      );
    }
    await tx
      .update(releasesTable)
      .set({
        updatedAt: sql`greatest(clock_timestamp(), ${releasesTable.updatedAt} + interval '1 millisecond')`,
      })
      .where(eq(releasesTable.id, releaseId));
    return tx
      .select({
        position: releaseTracksTable.position,
        songId: songsTable.id,
        songTitle: songsTable.title,
        songStatus: songsTable.status,
      })
      .from(releaseTracksTable)
      .innerJoin(songsTable, eq(releaseTracksTable.songId, songsTable.id))
      .where(eq(releaseTracksTable.releaseId, releaseId))
      .orderBy(releaseTracksTable.position);
  });
  if (!tracks) {
    res.status(404).json({ error: "Release not found." });
    return;
  }
  res.json(
    UpdateReleaseTracklistResponse.parse({
      releaseId,
      tracks,
    }),
  );
});

router.patch("/releases/:releaseId", async (req, res): Promise<void> => {
  const params = UpdateReleaseParams.safeParse(req.params);
  const parsed = UpdateReleaseBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { expectedUpdatedAt, ...updates } = parsed.data;
  if (updates.title !== undefined && !updates.title.trim()) {
    res.status(400).json({ error: "Release title cannot be blank." });
    return;
  }
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
    return;
  }
  if (
    updates.releaseDate != null &&
    !validDateOnly(updates.releaseDate)
  ) {
    res.status(400).json({ error: "Enter the release date as YYYY-MM-DD." });
    return;
  }
  const [release] = await db
    .update(releasesTable)
    .set({
      ...(updates.title !== undefined
        ? { title: updates.title.trim() }
        : {}),
      ...(updates.type !== undefined ? { type: updates.type } : {}),
      ...(updates.status !== undefined
        ? { status: updates.status }
        : {}),
      ...(updates.releaseDate !== undefined
        ? { releaseDate: updates.releaseDate }
        : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      updatedAt: sql`greatest(clock_timestamp(), ${releasesTable.updatedAt} + interval '1 millisecond')`,
    })
    .where(
      and(
        eq(releasesTable.id, params.data.releaseId),
        sql`date_trunc('milliseconds', ${releasesTable.updatedAt}) = ${new Date(expectedUpdatedAt)}`,
      ),
    )
    .returning();
  if (!release) {
    const [existingRelease] = await db
      .select({ id: releasesTable.id })
      .from(releasesTable)
      .where(eq(releasesTable.id, params.data.releaseId))
      .limit(1);
    if (!existingRelease) {
      res.status(404).json({ error: "Release not found." });
      return;
    }
    res.status(409).json({
      error:
        "This release changed since you opened it. Reload the latest version before saving.",
    });
    return;
  }
  const [counts] = await db
    .select({ count: sql<number>`count(*)` })
    .from(creativeAssetsTable)
    .where(eq(creativeAssetsTable.releaseId, release.id));
  const [trackCounts] = await db
    .select({ count: sql<number>`count(*)` })
    .from(releaseTracksTable)
    .where(eq(releaseTracksTable.releaseId, release.id));
  res.json(
    UpdateReleaseResponse.parse(
      releaseDto(
        release,
        Number(counts?.count ?? 0),
        Number(trackCounts?.count ?? 0),
      ),
    ),
  );
});

export default router;
