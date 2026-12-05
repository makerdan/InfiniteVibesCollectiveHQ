export type CoverArtFileMetadata = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
};

export type CoverArtCandidate = {
  title: string;
  type: "cover_art_candidate";
  status: "working";
  driveUrl: string;
  driveFileId: string;
  mimeType: string;
  sizeBytes: number | null;
  songId: null;
  releaseId: null;
  notes: string;
};

export type CoverArtCandidateBatch = {
  candidates: CoverArtCandidate[];
  skippedNonImageFiles: number;
  totalBytes: number;
};

export function prepareCoverArtCandidates(
  files: CoverArtFileMetadata[],
): CoverArtCandidateBatch {
  const candidates: CoverArtCandidate[] = [];
  let totalBytes = 0;

  for (const file of files) {
    if (!file.mimeType.startsWith("image/")) continue;
    if (!file.id || !file.name) {
      throw new Error("Google Drive returned incomplete image metadata.");
    }

    const sizeBytes = file.size === undefined ? null : Number(file.size);
    if (
      sizeBytes !== null &&
      (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0)
    ) {
      throw new Error("Google Drive returned an invalid image file size.");
    }
    if (sizeBytes !== null) totalBytes += sizeBytes;

    candidates.push({
      title:
        file.name.replace(/\.[^.]+$/, "").trim() || "Untitled cover art",
      type: "cover_art_candidate",
      status: "working",
      driveUrl:
        file.webViewLink ||
        `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`,
      driveFileId: file.id,
      mimeType: file.mimeType,
      sizeBytes,
      songId: null,
      releaseId: null,
      notes:
        "Indexed from the approved Tracks Cover Art folder. Review the artwork type and song or release link before use.",
    });
  }

  return {
    candidates,
    skippedNonImageFiles: files.length - candidates.length,
    totalBytes,
  };
}
