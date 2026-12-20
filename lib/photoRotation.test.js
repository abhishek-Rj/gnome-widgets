import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    isImageFile, pickNextPhoto, computeCoverLayout, photoInnerRadius, photoThumbnailFileName,
} from './photoRotation.js';

test('accepts common raster extensions case-insensitively', () => {
    for (const name of ['a.png', 'a.JPG', 'a.jpeg', 'a.webp', 'a.gif', 'a.bmp'])
        assert.equal(isImageFile(name), true, name);
});

test('rejects non-image extensions and extensionless names', () => {
    for (const name of ['notes.txt', 'clip.mp4', 'noextension'])
        assert.equal(isImageFile(name), false, name);
});

test('pickNextPhoto returns null for an empty file list', () => {
    assert.equal(pickNextPhoto([], null), null);
});

test('pickNextPhoto returns the only file even when it is already current', () => {
    assert.equal(pickNextPhoto(['a.jpg'], 'a.jpg'), 'a.jpg');
    assert.equal(pickNextPhoto(['a.jpg'], null), 'a.jpg');
});

test('pickNextPhoto excludes the current file from the candidate pool when others exist', () => {
    const random = () => 0; // picks candidates[0]
    assert.equal(pickNextPhoto(['a.jpg', 'b.jpg', 'c.jpg'], 'b.jpg', random), 'a.jpg');
});

test('pickNextPhoto\'s injected random selects the last candidate at the top of its range', () => {
    const random = () => 0.9999;
    assert.equal(pickNextPhoto(['a.jpg', 'b.jpg', 'c.jpg'], 'b.jpg', random), 'c.jpg');
});

test('pickNextPhoto never repeats the current file under real randomness, over many trials', () => {
    for (let i = 0; i < 200; i++)
        assert.notEqual(pickNextPhoto(['a.jpg', 'b.jpg'], 'a.jpg'), 'a.jpg');
});

test('a wider-than-box source scales to cover height and centers horizontally', () => {
    assert.deepEqual(computeCoverLayout(200, 100, 156, 156), { width: 312, height: 156, x: -78, y: 0 });
});

test('a taller-than-box source scales to cover width and centers vertically', () => {
    assert.deepEqual(computeCoverLayout(100, 200, 156, 156), { width: 156, height: 312, x: 0, y: -78 });
});

test('a source already matching the box needs no crop', () => {
    assert.deepEqual(computeCoverLayout(156, 156, 156, 156), { width: 156, height: 156, x: 0, y: 0 });
});

test('photoInnerRadius matches DESIGN.md\'s own worked example (22 outer -> 16 inner)', () => {
    assert.equal(photoInnerRadius(22), 16);
});

test('photoInnerRadius clamps at zero rather than going negative for a small outer radius', () => {
    assert.equal(photoInnerRadius(2), 0);
    assert.equal(photoInnerRadius(0), 0);
});

test('photoThumbnailFileName produces a deterministic, path-derived cache filename', () => {
    assert.equal(
        photoThumbnailFileName('/home/hoseung/Pictures/gallery/a.jpg', 1700000000),
        'photo-ac4bc9e1-1700000000.png');
});

test('photoThumbnailFileName gives different source paths different filenames', () => {
    assert.equal(
        photoThumbnailFileName('/home/hoseung/Pictures/gallery/b.jpg', 1700000000),
        'photo-7a4d9a0c-1700000000.png');
});
