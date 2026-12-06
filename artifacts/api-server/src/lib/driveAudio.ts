import {
  DriveRequestError, fetchDriveFile, findApprovedFinalMusicFolders,
  type GoogleDriveFile,
} from "./googleDrive";

export type IndexedAudio = {
  driveFileId: string; rootFolderId: string; kind: string; mimeType: string;
};
type MetadataReader = (id: string, signal?: AbortSignal) => Promise<GoogleDriveFile>;

/** Recheck current ancestry rather than trusting an old index after a Drive move. */
export async function validateDriveAudio(
  asset: IndexedAudio,
  signal: AbortSignal,
  read: MetadataReader = fetchDriveFile,
  findRoots = findApprovedFinalMusicFolders,
) {
  const [file, roots] = await Promise.all([
    read(asset.driveFileId, signal), findRoots(signal),
  ]);
  if (file.id !== asset.driveFileId || file.trashed) {
    throw new DriveRequestError("This Drive original is no longer available.", 404);
  }
  if (!/^audio\/[a-z0-9.+-]+$/i.test(file.mimeType ?? "")) {
    throw new DriveRequestError("This Drive file is not playable audio.", 415);
  }
  if (file.capabilities?.canDownload === false) {
    throw new DriveRequestError("Drive does not permit streaming this original.", 403);
  }
  const sizeBytes = Number(file.size);
  if (!/^\d+$/.test(file.size ?? "") || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
    throw new DriveRequestError("Drive returned an invalid audio size.", 502);
  }
  if (!roots.some((root) => root.id === asset.rootFolderId)) {
    throw new DriveRequestError("This audio source is no longer approved.", 403);
  }
  let parents = file.parents ?? [];
  const visited = new Set<string>();
  for (let depth = 0; depth < 50 && parents.length; depth++) {
    if (parents.includes(asset.rootFolderId)) return { mimeType: file.mimeType, sizeBytes };
    const next = parents.filter((id) => typeof id === "string" && id && !visited.has(id));
    if (!next.length) break;
    next.forEach((id) => visited.add(id));
    const folders = await Promise.all(next.map((id) => read(id, signal)));
    parents = folders.filter((folder) => !folder.trashed)
      .flatMap((folder) => folder.parents ?? []);
  }
  throw new DriveRequestError("This original is outside the approved WAV folder.", 403);
}

/** One RFC 9110 byte range. Reject multipart or malformed requests explicitly. */
export function parseAudioRange(header: string | undefined, size: number) {
  if (header === undefined) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) {
    throw new DriveRequestError("Request one valid byte range.", 416);
  }
  let start: number;
  let end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) throw new DriveRequestError("Invalid suffix range.", 416);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) {
      throw new DriveRequestError("Audio range is not satisfiable.", 416);
    }
    end = Math.min(end, size - 1);
  }
  return { start, end, length: end - start + 1, header: `bytes=${start}-${end}` };
}
