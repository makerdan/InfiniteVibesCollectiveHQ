import type { CreativeAsset, DriveAsset } from "@workspace/db";

export function toDriveGroup(key: string, title: string, files: DriveAsset[]) {
  const audioCount = files.filter((file) => file.kind === "audio").length;
  const videoCount = files.filter((file) => file.kind === "video").length;
  const imageCount = files.filter((file) => file.kind === "image").length;
  return { key, title, fileCount: files.length, audioCount, videoCount, imageCount,
    otherCount: files.length - audioCount - videoCount - imageCount,
    files: files.map((file) => toDriveAsset(file)) };
}

export function toDriveAsset(
  asset: DriveAsset,
  assignedSongTitle: string | null = null,
) {
  return {
    id: asset.driveFileId,
    name: asset.name,
    mimeType: asset.mimeType,
    kind: asset.kind,
    sizeBytes: Number(asset.sizeBytes),
    webViewLink:
      asset.webViewLink ||
      `https://drive.google.com/open?id=${encodeURIComponent(asset.driveFileId)}`,
    parentFolderUrl: asset.parentFolderId
      ? `https://drive.google.com/drive/folders/${encodeURIComponent(asset.parentFolderId)}?select=${encodeURIComponent(asset.driveFileId)}`
      : null,
    modifiedTime: asset.modifiedTime?.toISOString() ?? null,
    suggestedTitle: asset.suggestedTitle,
    assignedSongId: asset.songId,
    assignedSongTitle,
  };
}

export function toCreativeAsset(
  asset: CreativeAsset,
  songTitle: string | null = null,
  releaseTitle: string | null = null,
) {
  return {
    id: asset.id,
    title: asset.title,
    type: asset.type,
    status: asset.status,
    driveUrl: asset.driveUrl,
    driveFileId: asset.driveFileId,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes === null ? null : Number(asset.sizeBytes),
    songId: asset.songId,
    songTitle,
    releaseId: asset.releaseId,
    releaseTitle,
    notes: asset.notes,
    createdAt: asset.createdAt.toISOString(),
    updatedAt: asset.updatedAt.toISOString(),
  };
}
