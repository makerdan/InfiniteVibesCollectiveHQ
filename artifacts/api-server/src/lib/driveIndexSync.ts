import { and, eq, notInArray, sql } from "drizzle-orm";
import { db, driveAssetsTable, driveIndexRunsTable } from "@workspace/db";
import { reviewMutationLock } from "./driveReviewGroups";

type IndexRow = typeof driveAssetsTable.$inferInsert;

/**
 * Serialize scans for one source and publish a complete snapshot atomically.
 * Only index metadata is removed; songs and creative records are never deleted.
 */
export async function syncDriveIndex(
  folder: { id: string; name: string },
  collect: () => Promise<{ rows: IndexRow[]; foldersVisited: number }>,
) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`drive-index:${folder.id}`}, 0))`,
    );
    // Acquire the lock BEFORE reading Drive so an older scan cannot publish last.
    const { rows, foldersVisited } = await collect();
    await tx.execute(reviewMutationLock);
    if (rows.some((row) => row.rootFolderId !== folder.id) ||
        new Set(rows.map((row) => row.driveFileId)).size !== rows.length) {
      throw new Error("Invalid Drive snapshot; index was not changed.");
    }
    for (let offset = 0; offset < rows.length; offset += 200) {
      await tx.insert(driveAssetsTable).values(rows.slice(offset, offset + 200))
        .onConflictDoUpdate({
          target: driveAssetsTable.driveFileId,
          // Keep the stable app row ID and any manually assigned song link.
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
    await tx.delete(driveAssetsTable).where(and(
      eq(driveAssetsTable.rootFolderId, folder.id),
      rows.length ? notInArray(driveAssetsTable.driveFileId, rows.map((row) => row.driveFileId)) : undefined,
    ));
    const counts = rows.reduce((acc, row) => {
      if (row.kind === "audio") acc.audioFiles++;
      else if (row.kind === "video") acc.videoFiles++;
      else if (row.kind === "image") acc.imageFiles++;
      else if (row.kind === "document") acc.documentFiles++;
      acc.totalBytes += row.sizeBytes ?? 0;
      return acc;
    }, { audioFiles: 0, videoFiles: 0, imageFiles: 0, documentFiles: 0, totalBytes: 0 });
    await tx.insert(driveIndexRunsTable).values({
      folderId: folder.id, folderName: folder.name,
      indexedFiles: rows.length, foldersVisited, totalBytes: counts.totalBytes,
    });
    return { indexedFiles: rows.length, foldersVisited, ...counts };
  });
}
