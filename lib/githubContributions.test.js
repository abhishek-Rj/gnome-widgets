import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseContributionsHtml, selectWindow, computeLevels, layoutGrid, resolveRenderDays } from './githubContributions.js';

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

test('selectWindow returns exactly 112 entries for 16 weeks', () => {
    const window = selectWindow([], '2026-12-20');
    assert.equal(window.length, 112);
});

test('selectWindow starts on a Sunday and ends on the Saturday of today\'s week', () => {
    // 2026-12-20 is a Sunday.
    const window = selectWindow([], '2026-12-20');
    assert.equal(window[0].date, '2026-09-06');
    assert.equal(window[111].date, '2026-12-26');
});

test('selectWindow fills in count 0 for dates missing from the input', () => {
    const window = selectWindow([{ date: '2026-12-20', count: 5 }], '2026-12-20');
    assert.equal(window.find(d => d.date === '2026-12-20').count, 5);
    assert.equal(window.find(d => d.date === '2026-12-19').count, 0);
});

test('a day with count 0 is always level 0', () => {
    const [day] = computeLevels([{ date: '2026-01-01', count: 0 }]);
    assert.equal(day.level, 0);
});

test('an all-zero window has no crash and every level is 0', () => {
    const days = Array.from({ length: 112 }, (_, i) => ({ date: `d${i}`, count: 0 }));
    const levels = computeLevels(days);
    assert.ok(levels.every(d => d.level === 0));
});

test('non-zero counts spread across levels 1-4 by quartile', () => {
    const days = [1, 2, 3, 4, 5, 6, 7, 8].map((count, i) => ({ date: `d${i}`, count }));
    const levels = computeLevels(days).map(d => d.level);
    assert.deepEqual(levels, [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('extreme skew still spans multiple levels', () => {
    const days = [1, 1, 1, 1, 1, 1, 1, 100].map((count, i) => ({ date: `d${i}`, count }));
    const levels = computeLevels(days).map(d => d.level);
    assert.equal(levels[7], 4);
    assert.ok(new Set(levels).size > 1);
});

test('layoutGrid produces a 16x7 grid', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    assert.equal(grid.length, 16);
    assert.equal(grid[0].length, 7);
});

test('a date after today is blanked to null', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    // 2026-12-26 (window[111], last column last row) is after today.
    assert.equal(grid[15][6], null);
});

test('today itself is not blanked', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    assert.notEqual(grid[15][0], null); // 2026-12-20, Sunday, row 0 of the last column
});

test('resolveRenderDays trusts a non-empty fetch over the cache', () => {
    const fetched = [{ date: '2026-12-20', count: 3 }];
    const cached = [{ date: '2026-12-19', count: 1 }];
    assert.deepEqual(resolveRenderDays(fetched, cached), fetched);
});

test('resolveRenderDays falls back to the cache when the fetch parsed to zero days', () => {
    const cached = [{ date: '2026-12-19', count: 1 }];
    assert.deepEqual(resolveRenderDays([], cached), cached);
});

test('resolveRenderDays falls back to an empty array when there is no cache either', () => {
    assert.deepEqual(resolveRenderDays([], null), []);
});
