import { Router, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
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
  ListDriveAssetsQueryParams,
  ListDriveAssetsResponse,
  ListDriveGroupsResponse,
} from "@workspace/api-zod";
import {
  db,
  driveAssetsTable,
  driveIndexRunsTable,
  songsTable,
} from "@workspace/db";
import { toDriveAsset } from "./shared";

const router: IRouter = Router();
const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
const ROOT_FOLDER_NAME = "Infinite Vibes Collective";
const TRACKS_FOLDER_NAME = "Tracks (All)";
const FINAL_MUSIC_FOLDER_NAME = "Tracks (All) - WAV Files";
const MAX_INDEXED_FILES = 25_000;
const MAX_VISITED_FOLDERS = 1_500;

type GoogleDriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
  webViewLink?: string;
  modifiedTime?: string;
};

type DriveFilesResponse = {
  files?: GoogleDriveFile[];
  nextPageToken?: string;
};

class DriveRequestError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

async function driveGet<T>(path: string): Promise<T> {
  const response = await new ReplitConnectors().proxy(
    "google-drive",
    path,
    { method: "GET" },
  );
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { error: { message: "Google Drive returned an invalid response." } };
  }
  if (!response.ok) {
    const error = body as { error?: { message?: string } };
    throw new DriveRequestError(
      error.error?.message ?? `Google Drive request failed (${response.status}).`,
      response.status === 401 || response.status === 403 ? 424 : 502,
    );
  }
  return body as T;
}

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

function suggestTitle(fileName: string): string {
  let title = fileName.replace(/\.[^.]+$/, "");
  title = title
    .replace(/^(?:\[[^\]]+\]\s*)+/g, "")
    .replace(/\s*[-_]\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s*$/i, "")
    .replace(/\s*[-_]\s*[0-9a-f]{24,}\s*$/i, "")
    .replace(/\s*[-–—]\s*(?:high|medium|low|ultra\s*hd)\s+quality.*$/i, "")
    .replace(/\s*[-–—]\s*to\s*edit\b.*$/i, "")
    .replace(/\s*\((?:mixea|fenix)\s+mastered\)\s*$/i, "")
    .replace(/\s*\((?:final\s+edit|remastered|remaster|mastered)\)\s*$/i, "")
    .replace(/[_\s]+/g, " ")
    .replace(/\s*[-–—]\s*$/, "")
    .trim();
  return title || fileName.replace(/\.[^.]+$/, "").trim() || "Untitled recording";
}

function groupKey(title: string): string {
  return (
    title
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 180) || "untitled-recording"
  );
}

function driveQuery(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

async function getDriveRootId(): Promise<string> {
  const root = await driveGet<Pick<GoogleDriveFile, "id">>(
    "/drive/v3/files/root?fields=id",
  );
  return root.id;
}

async function listFoldersByName(
  parentId: string,
  name: string,
): Promise<GoogleDriveFile[]> {
  const params = new URLSearchParams({
    q: `'${driveQuery(parentId)}' in parents and name = '${driveQuery(name)}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`,
    pageSize: "100",
    fields: "files(id,name,mimeType,webViewLink,modifiedTime,parents)",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  const result = await driveGet<DriveFilesResponse>(
    `/drive/v3/files?${params.toString()}`,
  );
  return result.files ?? [];
}

async function findApprovedFinalMusicFolders(): Promise<GoogleDriveFile[]> {
  const driveRootId = await getDriveRootId();
  const archiveFolders = await listFoldersByName(
    driveRootId,
    ROOT_FOLDER_NAME,
  );
  const tracksFolders = (
    await Promise.all(
      archiveFolders.map((archive) =>
        listFoldersByName(archive.id, TRACKS_FOLDER_NAME),
      ),
    )
  ).flat();
  return (
    await Promise.all(
      tracksFolders.map((tracks) =>
        listFoldersByName(tracks.id, FINAL_MUSIC_FOLDER_NAME),
      ),
    )
  ).flat();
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
    const indexedAt = new Date();
    const rows = files.map(({ file, folderPath }) => {
      const suggestedTitle = suggestTitle(file.name);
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
        suggestedTitle,
        groupKey: groupKey(suggestedTitle),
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
  const assets = await db
    .select()
    .from(driveAssetsTable)
    .where(
      and(
        eq(driveAssetsTable.groupKey, params.data.groupKey),
        isNull(driveAssetsTable.songId),
      ),
    );
  if (assets.length === 0) {
    res.status(404).json({ error: "This suggested group is no longer available." });
    return;
  }

  const result = await db.transaction(async (tx) => {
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
  const songDto = {
    id: result.song.id,
    title: result.song.title,
    status: result.song.status,
    notes: result.song.notes,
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
