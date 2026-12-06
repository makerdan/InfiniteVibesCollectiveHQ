import assert from 'node:assert/strict';
import test from 'node:test';
import { isDriveIntroDismissed, saveDriveIntroPreference } from '../src/lib/drive-intro-preference.ts';

test('account preference survives a fresh account load and can be restored', async () => {
  let saved = { anotherPreference: 'keep' };
  const loadUser = () => ({
    unsafeMetadata: { ...saved },
    update: async ({ unsafeMetadata }) => { saved = structuredClone(unsafeMetadata); },
  });
  assert.equal(isDriveIntroDismissed(loadUser().unsafeMetadata), false);
  await saveDriveIntroPreference(loadUser(), true);
  assert.equal(isDriveIntroDismissed(loadUser().unsafeMetadata), true);
  assert.equal(saved.anotherPreference, 'keep');
  await saveDriveIntroPreference(loadUser(), false);
  assert.equal(isDriveIntroDismissed(loadUser().unsafeMetadata), false);
});

test('an update affects only its account', async () => {
  const otherAccount = { driveIntroDismissed: false };
  await saveDriveIntroPreference({
    unsafeMetadata: {},
    update: async ({ unsafeMetadata }) => assert.equal(unsafeMetadata.driveIntroDismissed, true),
  }, true);
  assert.equal(isDriveIntroDismissed(otherAccount), false);
});

test('save failures propagate without changing the existing metadata', async () => {
  const metadata = { driveIntroDismissed: false };
  await assert.rejects(saveDriveIntroPreference({
    unsafeMetadata: metadata,
    update: async () => { throw new Error('Account service unavailable'); },
  }, true), /unavailable/);
  assert.equal(isDriveIntroDismissed(metadata), false);
});

test('missing or invalid preferences do not hide the introduction', () => {
  assert.equal(isDriveIntroDismissed(), false);
  assert.equal(isDriveIntroDismissed({ driveIntroDismissed: 'true' }), false);
});
