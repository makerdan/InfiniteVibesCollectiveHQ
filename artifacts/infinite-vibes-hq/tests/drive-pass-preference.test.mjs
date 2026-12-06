import assert from 'node:assert/strict';
import test from 'node:test';
import { addPassUndo, passedDriveGroupKeys, PASS_UNDO_MS, saveDriveGroupPass, unexpiredPassUndos, visibleDriveGroups } from '../src/lib/drive-pass-preference.ts';

function account(initial = {}) {
  return { id: 'owner', unsafeMetadata: initial, async update({ unsafeMetadata }) { this.unsafeMetadata = structuredClone(unsafeMetadata); } };
}

test('Pass persists across account reload; Undo restores only that group', async () => {
  const user = account({ driveIntroDismissed: true });
  await saveDriveGroupPass(user, 'first', true);
  await saveDriveGroupPass(user, 'second', true);
  const reloaded = account(structuredClone(user.unsafeMetadata));
  const groups = [{ key: 'first' }, { key: 'second' }, { key: 'third' }];
  assert.deepEqual(visibleDriveGroups(groups, passedDriveGroupKeys(reloaded.unsafeMetadata)), [{ key: 'third' }]);
  assert.deepEqual([...passedDriveGroupKeys(reloaded.unsafeMetadata)], ['first', 'second']);
  await saveDriveGroupPass(reloaded, 'first', false);
  assert.deepEqual([...passedDriveGroupKeys(reloaded.unsafeMetadata)], ['second']);
  assert.equal(reloaded.unsafeMetadata.driveIntroDismissed, true);
  assert.deepEqual(visibleDriveGroups(groups, passedDriveGroupKeys(reloaded.unsafeMetadata)), [{ key: 'first' }, { key: 'third' }]);
  assert.equal(groups.length, 3, 'Source records are not removed');
});

test('rapid passes retain separate Undo windows; expiration does not restore groups', async () => {
  const user = account();
  await saveDriveGroupPass(user, 'a', true);
  await saveDriveGroupPass(user, 'b', true);
  let notices = addPassUndo([], 'a', 'Track A', 0);
  notices = addPassUndo(notices, 'b', 'Track B', 2000);
  assert.equal(notices.length, 2);
  notices = unexpiredPassUndos(notices, PASS_UNDO_MS);
  assert.deepEqual(notices.map(({ key }) => key), ['b']);
  assert.deepEqual([...passedDriveGroupKeys(user.unsafeMetadata)], ['a', 'b']);
  assert.equal(unexpiredPassUndos(notices, PASS_UNDO_MS + 2000).length, 0);
});

test('failed saves preserve visible state and unrelated account choices', async () => {
  const metadata = { passedDriveGroupKeys: ['old'], other: true };
  const user = { id: 'owner', unsafeMetadata: metadata, update: async () => { throw new Error('unavailable'); } };
  await assert.rejects(saveDriveGroupPass(user, 'new', true), /unavailable/);
  assert.deepEqual([...passedDriveGroupKeys(metadata)], ['old']);
  assert.deepEqual(visibleDriveGroups([{ key: 'new' }], passedDriveGroupKeys(metadata)), [{ key: 'new' }]);
  await assert.rejects(saveDriveGroupPass(user, 'old', false), /unavailable/);
  assert.deepEqual([...passedDriveGroupKeys(metadata)], ['old']);
});

test('duplicate passes are idempotent and another account is unaffected', async () => {
  const user = account();
  const other = account();
  await saveDriveGroupPass(user, 'a', true);
  await saveDriveGroupPass(user, 'a', true);
  assert.deepEqual([...passedDriveGroupKeys(user.unsafeMetadata)], ['a']);
  assert.equal(passedDriveGroupKeys(other.unsafeMetadata).size, 0);
});
