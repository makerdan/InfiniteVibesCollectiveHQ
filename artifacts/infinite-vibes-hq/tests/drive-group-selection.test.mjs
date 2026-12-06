import assert from 'node:assert/strict';
import test from 'node:test';
import { captureGroupSelection, captureSelectedFiles, groupSelectionIsCurrent } from '../src/lib/drive-group-selection.ts';
test('naming dialog captures every selected filename and excludes unselected groups', () => {
  const source = [
    { key: 'a', files: [{ id: 'a1', name: 'Song — Final.wav' }, { id: 'a2', name: 'Song — Alternate.wav' }] },
    { key: 'b', files: [{ id: 'b1', name: 'Other Song.wav' }] },
    { key: 'c', files: [{ id: 'c1', name: 'Not Selected.wav' }] },
  ];
  const captured = captureSelectedFiles(source, new Set(['a', 'b']));
  assert.deepEqual(captured.map((file) => file.name), ['Song — Final.wav', 'Song — Alternate.wav', 'Other Song.wav']);
  source[0].files[0].name = 'Renamed after opening.wav';
  assert.equal(captured[0].name, 'Song — Final.wav');
  assert.deepEqual(captureSelectedFiles(source, new Set()), []);
});
import { visibleDriveGroups } from '../src/lib/drive-pass-preference.ts';
import { allReviewGroupsExpanded, toggleAllReviewGroups } from '../src/lib/drive-review-expansion.ts';

const groups = [{key:'a',files:[{id:'a1'},{id:'a2'}]}, {key:'b',files:[{id:'b'}]}, {key:'c',files:[{id:'c'}]}];
const selected = new Set(['a','b']);
test('selection captures file membership and ignores stale keys', () => {
  assert.equal(captureGroupSelection(groups, new Set(['missing','a'])).length, 1);
  const snapshot = captureGroupSelection(groups, selected);
  assert.ok(groupSelectionIsCurrent(snapshot, [...groups].reverse().map(g => ({...g, files:[...g.files].reverse()}))));
  assert.ok(!groupSelectionIsCurrent(snapshot, groups.slice(1)));
  assert.ok(!groupSelectionIsCurrent(snapshot, groups.map(g => g.key === 'a' ? {...g,files:[{id:'a1'}]} : g)));
  assert.ok(!groupSelectionIsCurrent(snapshot, groups.map(g => g.key === 'a' ? {...g,files:[...g.files,{id:'new'}]} : g)));
  assert.ok(!groupSelectionIsCurrent([], groups));
});
test('manual groups retain Pass, Undo visibility, and expand-all behavior', () => {
  const combined = [{key:'manual:saved', files:[...groups[0].files,...groups[1].files]}, groups[2]];
  const passed = new Set(['manual:saved']);
  assert.deepEqual(visibleDriveGroups(combined, passed).map(g=>g.key), ['c']);
  passed.delete('manual:saved');
  assert.equal(visibleDriveGroups(combined, passed).length, 2);
  const keys = combined.map(g=>g.key);
  assert.ok(allReviewGroupsExpanded(keys, toggleAllReviewGroups(keys, new Set())));
});
