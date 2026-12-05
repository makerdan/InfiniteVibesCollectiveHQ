import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  CreateCreativeAssetBody,
  CreateCreativeAssetResponse,
  ListCreativeAssetsQueryParams,
  ListCreativeAssetsResponse,
  UpdateCreativeAssetBody,
  UpdateCreativeAssetParams,
  UpdateCreativeAssetResponse,
} from "@workspace/api-zod";
import {
  creativeAssetsTable,
  db,
  releasesTable,
  songsTable,
} from "@workspace/db";
import {
  DriveRequestError,
  getArchiveFile,
} from "../lib/googleDrive";
import { toCreativeAsset } from "./shared";

const router: IRouter = Router();
const GOOGLE_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const IMAGE_TYPES = new Set([
  "song_artwork",
  "album_artwork",
  "cover_art_candidate",
  "press_photo",
]);
const VIDEO_TYPES = new Set([
  "music_video",
  "lyric_video",
  "visualizer",
  "live_video",
  "promo_video",
]);

function parseDriveFileId(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new DriveRequestError("Enter a valid Google Drive file URL.", 400);
  }
  if (
    url.protocol !== "https:" ||
    !GOOGLE_DRIVE_HOSTS.has(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new DriveRequestError(
      "Use a secure Google Drive or Google Docs file link.",
      400,
    );
  }
  const pathId = url.pathname.match(
    /\/(?:file|document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([^/]+)/,
  )?.[1];
  const fileId = pathId ?? url.searchParams.get("id") ?? "";
  if (!/^[A-Za-z0-9_-]{5,250}$/.test(fileId)) {
    throw new DriveRequestError(
      "The Google Drive link does not contain a valid file ID.",
      400,
    );
  }
  return fileId;
}

async function validateLinks(
  songId: number | null | undefined,
  releaseId: number | null | undefined,
): Promise<string | null> {
  if (songId != null) {
    const [song] = await db
      .select({ id: songsTable.id })
      .from(songsTable)
      .where(eq(songsTable.id, songId))
      .limit(1);
    if (!song) return "Song not found.";
  }
  if (releaseId != null) {
    const [release] = await db
      .select({ id: releasesTable.id })
      .from(releasesTable)
      .where(eq(releasesTable.id, releaseId))
      .limit(1);
    if (!release) return "Release not found.";
  }
  return null;
}

function mapDriveError(error: unknown, req: Request, res: Response): void {
  if (error instanceof DriveRequestError) {
    req.log.warn({ err: error }, "Creative asset Drive link was rejected");
    res.status(error.status).json({ error: error.message });
    return;
  }
  req.log.error({ err: error }, "Could not verify creative asset in Drive");
  res.status(502).json({ error: "Google Drive could not verify this file." });
}

router.get("/creative-assets", async (req, res): Promise<void> => {
  const parsed = ListCreativeAssetsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { search, type, status, songId, releaseId, limit = 100 } = parsed.data;
  const filters = [];
  if (type) filters.push(eq(creativeAssetsTable.type, type));
  if (status) filters.push(eq(creativeAssetsTable.status, status));
  if (songId !== undefined) filters.push(eq(creativeAssetsTable.songId, songId));
  if (releaseId !== undefined) {
    filters.push(eq(creativeAssetsTable.releaseId, releaseId));
  }
  if (search?.trim()) {
    const value = `%${search.trim()}%`;
    filters.push(
      or(
        ilike(creativeAssetsTable.title, value),
        ilike(creativeAssetsTable.notes, value),
        ilike(songsTable.title, value),
        ilike(releasesTable.title, value),
      )!,
    );
  }
  const rows = await db
    .select({
      asset: creativeAssetsTable,
      songTitle: songsTable.title,
      releaseTitle: releasesTable.title,
    })
    .from(creativeAssetsTable)
    .leftJoin(songsTable, eq(creativeAssetsTable.songId, songsTable.id))
    .leftJoin(releasesTable, eq(creativeAssetsTable.releaseId, releasesTable.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(creativeAssetsTable.updatedAt))
    .limit(limit);
  res.json(
    ListCreativeAssetsResponse.parse(
      rows.map(({ asset, songTitle, releaseTitle }) =>
        toCreativeAsset(asset, songTitle, releaseTitle),
      ),
    ),
  );
});

router.post("/creative-assets", async (req, res): Promise<void> => {
  const parsed = CreateCreativeAssetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!parsed.data.title.trim()) {
    res.status(400).json({ error: "Creative asset title cannot be blank." });
    return;
  }
  const linkError = await validateLinks(
    parsed.data.songId,
    parsed.data.releaseId,
  );
  if (linkError) {
    res.status(400).json({ error: linkError });
    return;
  }

  let file: Awaited<ReturnType<typeof getArchiveFile>>;
  try {
    file = await getArchiveFile(parseDriveFileId(parsed.data.driveUrl));
  } catch (error) {
    mapDriveError(error, req, res);
    return;
  }
  if (
    IMAGE_TYPES.has(parsed.data.type) &&
    !file.mimeType.startsWith("image/")
  ) {
    res.status(400).json({ error: "Artwork and photo records need an image file." });
    return;
  }
  if (
    VIDEO_TYPES.has(parsed.data.type) &&
    !file.mimeType.startsWith("video/")
  ) {
    res.status(400).json({ error: "Video records need a video file." });
    return;
  }

  const fileSize = file.size === undefined ? null : Number(file.size);
  if (
    fileSize !== null &&
    (!Number.isSafeInteger(fileSize) || fileSize < 0)
  ) {
    req.log.error({ driveFileId: file.id }, "Google Drive returned an invalid file size");
    res.status(502).json({ error: "Google Drive returned invalid file metadata." });
    return;
  }
  const [asset] = await db
    .insert(creativeAssetsTable)
    .values({
      title: parsed.data.title.trim(),
      type: parsed.data.type,
      status: "working",
      driveUrl:
        file.webViewLink ??
        `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`,
      driveFileId: file.id,
      mimeType: file.mimeType,
      sizeBytes: fileSize,
      songId: parsed.data.songId ?? null,
      releaseId: parsed.data.releaseId ?? null,
      notes: parsed.data.notes ?? null,
    })
    .onConflictDoNothing({ target: creativeAssetsTable.driveFileId })
    .returning();
  if (!asset) {
    res.status(409).json({ error: "This Drive file is already in the creative library." });
    return;
  }
  const [song] = asset.songId
    ? await db
        .select({ title: songsTable.title })
        .from(songsTable)
        .where(eq(songsTable.id, asset.songId))
        .limit(1)
    : [];
  const [release] = asset.releaseId
    ? await db
        .select({ title: releasesTable.title })
        .from(releasesTable)
        .where(eq(releasesTable.id, asset.releaseId))
        .limit(1)
    : [];
  res
    .status(201)
    .json(
      CreateCreativeAssetResponse.parse(
        toCreativeAsset(asset, song?.title ?? null, release?.title ?? null),
      ),
    );
});

router.patch("/creative-assets/:assetId", async (req, res): Promise<void> => {
  const params = UpdateCreativeAssetParams.safeParse(req.params);
  const parsed = UpdateCreativeAssetBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.title !== undefined && !parsed.data.title.trim()) {
    res.status(400).json({ error: "Creative asset title cannot be blank." });
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: "Provide at least one field to update." });
    return;
  }
  const linkError = await validateLinks(
    parsed.data.songId,
    parsed.data.releaseId,
  );
  if (linkError) {
    res.status(400).json({ error: linkError });
    return;
  }
  const [existing] = await db
    .select()
    .from(creativeAssetsTable)
    .where(eq(creativeAssetsTable.id, params.data.assetId))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Creative asset not found." });
    return;
  }
  const nextType = parsed.data.type ?? existing.type;
  if (IMAGE_TYPES.has(nextType) && !existing.mimeType.startsWith("image/")) {
    res.status(400).json({ error: "Artwork and photo records need an image file." });
    return;
  }
  if (VIDEO_TYPES.has(nextType) && !existing.mimeType.startsWith("video/")) {
    res.status(400).json({ error: "Video records need a video file." });
    return;
  }
  const [asset] = await db
    .update(creativeAssetsTable)
    .set({
      ...(parsed.data.title !== undefined
        ? { title: parsed.data.title.trim() }
        : {}),
      ...(parsed.data.type !== undefined ? { type: parsed.data.type } : {}),
      ...(parsed.data.status !== undefined
        ? { status: parsed.data.status }
        : {}),
      ...(parsed.data.songId !== undefined
        ? { songId: parsed.data.songId }
        : {}),
      ...(parsed.data.releaseId !== undefined
        ? { releaseId: parsed.data.releaseId }
        : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(creativeAssetsTable.id, params.data.assetId))
    .returning();
  if (!asset) {
    res.status(404).json({ error: "Creative asset not found." });
    return;
  }
  const [song] = asset.songId
    ? await db
        .select({ title: songsTable.title })
        .from(songsTable)
        .where(eq(songsTable.id, asset.songId))
        .limit(1)
    : [];
  const [release] = asset.releaseId
    ? await db
        .select({ title: releasesTable.title })
        .from(releasesTable)
        .where(eq(releasesTable.id, asset.releaseId))
        .limit(1)
    : [];
  res.json(
    UpdateCreativeAssetResponse.parse(
      toCreativeAsset(asset, song?.title ?? null, release?.title ?? null),
    ),
  );
});

export default router;
