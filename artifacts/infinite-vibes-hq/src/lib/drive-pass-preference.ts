type Account = {
  id: string;
  unsafeMetadata: Record<string, unknown>;
  update: (params: { unsafeMetadata: Record<string, unknown> }) => Promise<unknown>;
};

export const PASS_UNDO_MS = 10_000;
export type PassUndo = { key: string; title: string; expiresAt: number };

export function passedDriveGroupKeys(metadata?: Record<string, unknown>): Set<string> {
  const value = metadata?.passedDriveGroupKeys;
  return new Set(Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : []);
}

export function visibleDriveGroups<T extends { key: string }>(groups: T[] | undefined, passed: ReadonlySet<string>) {
  return groups?.filter((group) => !passed.has(group.key));
}

export function driveReviewRows<T extends { key: string }>(groups: T[] | undefined, passed: ReadonlySet<string>, notices: PassUndo[]) {
  const undos = new Map(notices.map((notice) => [notice.key, notice]));
  return groups?.filter((group) => !passed.has(group.key) || undos.has(group.key))
    .map((group) => ({ group, undo: passed.has(group.key) ? undos.get(group.key) : undefined }));
}

export async function saveDriveGroupPass(account: Account, key: string, passed: boolean) {
  const keys = passedDriveGroupKeys(account.unsafeMetadata);
  if (passed) keys.add(key);
  else keys.delete(key);
  await account.update({
    unsafeMetadata: { ...account.unsafeMetadata, passedDriveGroupKeys: [...keys] },
  });
}

export function addPassUndo(notices: PassUndo[], key: string, title: string, now: number): PassUndo[] {
  return [...notices.filter((notice) => notice.key !== key), { key, title, expiresAt: now + PASS_UNDO_MS }];
}

export function unexpiredPassUndos(notices: PassUndo[], now: number) {
  return notices.filter((notice) => notice.expiresAt > now);
}
