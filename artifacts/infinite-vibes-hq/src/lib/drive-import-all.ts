export type ImportableDriveGroup = { key: string; title: string };
export type ImportBatchProgress = { total: number; completed: number; succeeded: number; failed: ImportableDriveGroup[] };

/** One request at a time; failures stay retryable, and Stop never rolls back completed work. */
export async function importDriveGroups(
  groups: ImportableDriveGroup[],
  importOne: (group: ImportableDriveGroup) => Promise<unknown>,
  progress: (value: ImportBatchProgress) => void,
  shouldStop: () => boolean,
) {
  const snapshot = [...new Map(groups.map(({ key, title }) => [key, { key, title }])).values()];
  const result: ImportBatchProgress = { total: snapshot.length, completed: 0, succeeded: 0, failed: [] };
  for (const group of snapshot) {
    if (shouldStop()) break;
    try {
      await importOne(group);
      result.succeeded++;
    } catch {
      result.failed.push(group);
    }
    result.completed++;
    progress({ ...result, failed: [...result.failed] });
  }
  return { ...result, failed: [...result.failed] };
}
