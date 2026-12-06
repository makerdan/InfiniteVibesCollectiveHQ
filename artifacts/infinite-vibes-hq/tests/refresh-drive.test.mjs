import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refreshDrive } from '../src/lib/refresh-drive.ts';

test('Refresh discovers the approved folder and indexes before reloading', async () => {
  const calls = [];
  const output = await refreshDrive({
    selectedFolder: null,
    findFolders: async () => { calls.push('find'); return [{ id: 'approved' }]; },
    indexFolder: async (id) => { calls.push(`index:${id}`); return { indexedFiles: 168 }; },
    reload: async () => { calls.push('reload'); },
  });
  assert.deepEqual(calls, ['find', 'index:approved', 'reload']);
  assert.equal(output.result.indexedFiles, 168);
});

test('Refresh uses the selected folder without another search', async () => {
  await refreshDrive({
    selectedFolder: { id: 'selected' },
    findFolders: async () => { assert.fail('Unexpected search'); },
    indexFolder: async (id) => { assert.equal(id, 'selected'); return {}; },
    reload: async () => {},
  });
});

for (const matches of [[], [{ id: 'a' }, { id: 'b' }]]) {
  test(`Refresh refuses ${matches.length} folder matches rather than guessing`, async () => {
    await assert.rejects(refreshDrive({
      selectedFolder: null,
      findFolders: async () => matches,
      indexFolder: async () => assert.fail('Must not index an unresolved source'),
      reload: async () => assert.fail('Must not report a refreshed index'),
    }), /folder/i);
  });
}

test('Refresh propagates indexing failure without claiming reloaded results', async () => {
  await assert.rejects(refreshDrive({
    selectedFolder: { id: 'approved' },
    findFolders: async () => [],
    indexFolder: async () => { throw new Error('Drive unavailable'); },
    reload: async () => assert.fail('Must wait for a successful scan'),
  }), /Drive unavailable/);
});

test('Refresh propagates a reload failure', async () => {
  await assert.rejects(refreshDrive({
    selectedFolder: { id: 'approved' },
    findFolders: async () => [],
    indexFolder: async () => ({}),
    reload: async () => { throw new Error('Reload failed'); },
  }), /Reload failed/);
});
