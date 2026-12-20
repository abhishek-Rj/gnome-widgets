import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveColorScheme } from './theme.js';

test('prefer-dark resolves to dark', () => {
  assert.equal(resolveColorScheme('prefer-dark'), 'dark');
});

test('prefer-light resolves to light', () => {
  assert.equal(resolveColorScheme('prefer-light'), 'light');
});

test('default resolves to light', () => {
  assert.equal(resolveColorScheme('default'), 'light');
});
