import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundedRectRows } from './roundedRegion.js';

test('a 0px radius returns a single full-size row', () => {
    assert.deepEqual(roundedRectRows(168, 168, 0), [{ x: 0, y: 0, width: 168, height: 168 }]);
});

test('rows cover the full height with no gaps or overlaps', () => {
    const rows = roundedRectRows(168, 168, 22);
    let y = 0;
    for (const row of rows) {
        assert.equal(row.y, y);
        y += row.height;
    }
    assert.equal(y, 168);
});

test('the first row is inset (narrower than the full width) for a rounded corner', () => {
    const [first] = roundedRectRows(168, 168, 22);
    assert.ok(first.width < 168);
    assert.ok(first.x > 0);
});

test('the middle band spans the full width with no inset', () => {
    const rows = roundedRectRows(168, 168, 22);
    const middle = rows.find(row => row.height > 1);
    assert.equal(middle.x, 0);
    assert.equal(middle.width, 168);
});

test('top and bottom bands are vertically mirrored', () => {
    const rows = roundedRectRows(168, 168, 22);
    const steps = Math.ceil(22);
    const top = rows.slice(0, steps);
    const bottom = rows.slice(rows.length - steps);
    const topWidths = top.map(r => r.width);
    const bottomWidthsReversed = bottom.map(r => r.width).reverse();
    assert.deepEqual(topWidths, bottomWidthsReversed);
});

test('no row ever has a negative inset or exceeds the full width', () => {
    for (const radius of [0, 1, 8, 22, 40]) {
        for (const row of roundedRectRows(168, 168, radius)) {
            assert.ok(row.x >= 0, `x >= 0 at radius ${radius}`);
            assert.ok(row.width <= 168, `width <= 168 at radius ${radius}`);
            assert.ok(row.width > 0, `width > 0 at radius ${radius}`);
        }
    }
});
