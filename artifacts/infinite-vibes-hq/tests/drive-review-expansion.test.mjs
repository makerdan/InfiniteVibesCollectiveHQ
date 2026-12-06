import assert from 'node:assert/strict';
import test from 'node:test';
import { allReviewGroupsExpanded, toggleAllReviewGroups, toggleReviewGroup } from '../src/lib/drive-review-expansion.ts';

test('Expand all opens every group; Collapse all closes every group', () => {
  const keys = ['single', 'multiple'];
  const open = toggleAllReviewGroups(keys, new Set());
  assert.deepEqual([...open], keys);
  assert.equal(allReviewGroupsExpanded(keys, open), true);
  assert.equal(toggleAllReviewGroups(keys, open).size, 0);
});

test('individual toggles work after Expand all and a mixed state expands all', () => {
  const keys = ['single', 'multiple'];
  const mixed = toggleReviewGroup(keys, new Set(keys), 'single');
  assert.deepEqual([...mixed], ['multiple']);
  assert.equal(allReviewGroupsExpanded(keys, mixed), false);
  assert.deepEqual([...toggleAllReviewGroups(keys, mixed)], keys);
  assert.equal(allReviewGroupsExpanded(keys, toggleReviewGroup(keys, mixed, 'single')), true);
});

test('empty lists are never considered expanded', () => {
  assert.equal(allReviewGroupsExpanded([], new Set()), false);
  assert.equal(toggleAllReviewGroups([], new Set(['removed'])).size, 0);
});

test('refresh and imports drop obsolete keys without expanding new groups', () => {
  const current = new Set(['retained', 'imported']);
  const keys = ['retained', 'new'];
  assert.equal(allReviewGroupsExpanded(keys, current), false);
  assert.deepEqual([...toggleReviewGroup(keys, current, 'new')], keys);
  assert.deepEqual([...current], ['retained', 'imported']);
});
