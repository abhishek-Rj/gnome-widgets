import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    gifInfo, hasGifSignature, isTooLarge, frameDelay, fitRect, roundCorners, normalizePath, statusText,
} from './gif.js';

const le = n => [n & 255, n >> 8];
const ascii = s => [...s].map(c => c.charCodeAt(0));

function frame({ delay = null, localTable = false, x = 0, y = 0, width = 2, height = 2 } = {}) {
    return [
        ...(delay === null ? [] : [0x21, 0xf9, 4, 0, ...le(delay), 0, 0]),
        0x2c, ...le(x), ...le(y), ...le(width), ...le(height), localTable ? 0x80 : 0,
        ...(localTable ? [1, 2, 3, 4, 5, 6] : []),
        2, 3, 0x2c, 0x3b, 0x21, 1, 0x05, 0,
    ];
}

function gif(frames, { version = 'GIF89a', width = 2, height = 2, globalTable = true, extra = [] } = {}) {
    return Uint8Array.from([
        ...ascii(version), ...le(width), ...le(height), globalTable ? 0x80 : 0, 0, 0,
        ...(globalTable ? [0, 0, 0, 255, 255, 255] : []),
        ...extra, ...frames.flat(), 0x3b,
    ]);
}

const LOOP_EXTENSION = [0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0];

test('gifInfo reads size, frames and delays', () => {
    assert.deepEqual(gifInfo(gif([frame()], { version: 'GIF87a', width: 300, height: 200 })),
        { width: 300, height: 200, frames: 1, delays: [0], end: 37 });
    assert.deepEqual(
        gifInfo(gif([frame({ delay: 1 }), frame({ delay: 5, localTable: true }), frame()],
            { extra: LOOP_EXTENSION, globalTable: false })),
        { width: 2, height: 2, frames: 3, delays: [10, 50, 0], end: 108 });
});

test('gifInfo reports where the last complete frame ends', () => {
    const one = gif([frame({ delay: 1 })]);
    const end = one.length - 1; // Without the trailer.
    assert.equal(gifInfo(one).end, end);

    const cutOff = [...one.subarray(0, end), ...frame({ delay: 1 }).slice(0, -3)];
    assert.equal(gifInfo(Uint8Array.from(cutOff)).end, end);

    // Some decoders skip a stray byte and read on, past what was checked.
    const hidden = [...one.subarray(0, end), 0, ...frame(), ...frame(), 0x3b];
    const info = gifInfo(Uint8Array.from(hidden));
    assert.deepEqual([info.frames, info.end], [1, end]);
});

test('gifInfo counts a frame that sticks out of the declared size', () => {
    const info = gifInfo(gif([frame({ x: 10, width: 5000, height: 4000 })]));
    assert.deepEqual([info.width, info.height], [5010, 4000]);
});

test('gifInfo rejects anything without a complete frame', () => {
    assert.equal(gifInfo(new Uint8Array()), null);
    assert.equal(gifInfo(Uint8Array.from([0x89, ...ascii('PNG'), 13, 10, 26, 10, 0, 0, 0, 0])), null);
    assert.equal(gifInfo(gif([])), null);
    assert.equal(gifInfo(gif([frame({ width: 0, height: 0 })], { width: 0, height: 0 })), null);
});

test('gifInfo survives a file cut off at any point', () => {
    const whole = gif([frame({ delay: 1 }), frame({ delay: 1, localTable: true }), frame({ delay: 1 })]);
    let last = 0;
    for (let length = 0; length < whole.length; length++) {
        const frames = gifInfo(whole.subarray(0, length))?.frames ?? 0;
        assert.ok(frames >= last && frames <= 3);
        last = frames;
    }
    assert.equal(last, 3);
});

test('hasGifSignature tells a damaged GIF from another file', () => {
    assert.equal(hasGifSignature(Uint8Array.from(ascii('GIF89a'))), true);
    assert.equal(hasGifSignature(Uint8Array.from(ascii('GIF87a'))), true);
    assert.equal(hasGifSignature(Uint8Array.from(ascii('GIF90a'))), false);
    assert.equal(hasGifSignature(new Uint8Array()), false);
});

test('isTooLarge limits decoded and resized memory', () => {
    const wide = [340, 156, 1];
    assert.equal(isTooLarge({ width: 1280, height: 720, frames: 60 }, ...wide), false);
    assert.equal(isTooLarge({ width: 1280, height: 720, frames: 100 }, ...wide), true);
    assert.equal(isTooLarge({ width: 50, height: 50, frames: 3000 }, ...wide), true);
    assert.equal(isTooLarge({ width: 50, height: 50, frames: 900 }, ...wide), false);
    assert.equal(isTooLarge({ width: 50, height: 50, frames: 900 }, 340, 156, 2), true);
});

test('frameDelay treats 10ms or less as 100ms', () => {
    assert.deepEqual([-1, 0, 10, 20, 500].map(frameDelay), [100, 100, 100, 20, 500]);
});

test('fitRect covers or contains the slot', () => {
    assert.deepEqual(fitRect(480, 360, 156, 156, 'cover'), { x: -26, y: 0, width: 208, height: 156 });
    assert.deepEqual(fitRect(480, 360, 156, 156, 'contain'), { x: 0, y: 19, width: 156, height: 117 });
});

test('fitRect never leaves a gap in cover or vanishes in contain', () => {
    for (const [w, h] of [[1, 1], [3, 7], [499, 281], [10000, 1], [1, 10000]]) {
        const cover = fitRect(w, h, 340, 156, 'cover');
        assert.ok(cover.x <= 0 && cover.y <= 0);
        assert.ok(cover.x + cover.width >= 340 && cover.y + cover.height >= 156);
        const contain = fitRect(w, h, 340, 156, 'contain');
        assert.ok(contain.width >= 1 && contain.height >= 1);
        assert.ok(contain.x >= 0 && contain.x + contain.width <= 340);
        assert.ok(contain.y >= 0 && contain.y + contain.height <= 156);
    }
});

test('roundCorners clears the corners only', () => {
    const [w, h, stride] = [20, 12, 84];
    const pixels = new Uint8Array(stride * h).fill(255);
    roundCorners(pixels, w, h, stride, 5);
    const alpha = (x, y) => pixels[y * stride + x * 4 + 3];

    assert.equal(alpha(0, 0), 0);
    for (const [x, y] of [[10, 6], [10, 0], [10, 11], [0, 6], [19, 6]])
        assert.equal(alpha(x, y), 255);
    let partial = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            assert.equal(alpha(x, y), alpha(w - 1 - x, y));
            assert.equal(alpha(x, y), alpha(x, h - 1 - y));
            assert.equal(pixels[y * stride + x * 4], 255);
            if (alpha(x, y) > 0 && alpha(x, y) < 255)
                partial++;
        }
    }
    assert.ok(partial > 0, 'edges are smoothed');
});

test('roundCorners keeps transparency and accepts radius 0', () => {
    const clear = new Uint8Array(10 * 10 * 4);
    roundCorners(clear, 10, 10, 40, 4);
    assert.ok(clear.every(v => v === 0));

    const solid = new Uint8Array(10 * 10 * 4).fill(255);
    roundCorners(solid, 10, 10, 40, 0);
    assert.ok(solid.every(v => v === 255));
});

test('normalizePath cleans up a typed or pasted location', () => {
    assert.equal(normalizePath('  /tmp/a.gif\n', '/home/me'), '/tmp/a.gif');
    assert.equal(normalizePath('~/a.gif', '/home/me'), '/home/me/a.gif');
    assert.equal(normalizePath('file:///tmp/a%20b.gif', '/home/me'), '/tmp/a b.gif');
    assert.equal(normalizePath('file:///tmp/100%.gif', '/home/me'), '/tmp/100%.gif');
    assert.equal(normalizePath(' \n', '/home/me'), '');
});

test('statusText has words for every state', () => {
    assert.deepEqual(statusText('empty'), {
        title: 'Choose a GIF',
        wide: 'Pick a GIF file in the widget settings and it plays here.',
        square: 'in widget settings',
    });
    assert.deepEqual(statusText('loading'), { title: 'Loading GIF', wide: 'Reading the file.', square: '' });
    assert.equal(statusText('missing').title, 'Could not load GIF');
    assert.equal(statusText('notGif').title, 'Not a GIF');
    assert.equal(statusText('tooLarge').title, 'GIF is too large');
});
