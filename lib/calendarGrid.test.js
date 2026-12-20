import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    parseIsoDate, daysInMonth, firstWeekdayColumn, buildCalendarWeeks,
    monthLabel, isWeekendColumn, calendarCellMetrics,
} from './calendarGrid.js';

test('parseIsoDate splits a date string into zero-indexed month', () => {
    assert.deepEqual(parseIsoDate('2026-12-21'), { year: 2026, month: 11, day: 21 });
});

test('daysInMonth returns 28 for a non-leap February', () => {
    assert.equal(daysInMonth(2026, 1), 28);
});

test('daysInMonth returns 29 for a leap February', () => {
    assert.equal(daysInMonth(2024, 1), 29);
});

test('daysInMonth returns 31 for December', () => {
    assert.equal(daysInMonth(2026, 11), 31);
});

test('firstWeekdayColumn: December 2026 starts on a Tuesday', () => {
    assert.equal(firstWeekdayColumn(2026, 11), 2);
});

test('firstWeekdayColumn: February 2026 starts on a Sunday', () => {
    assert.equal(firstWeekdayColumn(2026, 1), 0);
});

test('buildCalendarWeeks: February 2026 is exactly 4 rows with no blanks', () => {
    const weeks = buildCalendarWeeks(2026, 1);
    assert.equal(weeks.length, 4);
    assert.deepEqual(weeks[0], [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(weeks[3], [22, 23, 24, 25, 26, 27, 28]);
});

test('buildCalendarWeeks: December 2026 (starts Tuesday, 31 days) is 5 rows with leading and trailing blanks', () => {
    const weeks = buildCalendarWeeks(2026, 11);
    assert.equal(weeks.length, 5);
    assert.deepEqual(weeks[0], [null, null, 1, 2, 3, 4, 5]);
    assert.deepEqual(weeks[4], [27, 28, 29, 30, 31, null, null]);
});

test('buildCalendarWeeks: a month starting on Saturday with 31 days needs 6 rows', () => {
    const weeks = buildCalendarWeeks(2026, 7);
    assert.equal(weeks.length, 6);
    assert.deepEqual(weeks[0], [null, null, null, null, null, null, 1]);
    assert.deepEqual(weeks[5], [30, 31, null, null, null, null, null]);
});

test('monthLabel returns the full month name, uppercase, no year', () => {
    assert.equal(monthLabel(11), 'DECEMBER');
    assert.equal(monthLabel(0), 'JANUARY');
});

test('isWeekendColumn is true only for column 0 (Sunday) and column 6 (Saturday)', () => {
    assert.equal(isWeekendColumn(0), true);
    assert.equal(isWeekendColumn(6), true);
    assert.equal(isWeekendColumn(1), false);
    assert.equal(isWeekendColumn(3), false);
});

test('calendarCellMetrics returns the default sizing for a 4-row month', () => {
    assert.deepEqual(calendarCellMetrics(4), { circleSize: 19, numeralSize: 12 });
});

test('calendarCellMetrics returns the default sizing for a 5-row month', () => {
    assert.deepEqual(calendarCellMetrics(5), { circleSize: 19, numeralSize: 12 });
});

test('calendarCellMetrics returns the compressed sizing only for a 6-row month', () => {
    assert.deepEqual(calendarCellMetrics(6), { circleSize: 16, numeralSize: 11 });
});
