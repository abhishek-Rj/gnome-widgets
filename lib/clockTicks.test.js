import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CLOCK_TICKS } from './clockTicks.js';

const designTicksPath = fileURLToPath(
    new URL('../docs/design/references/clock-ticks.json', import.meta.url),
);

test('has exactly 60 ticks', () => {
    assert.equal(CLOCK_TICKS.length, 60);
});

test('matches docs/design/references/clock-ticks.json exactly', () => {
    const design = JSON.parse(readFileSync(designTicksPath, 'utf8'));
    const expected = design.ticks.map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
    assert.deepEqual(CLOCK_TICKS, expected);
});
