import type { GoogleDriveFile } from "./googleDrive";

/** Missing/malformed/partial listings must never be treated as an empty source. */
export function parseDriveIndexPage(value: unknown): {
  files: GoogleDriveFile[]; nextPageToken?: string;
} {
  if (!value || typeof value !== "object") throw new Error("Invalid Drive listing.");
  const page = value as Record<string, unknown>;
  if (!Array.isArray(page.files) ||
      (page.incompleteSearch !== undefined && page.incompleteSearch !== false) ||
      (page.nextPageToken !== undefined &&
        (typeof page.nextPageToken !== "string" || !page.nextPageToken.trim()))) {
    throw new Error("Incomplete or invalid Drive listing; index was not changed.");
  }
  for (const value of page.files) {
    if (!value || typeof value !== "object") throw new Error("Invalid Drive file.");
    const file = value as Record<string, unknown>;
    if (["id", "name", "mimeType"].some((key) =>
      typeof file[key] !== "string" || !(file[key] as string).trim()) ||
      (file.size !== undefined && (typeof file.size !== "string" ||
        !/^\d+$/.test(file.size) || !Number.isSafeInteger(Number(file.size)))) ||
      (file.parents !== undefined && (!Array.isArray(file.parents) ||
        !file.parents.every((id) => typeof id === "string" && id.trim()))) ||
      (file.webViewLink !== undefined && typeof file.webViewLink !== "string") ||
      (file.modifiedTime !== undefined && (typeof file.modifiedTime !== "string" ||
        !Number.isFinite(Date.parse(file.modifiedTime))))) {
      throw new Error("Invalid Drive file metadata; index was not changed.");
    }
  }
  return { files: page.files as GoogleDriveFile[], nextPageToken: page.nextPageToken as string | undefined };
}
