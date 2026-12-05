import { desc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateReleaseBody,
  CreateReleaseResponse,
  GetReleaseParams,
  GetReleaseResponse,
  ListReleasesResponse,
  UpdateReleaseBody,
  UpdateReleaseParams,
  UpdateReleaseResponse,
} from "@workspace/api-zod";
import {
  creativeAssetsTable,
  db,
  releasesTable,
  songsTable,
} from "@workspace/db";
import { toCreativeAsset } from "./shared";

const router: IRouter = Router();

function releaseDto(
  release: typeof releasesTable.$inferSelect,
  creativeAssetCount: number,
) {
  return {
    id: release.id,
    title: release.title,
    type: release.type,
    status: release.status,
    releaseDate: release.releaseDate,
    notes: release.notes,
    creativeAssetCount,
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

router.get("/releases", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      release: releasesTable,
      creativeAssetCount: sql<number>`count(${creativeAssetsTable.id})`,
    })
    .from(releasesTable)
    .leftJoin(
      creativeAssetsTable,
      eq(creativeAssetsTable.releaseId, releasesTable.id),
    )
    .groupBy(releasesTable.id)
    .orderBy(desc(releasesTable.updatedAt));
  res.json(
    ListReleasesResponse.parse(
      rows.map(({ release, creativeAssetCount }) =>
        releaseDto(release, Number(creativeAssetCount)),
      ),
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
    .json(CreateReleaseResponse.parse(releaseDto(release, 0)));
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
  res.json(
    GetReleaseResponse.parse({
      release: releaseDto(release, assets.length),
      assets: assets.map(({ asset, songTitle, releaseTitle }) =>
        toCreativeAsset(asset, songTitle, releaseTitle),
      ),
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
  if (parsed.data.title !== undefined && !parsed.data.title.trim()) {
    res.status(400).json({ error: "Release title cannot be blank." });
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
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
    .update(releasesTable)
    .set({
      ...(parsed.data.title !== undefined
        ? { title: parsed.data.title.trim() }
        : {}),
      ...(parsed.data.type !== undefined ? { type: parsed.data.type } : {}),
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      ...(parsed.data.releaseDate !== undefined
        ? { releaseDate: parsed.data.releaseDate }
        : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(releasesTable.id, params.data.releaseId))
    .returning();
  if (!release) {
    res.status(404).json({ error: "Release not found." });
    return;
  }
  const [counts] = await db
    .select({ count: sql<number>`count(*)` })
    .from(creativeAssetsTable)
    .where(eq(creativeAssetsTable.releaseId, release.id));
  res.json(
    UpdateReleaseResponse.parse(
      releaseDto(release, Number(counts?.count ?? 0)),
    ),
  );
});

export default router;
