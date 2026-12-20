import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exceedsDragThreshold } from './dragLogic.js';

test('movement under threshold is not a drag', () => {
  assert.equal(exceedsDragThreshold(3, 2, 6), false);
});

test('movement past threshold is a drag', () => {
  assert.equal(exceedsDragThreshold(5, 5, 6), true);
});

test('movement exactly at threshold is not yet a drag', () => {
  assert.equal(exceedsDragThreshold(6, 0, 6), false);
});
