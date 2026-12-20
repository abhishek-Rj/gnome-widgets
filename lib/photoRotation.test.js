import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    isImageFile, pickNextPhoto, excludeFailed, photoInnerRadius, photoThumbnailFileName,
    photoLayerStyle,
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

test('excludeFailed keeps every file when no keys have failed', () => {
    const files = [{ path: 'a.jpg', mtimeSeconds: 1 }, { path: 'b.jpg', mtimeSeconds: 2 }];
    assert.deepEqual(excludeFailed(files, new Set()), files);
});

test('excludeFailed drops a file whose exact path+mtime key has failed', () => {
    const files = [{ path: 'a.jpg', mtimeSeconds: 1 }, { path: 'b.jpg', mtimeSeconds: 2 }];
    const result = excludeFailed(files, new Set(['a.jpg:1']));
    assert.deepEqual(result, [{ path: 'b.jpg', mtimeSeconds: 2 }]);
});

test('excludeFailed keeps a file whose path matches a failed key but whose mtime differs (replaced file)', () => {
    const files = [{ path: 'a.jpg', mtimeSeconds: 999 }];
    const result = excludeFailed(files, new Set(['a.jpg:1']));
    assert.deepEqual(result, files);
});

test('photoLayerStyle builds the exact cover+round CSS for a given thumbnail path and radius', () => {
    assert.equal(
        photoLayerStyle('/home/hoseung/.cache/gnome-widgets/photo-thumbs/photo-ac4bc9e1-1700000000.png', 16),
        'background-image: url("file:///home/hoseung/.cache/gnome-widgets/photo-thumbs/photo-ac4bc9e1-1700000000.png"); background-size: cover; background-position: center; border-radius: 16px;');
});

test('photoLayerStyle reflects a radius of zero', () => {
    assert.equal(
        photoLayerStyle('/tmp/thumb.png', 0),
        'background-image: url("file:///tmp/thumb.png"); background-size: cover; background-position: center; border-radius: 0px;');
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
