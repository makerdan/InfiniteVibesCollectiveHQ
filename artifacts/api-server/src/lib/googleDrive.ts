import { ReplitConnectors } from "@replit/connectors-sdk";

export const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
export const ROOT_FOLDER_NAME = "Infinite Vibes Collective";
export const TRACKS_FOLDER_NAME = "Tracks (All)";
export const FINAL_MUSIC_FOLDER_NAME = "Tracks (All) - WAV Files";
export const COVER_ART_FOLDER_ID = "1joK-T0vh3JVx76KLkCTuGp8qF-tO9i79";
export const COVER_ART_FOLDER_NAME = "Tracks Cover Art";

export type GoogleDriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
  webViewLink?: string;
  modifiedTime?: string;
  trashed?: boolean;
  capabilities?: { canDownload?: boolean };
};

export type DriveFilesResponse = {
  files?: GoogleDriveFile[];
  nextPageToken?: string;
};

export class DriveRequestError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export async function driveGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await new ReplitConnectors().proxy("google-drive", path, {
    method: "GET",
    signal,
  });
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
      error.error?.message ??
        `Google Drive request failed (${response.status}).`,
      response.status === 401 || response.status === 403 ? 424 : 502,
    );
  }
  return body as T;
}

export function driveQuery(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

export async function getDriveRootId(signal?: AbortSignal): Promise<string> {
  const root = await driveGet<Pick<GoogleDriveFile, "id">>(
    "/drive/v3/files/root?fields=id", signal,
  );
  return root.id;
}

export async function listFoldersByName(
  parentId: string,
  name: string,
  signal?: AbortSignal,
): Promise<GoogleDriveFile[]> {
  const params = new URLSearchParams({
    q: `'${driveQuery(parentId)}' in parents and name = '${driveQuery(name)}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`,
    pageSize: "100",
    fields: "files(id,name,mimeType,webViewLink,modifiedTime,parents)",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  const result = await driveGet<DriveFilesResponse>(
    `/drive/v3/files?${params.toString()}`, signal,
  );
  return result.files ?? [];
}

export async function findApprovedArchiveFolders(signal?: AbortSignal): Promise<GoogleDriveFile[]> {
  const rootId = await getDriveRootId(signal);
  return listFoldersByName(rootId, ROOT_FOLDER_NAME, signal);
}

export async function findApprovedFinalMusicFolders(signal?: AbortSignal): Promise<
  GoogleDriveFile[]
> {
  const archiveFolders = await findApprovedArchiveFolders(signal);
  const tracksFolders = (
    await Promise.all(
      archiveFolders.map((archive) =>
        listFoldersByName(archive.id, TRACKS_FOLDER_NAME, signal),
      ),
    )
  ).flat();
  return (
    await Promise.all(
      tracksFolders.map((tracks) =>
        listFoldersByName(tracks.id, FINAL_MUSIC_FOLDER_NAME, signal),
      ),
    )
  ).flat();
}

export async function fetchDriveFile(fileId: string, signal?: AbortSignal): Promise<GoogleDriveFile> {
  return driveGet<GoogleDriveFile>(
    `/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents,webViewLink,modifiedTime,trashed,capabilities(canDownload)&supportsAllDrives=true`,
    signal,
  );
}

export async function getArchiveFile(fileId: string): Promise<GoogleDriveFile> {
  const [file, archiveFolders] = await Promise.all([
    fetchDriveFile(fileId),
    findApprovedArchiveFolders(),
  ]);
  if (!file.id || !file.name || !file.mimeType) {
    throw new DriveRequestError(
      "Google Drive returned incomplete file metadata.",
      502,
    );
  }
  if (file.mimeType === DRIVE_FOLDER_MIME) {
    throw new DriveRequestError(
      "Link a file inside the Infinite Vibes Collective archive, not a folder.",
      400,
    );
  }
  if (file.mimeType === "application/vnd.google-apps.shortcut") {
    throw new DriveRequestError(
      "Choose the original Drive file rather than a shortcut.",
      400,
    );
  }
  if (archiveFolders.length === 0) {
    throw new DriveRequestError(
      `The "${ROOT_FOLDER_NAME}" folder was not found at the Drive root.`,
      404,
    );
  }

  const archiveIds = new Set(archiveFolders.map((folder) => folder.id));
  let parentIds = file.parents ?? [];
  const visited = new Set<string>();
  for (let depth = 0; depth < 50 && parentIds.length > 0; depth += 1) {
    if (parentIds.some((parentId) => archiveIds.has(parentId))) return file;
    const nextParentIds = parentIds.filter(
      (parentId) => !visited.has(parentId),
    );
    if (nextParentIds.length === 0) break;
    nextParentIds.forEach((parentId) => visited.add(parentId));
    const parents = await Promise.all(
      nextParentIds.map((parentId) => fetchDriveFile(parentId)),
    );
    parentIds = parents.flatMap((parent) => parent.parents ?? []);
  }
  throw new DriveRequestError(
    `This file is not inside the "${ROOT_FOLDER_NAME}" archive.`,
    403,
  );
}

export async function getApprovedCoverArtFolder(): Promise<GoogleDriveFile> {
  const [folder, archiveFolders] = await Promise.all([
    fetchDriveFile(COVER_ART_FOLDER_ID),
    findApprovedArchiveFolders(),
  ]);
  if (
    folder.mimeType !== DRIVE_FOLDER_MIME ||
    folder.name !== COVER_ART_FOLDER_NAME
  ) {
    throw new DriveRequestError(
      "The approved cover-art folder is unavailable or has changed.",
      404,
    );
  }
  if (archiveFolders.length === 0) {
    throw new DriveRequestError(
      `The "${ROOT_FOLDER_NAME}" folder was not found at the Drive root.`,
      404,
    );
  }

  const archiveIds = new Set(archiveFolders.map((archive) => archive.id));
  let parentIds = folder.parents ?? [];
  const visited = new Set<string>();
  for (let depth = 0; depth < 50 && parentIds.length > 0; depth += 1) {
    if (parentIds.some((parentId) => archiveIds.has(parentId))) return folder;
    const nextParentIds = parentIds.filter(
      (parentId) => !visited.has(parentId),
    );
    if (nextParentIds.length === 0) break;
    nextParentIds.forEach((parentId) => visited.add(parentId));
    const parents = await Promise.all(
      nextParentIds.map((parentId) => fetchDriveFile(parentId)),
    );
    parentIds = parents.flatMap((parent) => parent.parents ?? []);
  }
  throw new DriveRequestError(
    `The "${COVER_ART_FOLDER_NAME}" folder is no longer inside the "${ROOT_FOLDER_NAME}" archive.`,
    403,
  );
}
