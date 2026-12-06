import assert from 'node:assert/strict';
import test from 'node:test';
import { validateDriveAudio, parseAudioRange } from './driveAudio.ts';
import { toDriveAsset } from '../routes/shared.ts';

test('Review arrows map nested files to their immediate containing folder', () => {
  const asset = { driveFileId: 'track', name: 'Track.wav', mimeType: 'audio/wav', kind: 'audio',
    rootFolderId: 'scan-root', parentFolderId: 'nested parent', modifiedTime: null, sizeBytes: 10,
    webViewLink: 'https://drive.google.com/file/d/track/view', songId: null, suggestedTitle: 'Track' };
  assert.equal(toDriveAsset(asset).parentFolderUrl, 'https://drive.google.com/drive/folders/nested%20parent?select=track');
  assert.equal(toDriveAsset({ ...asset, parentFolderId: null }).parentFolderUrl, null);
  assert.equal(toDriveAsset({ ...asset, parentFolderId: 'scan-root' }).parentFolderUrl,
    'https://drive.google.com/drive/folders/scan-root?select=track');
  const selected = new URL(toDriveAsset({ ...asset, driveFileId: 'track &?#/one' }).parentFolderUrl);
  assert.equal(selected.pathname, '/drive/folders/nested%20parent');
  assert.equal(selected.searchParams.get('select'), 'track &?#/one');
  assert.equal(selected.searchParams.size, 1);
});

const asset = { driveFileId: 'track', rootFolderId: 'approved', kind: 'audio', mimeType: 'audio/wav' };
const track = { id: 'track', name: 'Track.wav', mimeType: 'audio/wav', size: '10', parents: ['nested'] };
const signal = new AbortController().signal;
const roots = async () => [{ id: 'approved' }];
const read = async (id) => id === 'track' ? track : { id: 'nested', parents: ['approved'] };

test('live validation permits nested approved originals', async () => {
  assert.deepEqual(await validateDriveAudio(asset, signal, read, roots), { mimeType: 'audio/wav', sizeBytes: 10 });
});
test('live validation rejects moved, trashed, non-audio, restricted and malformed originals', async () => {
  for (const changed of [
    { ...track, parents: ['outside'] }, { ...track, trashed: true },
    { ...track, mimeType: 'image/png' }, { ...track, capabilities: { canDownload: false } },
    { ...track, size: undefined }, { ...track, size: '9007199254740993' },
    { ...track, id: 'different' },
  ]) {
    await assert.rejects(validateDriveAudio(asset, signal,
      async (id) => id === 'track' ? changed : { id, parents: [] }, roots));
  }
  await assert.rejects(validateDriveAudio(asset, signal, read, async () => []));
});
test('range parsing handles full suffixes and rejects unsafe numeric ranges', () => {
  assert.equal(parseAudioRange(undefined, 10), null);
  assert.deepEqual(parseAudioRange('bytes=-999', 10), { start: 0, end: 9, length: 10, header: 'bytes=0-9' });
  assert.throws(() => parseAudioRange('bytes=9007199254740993-', 10), /satisfiable/);
});
