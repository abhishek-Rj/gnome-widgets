import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computeClockTicks } from './clockTicks.js';

const designTicksPath = fileURLToPath(
    new URL('../docs/design/clock/references/clock-ticks.json', import.meta.url),
);

test('has exactly 60 ticks', () => {
    assert.equal(computeClockTicks(22).length, 60);
});

test('matches docs/design/clock/references/clock-ticks.json exactly for the design\'s 22px radius', () => {
    const design = JSON.parse(readFileSync(designTicksPath, 'utf8'));
    const expected = design.ticks.map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
    assert.deepEqual(computeClockTicks(22), expected);
});

test('tick 0 stays at top centre for a sharp (0px) radius', () => {
    const ticks = computeClockTicks(0);
    assert.deepEqual(ticks[0], { x1: 84, y1: 8, x2: 84, y2: 13 });
});

test('a larger radius changes the ring shape', () => {
    const small = computeClockTicks(8);
    const large = computeClockTicks(40);
    assert.notDeepEqual(small, large);
});
