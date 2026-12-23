import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    parseTransitions, weekHours, averageHours, averageParts, chartScale, barHeight,
} from './screenTime.js';

// 20 December 2026 is a Sunday, so day 20 is column 0 and day 23 is Wednesday.
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime() / 1000;
const on = t => ({ oldState: 0, newState: 1, wallTimeSecs: t });
const off = t => ({ oldState: 1, newState: 0, wallTimeSecs: t });
const wedNoon = new Date(2026, 11, 23, 12);

test('weekHours returns a zero for each day so far when there is no history', () => {
    assert.deepEqual(weekHours([], wedNoon), [0, 0, 0, 0]);
});

test('weekHours puts a period on its own day', () => {
    assert.deepEqual(weekHours([on(at(21, 9)), off(at(21, 11))], wedNoon), [0, 2, 0, 0]);
});

test('weekHours adds up several periods in one day', () => {
    assert.deepEqual(
        weekHours([on(at(21, 9)), off(at(21, 11)), on(at(21, 14)), off(at(21, 15))], wedNoon),
        [0, 3, 0, 0]);
});

test('weekHours splits a period at midnight', () => {
    assert.deepEqual(weekHours([on(at(21, 22)), off(at(22, 3))], wedNoon), [0, 2, 3, 0]);
});

test('weekHours drops the part of a period that belongs to last week', () => {
    assert.deepEqual(weekHours([on(at(19, 20)), off(at(20, 1))], wedNoon), [1, 0, 0, 0]);
});

test('weekHours ignores periods entirely in last week', () => {
    assert.deepEqual(weekHours([on(at(18, 9)), off(at(18, 17))], wedNoon), [0, 0, 0, 0]);
});

test('weekHours counts a period that is still open up to now', () => {
    assert.deepEqual(weekHours([on(at(23, 10))], wedNoon), [0, 0, 0, 2]);
});

test('weekHours keeps the time before a repeated active entry', () => {
    // GNOME saves active 9:00, idle 13:00:00, active 13:00:00 without the
    // idle entry, although the user was active throughout.
    assert.deepEqual(
        weekHours([on(at(21, 9)), on(at(21, 13)), off(at(21, 14))], wedNoon), [0, 5, 0, 0]);
});

test('weekHours ignores a repeated inactive entry', () => {
    assert.deepEqual(
        weekHours([on(at(21, 9)), off(at(21, 10)), off(at(21, 12))], wedNoon), [0, 1, 0, 0]);
});

test('weekHours ignores entries later than now', () => {
    assert.deepEqual(weekHours([on(at(23, 11)), off(at(23, 18))], wedNoon), [0, 0, 0, 1]);
});

test('weekHours returns only today on a Sunday', () => {
    assert.deepEqual(
        weekHours([on(at(20, 1)), off(at(20, 2))], new Date(2026, 11, 20, 12)), [1]);
});

test('weekHours returns seven days on a Saturday', () => {
    assert.deepEqual(
        weekHours([on(at(26, 1)), off(at(26, 2))], new Date(2026, 11, 26, 12)),
        [0, 0, 0, 0, 0, 0, 1]);
});

test('weekHours uses the real length of a day when the clocks change', () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
        // Sunday 1 November 2026 is 25 hours long in New York.
        const sunday = new Date(2026, 10, 1).getTime() / 1000;
        const monday = new Date(2026, 10, 2).getTime() / 1000;
        assert.deepEqual(
            weekHours([on(sunday - 3600), off(monday + 3600)], new Date(2026, 10, 2, 12)), [25, 1]);
    } finally {
        if (zone === undefined)
            delete process.env.TZ;
        else
            process.env.TZ = zone;
    }
});

test('averageHours divides by the days so far', () => {
    assert.equal(averageHours([2, 4, 0, 6]), 3);
});

test('averageParts matches the design example', () => {
    assert.deepEqual(averageParts([3.5, 5, 4.5, 3.8]), { h: 4, m: 12 });
});

test('averageParts keeps a zero hour', () => {
    assert.deepEqual(averageParts([0.8]), { h: 0, m: 48 });
});

test('averageParts rounds up to a whole hour, never to 60 minutes', () => {
    assert.deepEqual(averageParts([0.9999]), { h: 1, m: 0 });
});

test('chartScale is the longest day of the week', () => {
    assert.equal(chartScale([3.5, 5, 4.5, 3.8]), 5);
    assert.equal(chartScale([18.7, 12.4, 20.9, 5]), 20.9);
});

test('barHeight fills the chart for the longest day and scales the rest', () => {
    assert.equal(barHeight(5, 5), 60);
    assert.equal(barHeight(2.5, 5), 30);
    assert.equal(barHeight(3.5, 6), 35);
});

test('barHeight rounds to a tenth of a pixel', () => {
    assert.equal(barHeight(1, 7), 8.6);
});

test('barHeight keeps a very short day visible', () => {
    assert.equal(barHeight(0.01, 6), 3);
});

test('barHeight is zero for no use, even when the whole week is empty', () => {
    assert.equal(barHeight(0, 6), 0);
    assert.equal(barHeight(0, 0), 0);
});

test('parseTransitions reads the entries', () => {
    assert.deepEqual(
        parseTransitions('[{"oldState":0,"newState":1,"wallTimeSecs":5}]'), [on(5)]);
    assert.deepEqual(parseTransitions('[]'), []);
});

test('parseTransitions rejects damaged or unexpected data', () => {
    assert.throws(() => parseTransitions('[{"newState":1'));
    assert.throws(() => parseTransitions('{}'));
    assert.throws(() => parseTransitions('[null]'));
    assert.throws(() => parseTransitions('[{"newState":1}]'));
    assert.throws(() => parseTransitions('[{"newState":"1","wallTimeSecs":5}]'));
});
