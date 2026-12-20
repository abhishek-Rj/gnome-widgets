import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatClockTime } from './clockFormat.js';

test('late morning time formats as 12-hour, no leading zero, no seconds', () => {
    assert.equal(formatClockTime(new Date(2026, 0, 1, 9, 41, 7)), '9:41');
});

test('midnight hour (0) formats as 12', () => {
    assert.equal(formatClockTime(new Date(2026, 0, 1, 0, 5, 0)), '12:05');
});

test('noon hour (12) formats as 12', () => {
    assert.equal(formatClockTime(new Date(2026, 0, 1, 12, 0, 0)), '12:00');
});

test('afternoon hour wraps from 24-hour to 12-hour', () => {
    assert.equal(formatClockTime(new Date(2026, 0, 1, 13, 7, 0)), '1:07');
});

test('minutes under 10 are zero-padded', () => {
    assert.equal(formatClockTime(new Date(2026, 0, 1, 23, 5, 0)), '11:05');
});
