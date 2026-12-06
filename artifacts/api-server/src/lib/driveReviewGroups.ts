import { randomUUID } from "node:crypto";
import { and, inArray, isNull, sql } from "drizzle-orm";
import { db, driveAssetsTable } from "@workspace/db";

// Every operation changing review membership uses the same transaction lock.
export const reviewMutationLock = sql`SELECT pg_advisory_xact_lock(hashtextextended('drive-review-mutations', 0))`;
export const effectiveGroupKey = sql<string>`coalesce(${driveAssetsTable.manualGroupKey}, ${driveAssetsTable.groupKey})`;
export type GroupSelection = { key: string; fileIds: string[] };

export class StaleDriveSelection extends Error {}

export async function combineDriveGroups(groups: GroupSelection[], title: string) {
  return db.transaction(async (tx) => {
    await tx.execute(reviewMutationLock);
    const assets = await tx.select().from(driveAssetsTable).where(and(
      inArray(effectiveGroupKey, groups.map((group) => group.key)),
      isNull(driveAssetsTable.songId),
    )).for("update");
    for (const group of groups) {
      const actual = assets.filter((asset) => (asset.manualGroupKey ?? asset.groupKey) === group.key);
      const expected = new Set(group.fileIds);
      if (!actual.length || actual.length !== expected.size ||
          actual.some((asset) => !expected.has(asset.driveFileId))) {
        throw new StaleDriveSelection("The selected suggestions changed. Refresh the list and select them again.");
      }
    }
    const key = `manual:${randomUUID()}`;
    const updated = await tx.update(driveAssetsTable).set({
      manualGroupKey: key, manualGroupTitle: title,
    }).where(inArray(driveAssetsTable.id, assets.map((asset) => asset.id))).returning();
    return { key, title, assets: updated };
  });
}
