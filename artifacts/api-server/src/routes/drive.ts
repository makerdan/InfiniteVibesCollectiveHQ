import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, isNull, sql } from "drizzle-orm";
import {
  AssignDriveAssetBody,
  AssignDriveAssetParams,
  AssignDriveAssetResponse,
  FindDriveFoldersQueryParams,
  FindDriveFoldersResponse,
  ImportDriveGroupBody,
  ImportDriveGroupParams,
  ImportDriveGroupResponse,
  IndexDriveFolderBody,
  IndexDriveFolderResponse,
  IndexCoverArtFolderBody,
  IndexCoverArtFolderResponse,
  ListDriveAssetsQueryParams,
  ListDriveAssetsResponse,
  ListDriveGroupsResponse,
} from "@workspace/api-zod";
import {
  creativeAssetsTable,
  db,
  driveAssetsTable,
  driveIndexRunsTable,
  songsTable,
} from "@workspace/db";
import { toDriveAsset } from "./shared";
import { buildDriveGroupingSuggestions } from "../lib/driveGrouping";
import { prepareCoverArtCandidates } from "../lib/coverArtIndex";
import {
  COVER_ART_FOLDER_NAME,
  DRIVE_FOLDER_MIME,
  DriveRequestError,
  FINAL_MUSIC_FOLDER_NAME,
  ROOT_FOLDER_NAME,
  TRACKS_FOLDER_NAME,
  driveGet,
  driveQuery,
  getApprovedCoverArtFolder,
  findApprovedFinalMusicFolders,
  type DriveFilesResponse,
  type GoogleDriveFile,
} from "../lib/googleDrive";

const router: IRouter = Router();
const MAX_INDEXED_FILES = 25_000;
const MAX_VISITED_FOLDERS = 1_500;

function classifyKind(mimeType: string): string {
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("application/vnd.google-apps.document")) {
    return "document";
  }
  if (mimeType.startsWith("application/pdf")) return "document";
  return "other";
}

async function listChildren(parentId: string): Promise<GoogleDriveFile[]> {
  const files: GoogleDriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${driveQuery(parentId)}' in parents and trashed = false`,
      pageSize: "1000",
      fields:
        "nextPageToken,files(id,name,mimeType,size,parents,webViewLink,modifiedTime)",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await driveGet<DriveFilesResponse>(
      `/drive/v3/files?${params.toString()}`,
    );
    files.push(...(page.files ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

type FolderWork = { id: string; path: string };

async function walkFolder(rootId: string, rootName: string) {
  const queue: FolderWork[] = [{ id: rootId, path: rootName }];
  const seenFolders = new Set<string>();
  const files = new Map<string, { file: GoogleDriveFile; folderPath: string }>();
  let nextWork = 0;

  async function worker(): Promise<void> {
    while (nextWork < queue.length) {
      const work = queue[nextWork++];
      if (!work || seenFolders.has(work.id)) continue;
      seenFolders.add(work.id);
      if (seenFolders.size > MAX_VISITED_FOLDERS) {
        throw new DriveRequestError(
          `The selected folder contains more than ${MAX_VISITED_FOLDERS} folders; index a smaller folder.`,
          413,
        );
      }
      const children = await listChildren(work.id);
      for (const file of children) {
        if (file.mimeType === DRIVE_FOLDER_MIME) {
          if (!seenFolders.has(file.id)) {
            queue.push({ id: file.id, path: `${work.path}/${file.name}` });
          }
        } else if (file.mimeType !== "application/vnd.google-apps.shortcut") {
          files.set(file.id, { file, folderPath: work.path });
          if (files.size > MAX_INDEXED_FILES) {
            throw new DriveRequestError(
              `The selected folder contains more than ${MAX_INDEXED_FILES} files; index a smaller folder.`,
              413,
            );
          }
        }
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, () => worker()));
  return { files: [...files.values()], foldersVisited: seenFolders.size };
}

router.get("/drive/folders", async (req, res): Promise<void> => {
  const parsed = FindDriveFoldersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const name = parsed.data.name.trim();
  if (name.toLowerCase() !== FINAL_MUSIC_FOLDER_NAME.toLowerCase()) {
    res.status(400).json({
      error: `Only the "${FINAL_MUSIC_FOLDER_NAME}" folder can be indexed in this stage.`,
    });
    return;
  }
  try {
    const result = await findApprovedFinalMusicFolders();
    const folders = result.map((folder) => ({
      id: folder.id,
      name: folder.name,
      webViewLink:
        folder.webViewLink ||
        `https://drive.google.com/open?id=${encodeURIComponent(folder.id)}`,
      modifiedTime: folder.modifiedTime ?? null,
    }));
    res.json(FindDriveFoldersResponse.parse(folders));
  } catch (error) {
    const status = error instanceof DriveRequestError ? error.status : 502;
    req.log.warn({ err: error }, "Google Drive folder lookup failed");
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : "Google Drive could not be reached.",
    });
  }
});

router.post("/drive/cover-art/index", async (req, res): Promise<void> => {
  const parsed = IndexCoverArtFolderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const folder = await getApprovedCoverArtFolder();
    const { files, foldersVisited } = await walkFolder(folder.id, folder.name);
    const prepared = prepareCoverArtCandidates(
      files.map(({ file }) => file),
    );
    let indexedFiles = 0;
    for (
      let offset = 0;
      offset < prepared.candidates.length;
      offset += 200
    ) {
      const batch = prepared.candidates.slice(offset, offset + 200);
      if (batch.length === 0) continue;
      const inserted = await db
        .insert(creativeAssetsTable)
        .values(batch)
        .onConflictDoNothing({ target: creativeAssetsTable.driveFileId })
        .returning({ id: creativeAssetsTable.id });
      indexedFiles += inserted.length;
    }

    await db.insert(driveIndexRunsTable).values({
      folderId: folder.id,
      folderName: COVER_ART_FOLDER_NAME,
      indexedFiles: prepared.candidates.length,
      foldersVisited,
      totalBytes: prepared.totalBytes,
    });
    const result = IndexCoverArtFolderResponse.parse({
      indexedFiles,
      alreadyPresent: prepared.candidates.length - indexedFiles,
      skippedNonImageFiles: prepared.skippedNonImageFiles,
      foldersVisited,
      totalBytes: prepared.totalBytes,
    });
    req.log.info(
      {
        folderId: folder.id,
        indexedFiles: result.indexedFiles,
        alreadyPresent: result.alreadyPresent,
        skippedNonImageFiles: result.skippedNonImageFiles,
      },
      "Cover-art folder indexed",
    );
    res.json(result);
  } catch (error) {
    const status = error instanceof DriveRequestError ? error.status : 502;
    req.log.error({ err: error }, "Cover-art folder indexing failed");
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : "Google Drive cover-art indexing failed.",
    });
  }
});

router.post("/drive/index", async (req, res): Promise<void> => {
  const parsed = IndexDriveFolderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const [folder, approvedFolders] = await Promise.all([
      driveGet<GoogleDriveFile>(
        `/drive/v3/files/${encodeURIComponent(parsed.data.folderId)}?fields=id,name,mimeType,webViewLink,parents&supportsAllDrives=true`,
      ),
      findApprovedFinalMusicFolders(),
    ]);
    if (
      folder.mimeType !== DRIVE_FOLDER_MIME ||
      folder.name !== FINAL_MUSIC_FOLDER_NAME ||
      !approvedFolders.some((approved) => approved.id === folder.id)
    ) {
      res.status(400).json({
        error: `Select the "${FINAL_MUSIC_FOLDER_NAME}" folder inside "${ROOT_FOLDER_NAME}/${TRACKS_FOLDER_NAME}" to continue.`,
      });
      return;
    }
    const { files, foldersVisited } = await walkFolder(folder.id, folder.name);
    const suggestions = buildDriveGroupingSuggestions(
      files.map(({ file }) => ({ id: file.id, name: file.name })),
    );
    const indexedAt = new Date();
    const rows = files.map(({ file, folderPath }) => {
      const suggestion = suggestions.get(file.id);
      if (!suggestion) {
        throw new DriveRequestError(
          `Could not build a song suggestion for "${file.name}".`,
          500,
        );
      }
      return {
        driveFileId: file.id,
        rootFolderId: folder.id,
        parentFolderId: file.parents?.[0] ?? null,
        folderPath,
        name: file.name,
        mimeType: file.mimeType,
        kind: classifyKind(file.mimeType),
        sizeBytes: Number(file.size ?? 0),
        webViewLink:
          file.webViewLink ||
          `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`,
        modifiedTime: file.modifiedTime ? new Date(file.modifiedTime) : null,
        suggestedTitle: suggestion.suggestedTitle,
        groupKey: suggestion.groupKey,
        indexedAt,
      };
    });

    for (let offset = 0; offset < rows.length; offset += 200) {
      const batch = rows.slice(offset, offset + 200);
      await db
        .insert(driveAssetsTable)
        .values(batch)
        .onConflictDoUpdate({
          target: driveAssetsTable.driveFileId,
          set: {
            rootFolderId: sql`excluded.root_folder_id`,
            parentFolderId: sql`excluded.parent_folder_id`,
            folderPath: sql`excluded.folder_path`,
            name: sql`excluded.name`,
            mimeType: sql`excluded.mime_type`,
            kind: sql`excluded.kind`,
            sizeBytes: sql`excluded.size_bytes`,
            webViewLink: sql`excluded.web_view_link`,
            modifiedTime: sql`excluded.modified_time`,
            suggestedTitle: sql`excluded.suggested_title`,
            groupKey: sql`excluded.group_key`,
            indexedAt: sql`excluded.indexed_at`,
          },
        });
    }

    const counts = rows.reduce(
      (acc, row) => {
        if (row.kind === "audio") acc.audioFiles += 1;
        else if (row.kind === "video") acc.videoFiles += 1;
        else if (row.kind === "image") acc.imageFiles += 1;
        else if (row.kind === "document") acc.documentFiles += 1;
        acc.totalBytes += row.sizeBytes;
        return acc;
      },
      {
        audioFiles: 0,
        videoFiles: 0,
        imageFiles: 0,
        documentFiles: 0,
        totalBytes: 0,
      },
    );
    await db.insert(driveIndexRunsTable).values({
      folderId: folder.id,
      folderName: folder.name,
      indexedFiles: rows.length,
      foldersVisited,
      totalBytes: counts.totalBytes,
    });
    res.json(
      IndexDriveFolderResponse.parse({
        indexedFiles: rows.length,
        foldersVisited,
        ...counts,
      }),
    );
  } catch (error) {
    const status = error instanceof DriveRequestError ? error.status : 502;
    req.log.error({ err: error }, "Google Drive indexing failed");
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : "Google Drive indexing failed.",
    });
  }
});

router.get("/drive/assets", async (req, res): Promise<void> => {
  const parsed = ListDriveAssetsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { search, kind, unassigned, limit = 100 } = parsed.data;
  const filters = [];
  if (kind) filters.push(eq(driveAssetsTable.kind, kind));
  if (unassigned) filters.push(isNull(driveAssetsTable.songId));
  if (search?.trim()) {
    const query = `%${search.trim()}%`;
    filters.push(ilike(driveAssetsTable.name, query));
  }
  const rows = await db
    .select({ asset: driveAssetsTable, songTitle: songsTable.title })
    .from(driveAssetsTable)
    .leftJoin(songsTable, eq(driveAssetsTable.songId, songsTable.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(driveAssetsTable.modifiedTime))
    .limit(limit);
  res.json(
    ListDriveAssetsResponse.parse(
      rows.map(({ asset, songTitle }) => toDriveAsset(asset, songTitle)),
    ),
  );
});

router.get("/drive/groups", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(driveAssetsTable)
    .where(isNull(driveAssetsTable.songId))
    .orderBy(driveAssetsTable.suggestedTitle);
  const groups = new Map<
    string,
    { title: string; files: typeof rows }
  >();
  for (const asset of rows) {
    const current = groups.get(asset.groupKey);
    if (current) current.files.push(asset);
    else {
      groups.set(asset.groupKey, {
        title: asset.suggestedTitle,
        files: [asset],
      });
    }
  }
  const payload = [...groups.entries()]
    .map(([key, group]) => {
      const files = group.files;
      const audioCount = files.filter((file) => file.kind === "audio").length;
      const videoCount = files.filter((file) => file.kind === "video").length;
      const imageCount = files.filter((file) => file.kind === "image").length;
      return {
        key,
        title: group.title,
        fileCount: files.length,
        audioCount,
        videoCount,
        imageCount,
        otherCount: files.length - audioCount - videoCount - imageCount,
        files: files.map((file) => toDriveAsset(file)),
      };
    })
    .sort((a, b) => b.fileCount - a.fileCount || a.title.localeCompare(b.title));
  res.json(ListDriveGroupsResponse.parse(payload));
});

router.post("/drive/groups/:groupKey/import", async (req, res): Promise<void> => {
  const params = ImportDriveGroupParams.safeParse(req.params);
  const parsed = ImportDriveGroupBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${params.data.groupKey}, 0))`,
    );
    const assets = await tx
      .select()
      .from(driveAssetsTable)
      .where(
        and(
          eq(driveAssetsTable.groupKey, params.data.groupKey),
          isNull(driveAssetsTable.songId),
        ),
      )
      .for("update");
    if (assets.length === 0) {
      return null;
    }

    const [existing] = await tx
      .select()
      .from(songsTable)
      .where(sql`lower(${songsTable.title}) = lower(${parsed.data.title.trim()})`)
      .limit(1);
    const song =
      existing ??
      (
        await tx
          .insert(songsTable)
          .values({ title: parsed.data.title.trim(), status: "idea" })
          .returning()
      )[0];
    await tx
      .update(driveAssetsTable)
      .set({ songId: song.id })
      .where(
        and(
          eq(driveAssetsTable.groupKey, params.data.groupKey),
          isNull(driveAssetsTable.songId),
        ),
      );
    const linked = await tx
      .select()
      .from(driveAssetsTable)
      .where(eq(driveAssetsTable.songId, song.id))
      .orderBy(desc(driveAssetsTable.modifiedTime));
    return { song, assets: linked, created: !existing };
  });
  if (!result) {
    res
      .status(409)
      .json({ error: "This suggested group has already been imported." });
    return;
  }

  const songDto = {
    id: result.song.id,
    title: result.song.title,
    status: result.song.status,
    notes: result.song.notes,
    alternateTitle: result.song.alternateTitle,
    genre: result.song.genre,
    mood: result.song.mood,
    language: result.song.language,
    bpm: result.song.bpm,
    musicalKey: result.song.musicalKey,
    explicitFlag: result.song.explicitFlag,
    createdAt: result.song.createdAt.toISOString(),
    updatedAt: result.song.updatedAt.toISOString(),
    assetCount: result.assets.length,
  };
  const response = ImportDriveGroupResponse.parse({
    song: songDto,
    assets: result.assets.map((asset) =>
      toDriveAsset(asset, result.song.title),
    ),
  });
  res.status(result.created ? 201 : 200).json(response);
});

router.patch("/drive/assets/:assetId/song", async (req, res): Promise<void> => {
  const params = AssignDriveAssetParams.safeParse(req.params);
  const parsed = AssignDriveAssetBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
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
  const [asset] = await db
    .update(driveAssetsTable)
    .set({ songId: song.id })
    .where(eq(driveAssetsTable.driveFileId, params.data.assetId))
    .returning();
  if (!asset) {
    res.status(404).json({ error: "Drive asset not found" });
    return;
  }
  res.json(
    AssignDriveAssetResponse.parse(toDriveAsset(asset, song.title)),
  );
});

export default router;
