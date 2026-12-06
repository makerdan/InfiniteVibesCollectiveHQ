import assert from 'node:assert/strict';
import test from 'node:test';
import { importDriveGroups } from '../src/lib/drive-import-all.ts';
import { passedDriveGroupKeys, visibleDriveGroups } from '../src/lib/drive-pass-preference.ts';

const groups = ['a', 'b', 'c'].map((key) => ({ key, title: `Song ${key}` }));

test('Import All imports only visible groups, sequentially, with accurate progress', async () => {
  const visible = visibleDriveGroups(groups, passedDriveGroupKeys({ passedDriveGroupKeys: ['b'] }));
  let active = 0;
  const calls = [], progress = [];
  const result = await importDriveGroups(visible, async (group) => {
    assert.equal(active++, 0);
    await Promise.resolve();
    calls.push(group.key);
    active--;
  }, (value) => progress.push(value), () => false);
  assert.deepEqual(calls, ['a', 'c']);
  assert.deepEqual(progress.map((p) => p.completed), [1, 2]);
  assert.equal(result.succeeded, 2);
  assert.equal(result.failed.length, 0);
});

test('failed groups are reported and do not prevent remaining imports', async () => {
  const called = [];
  const result = await importDriveGroups(groups, async (group) => {
    called.push(group.key);
    if (group.key === 'b') throw new Error('unavailable');
  }, () => {}, () => false);
  assert.deepEqual(called, ['a', 'b', 'c']);
  assert.equal(result.succeeded, 2);
  assert.deepEqual(result.failed, [groups[1]]);
  assert.equal(result.completed, 3);
});

test('Stop allows the current import to finish and starts no further request', async () => {
  let stop = false;
  const calls = [];
  const result = await importDriveGroups(groups, async (group) => { stop = true; calls.push(group.key); }, () => {}, () => stop);
  assert.deepEqual(calls, ['a']);
  assert.equal(result.completed, 1);
  assert.equal(result.succeeded, 1);
  assert.equal(result.total, 3);
});

test('empty batches and pre-stopped batches never import', async () => {
  let calls = 0;
  const run = (list, stop) => importDriveGroups(list, async () => { calls++; }, () => {}, () => stop);
  await run([], false);
  await run(groups, true);
  assert.equal(calls, 0);
});

test('snapshot prevents duplicate requests and survives source-list changes', async () => {
  const source = structuredClone([groups[0], groups[1], groups[0]]);
  const calls = [];
  await importDriveGroups(source, async (group) => {
    calls.push({ ...group });
    source.splice(0);
  }, () => {}, () => false);
  assert.deepEqual(calls, [groups[0], groups[1]]);
});
