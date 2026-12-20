import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseContributionsHtml } from './githubContributions.js';

const fixture = readFileSync(
    fileURLToPath(new URL('./fixtures/contributions-sample.html', import.meta.url)),
    'utf8',
);

test('parses a real day cell into its date and count', () => {
    const days = parseContributionsHtml(fixture);
    const day = days.find(d => d.date === '2025-12-21');
    assert.deepEqual(day, { date: '2025-12-21', count: 7 });
});

test('parses a zero-contribution day as count 0', () => {
    const days = parseContributionsHtml(fixture);
    const day = days.find(d => d.date === '2026-03-09');
    assert.deepEqual(day, { date: '2026-03-09', count: 0 });
});

test('returns days sorted ascending by date', () => {
    const days = parseContributionsHtml(fixture);
    const dates = days.map(d => d.date);
    assert.deepEqual(dates, [...dates].sort());
});

test('returns an empty array for HTML with no day cells', () => {
    assert.deepEqual(parseContributionsHtml('<html><body>not found</body></html>'), []);
});
