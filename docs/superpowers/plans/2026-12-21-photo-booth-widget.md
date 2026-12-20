# Photo booth widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the third v1 widget — a 168x168 desktop card that rotates randomly through the user's own photos in `~/Pictures/gallery/`, cross-fading every 15 seconds.

**Architecture:** Pure rotation/layout/hashing logic lives in `lib/photoRotation.js` (TDD'd under `node --test`). GI-dependent file listing and a disk-based pre-scaled thumbnail cache live in `ui/photoLibrary.js` / `ui/photoThumbnails.js`, mirroring the GitHub widget's `ui/githubFetch.js` cache-or-fetch shape. The widget itself (`widgets/photoBooth.js`) mirrors `widgets/clock.js` / `widgets/githubGraph.js`'s actor/drag/collision/position-persistence contract, displaying images via `St.ImageContent` + `Cogl.PixelFormat` (the exact call chain GNOME Shell's own `js/ui/screenshot.js` uses, confirmed by reading that file directly — see Global Constraints). `extension.js` wires it in with a 15-second rotation timer, mirroring the existing clock/GitHub wiring blocks.

**Tech Stack:** GJS, GObject.registerClass, St/Clutter/Cogl, GdkPixbuf, Gio.File (sync, matching `ui/ding.js`'s established convention), GSettings. No npm dependencies. Node's built-in test runner for `lib/`.

**Spec:** `docs/superpowers/specs/2026-12-21-photo-booth-widget-design.md`

## Global Constraints

- 168x168 unit size (not wide like the GitHub graph).
- Hardcoded source `~/Pictures/gallery/`; random pick only; no configurable folder or interval anywhere in prefs.
- Picture content box 156x156, `object-fit: cover`, centred; frame inset 6px.
- Cross-fade 400ms.
- Outer corner radius is the shared adjustable GSettings `corner-radius`, not a fixed value. Inner picture radius is `max(0, outerRadius - 6)`, recomputed live (same precedent as `lib/clockTicks.js`'s `computeClockTicks(radius)`).
- Blur is dropped project-wide; the outer card reuses the existing `.gw-card` / `.gw-theme-light` / `.gw-theme-dark` CSS classes verbatim — no new CSS token.
- No caption, no overlay, not interactive beyond the existing free dragging.
- Rotation interval: 15 seconds, hardcoded.
- **Decode strategy is settled, not open:** a synchronous full decode of a real phone photo (9248x6936, 16-18MB) measured at 400-600ms on this system. `GdkPixbuf.Pixbuf.new_from_file_at_scale` is no faster (this system's JPEG loader decodes full-size regardless, then downsamples). `GdkPixbuf.Pixbuf.new_from_stream_async` does not yield to the main loop either (measured 0 ticks of a 20ms timer during a 464ms decode). `Gio.Task.run_in_thread` doing a GdkPixbuf call on a worker thread **segfaults** GJS. The only viable fix: decode once per unique photo, ever, and cache the small result on disk (Task 3).
- First photo renders immediately on construction, not after waiting for the first rotation tick — same precedent as the clock (paints before its first 1s tick) and the GitHub graph (`extension.js` renders cached data immediately on enable).
- `photo-enabled` defaults to `false` (same reasoning as `github-enabled`: needs the user's own content in place to be useful); `photo-x` / `photo-y` default `-1`. Default spawn position `(224, 40)`.
- `pickNextPhoto(files, currentFile)` contract: `files.length === 0` → `null`; `files.length === 1` → that file, even if it equals `currentFile`; `files.length > 1` → random choice excluding `currentFile`. The *orchestrator* (not this function) is what skips re-decoding/re-fading when the result equals what's already showing — this is what keeps a one-photo gallery static instead of fading into itself every 15 seconds.
- **Verified `St.ImageContent` call chain** (read directly from `js/ui/screenshot.js` in the `gnome-shell` GitLab repo, since `Clutter.Image` does not exist in this mutter version's typelib — it was replaced by `St.ImageContent`):
  ```js
  const coglContext = global.stage.context.get_backend().get_cogl_context();
  const pixels = pixbuf.read_pixel_bytes();   // GLib.Bytes, not get_pixels()
  const content = St.ImageContent.new_with_preferred_size(pixbuf.width, pixbuf.height);
  content.set_bytes(
      coglContext, pixels, Cogl.PixelFormat.RGBA_8888,
      pixbuf.width, pixbuf.height, pixbuf.rowstride
  );
  // actor.set_content(content);
  ```
  Use `Cogl.PixelFormat.RGB_888` instead of `RGBA_8888` when `pixbuf.get_has_alpha()` is false (thumbnails are saved as PNG via `savev`, which can carry alpha even for an originally-opaque JPEG source — check `get_has_alpha()` on the loaded pixbuf each time, don't assume).

## Review Focus

- Empty or missing `~/Pictures/gallery/` → the card shows just the frame, no crash, and keeps checking on the same 15-second timer so photos added later appear without a restart. (Task 2 return value; Task 6 orchestration.)
- Exactly one photo in the folder → shown once; later rotation ticks must not re-decode, re-cache, or re-run the cross-fade against the same file. (Task 1's `pickNextPhoto` tests; Task 6's skip-if-same check.)
- A file that fails to decode (corrupt, truncated, or an image-looking extension on a non-image file) is treated as absent for that rotation — caught, not crashed, and a different file gets picked on the next tick rather than looping immediately on the same listing. (Task 3.)
- A large real photo's *first-ever* decode is the one accepted blocking moment; every later rotation that lands on the same file must be a fast cache hit, not a repeat decode. Verified with real timing evidence, not assumed. (Task 3 manual verification.)
- Corner-radius changing live (the global GSettings slider) must keep the picture's inner radius concentric with the card's outer radius — recomputed via `photoInnerRadius`, never stale from construction time. (Task 4 `setCornerRadius`; Task 6 propagation.)

---

### Task 1: Pure photo-rotation logic

**Files:**
- Create: `lib/photoRotation.js`
- Create: `lib/photoRotation.test.js`

**Interfaces:**
- Produces: `isImageFile(filename) -> boolean`, `pickNextPhoto(files: string[], currentFile: string|null, random?: () => number) -> string|null`, `computeCoverLayout(srcW, srcH, boxW, boxH) -> {width, height, x, y}`, `photoInnerRadius(outerRadius: number) -> number`, `photoThumbnailFileName(sourcePath: string, mtimeSeconds: number) -> string` — all names/signatures later tasks depend on exactly.

- [ ] **Step 1: Write the failing tests for `isImageFile`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isImageFile } from './photoRotation.js';

test('accepts common raster extensions case-insensitively', () => {
    for (const name of ['a.png', 'a.JPG', 'a.jpeg', 'a.webp', 'a.gif', 'a.bmp'])
        assert.equal(isImageFile(name), true, name);
});

test('rejects non-image extensions and extensionless names', () => {
    for (const name of ['notes.txt', 'clip.mp4', 'noextension'])
        assert.equal(isImageFile(name), false, name);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `node --test lib/photoRotation.test.js`
Expected: FAIL — `photoRotation.js` does not exist / `isImageFile` is not exported.

- [ ] **Step 3: Implement `isImageFile`**

`/\.(png|jpe?g|webp|gif|bmp)$/i.test(filename)`.

- [ ] **Step 4: Run to verify it passes**

Run: `node --test lib/photoRotation.test.js`
Expected: PASS.

- [ ] **Step 5: Write the failing tests for `pickNextPhoto`**

```js
test('returns null for an empty file list', () => {
    assert.equal(pickNextPhoto([], null), null);
});

test('returns the only file even when it is already current', () => {
    assert.equal(pickNextPhoto(['a.jpg'], 'a.jpg'), 'a.jpg');
    assert.equal(pickNextPhoto(['a.jpg'], null), 'a.jpg');
});

test('excludes the current file from the candidate pool when others exist', () => {
    const random = () => 0; // picks candidates[0]
    assert.equal(pickNextPhoto(['a.jpg', 'b.jpg', 'c.jpg'], 'b.jpg', random), 'a.jpg');
});

test('the injected random selects the last candidate at the top of its range', () => {
    const random = () => 0.9999;
    assert.equal(pickNextPhoto(['a.jpg', 'b.jpg', 'c.jpg'], 'b.jpg', random), 'c.jpg');
});

test('never repeats the current file under real randomness, over many trials', () => {
    for (let i = 0; i < 200; i++)
        assert.notEqual(pickNextPhoto(['a.jpg', 'b.jpg'], 'a.jpg'), 'a.jpg');
});
```

- [ ] **Step 6: Run to verify it fails, then implement `pickNextPhoto`**

`files.length === 0` returns `null`. Otherwise build `candidates = files.length > 1 ? files.filter(f => f !== currentFile) : files`, then return `candidates[Math.floor(random() * candidates.length)]`, defaulting the `random` parameter to `Math.random`.

Run: `node --test lib/photoRotation.test.js` — expect PASS.

- [ ] **Step 7: Write the failing tests for `computeCoverLayout`**

```js
test('a wider-than-box source scales to cover height and centers horizontally', () => {
    assert.deepEqual(computeCoverLayout(200, 100, 156, 156), { width: 312, height: 156, x: -78, y: 0 });
});

test('a taller-than-box source scales to cover width and centers vertically', () => {
    assert.deepEqual(computeCoverLayout(100, 200, 156, 156), { width: 156, height: 312, x: 0, y: -78 });
});

test('a source already matching the box needs no crop', () => {
    assert.deepEqual(computeCoverLayout(156, 156, 156, 156), { width: 156, height: 156, x: 0, y: 0 });
});
```

- [ ] **Step 8: Run to verify it fails, then implement `computeCoverLayout`**

`scale = Math.max(boxW / srcW, boxH / srcH)`; `width = srcW * scale`, `height = srcH * scale`; `x = (boxW - width) / 2`, `y = (boxH - height) / 2`.

Run: `node --test lib/photoRotation.test.js` — expect PASS.

- [ ] **Step 9: Write the failing tests for `photoInnerRadius`**

```js
test('matches DESIGN.md\'s own worked example (22 outer -> 16 inner)', () => {
    assert.equal(photoInnerRadius(22), 16);
});

test('clamps at zero rather than going negative for a small outer radius', () => {
    assert.equal(photoInnerRadius(2), 0);
    assert.equal(photoInnerRadius(0), 0);
});
```

- [ ] **Step 10: Run to verify it fails, then implement `photoInnerRadius`**

`Math.max(0, outerRadius - 6)`.

Run: `node --test lib/photoRotation.test.js` — expect PASS.

- [ ] **Step 11: Write the failing tests for `photoThumbnailFileName`**

```js
test('produces a deterministic, path-derived cache filename', () => {
    assert.equal(
        photoThumbnailFileName('/home/hoseung/Pictures/gallery/a.jpg', 1700000000),
        'photo-ac4bc9e1-1700000000.png');
});

test('different source paths produce different filenames', () => {
    assert.equal(
        photoThumbnailFileName('/home/hoseung/Pictures/gallery/b.jpg', 1700000000),
        'photo-7a4d9a0c-1700000000.png');
});
```

- [ ] **Step 12: Run to verify it fails, then implement `photoThumbnailFileName`**

Plain dependency-free FNV-1a over the source path (must work identically under Node and GJS — no `node:crypto`, which GJS's module loader can't resolve):

```js
function fnv1a(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

export function photoThumbnailFileName(sourcePath, mtimeSeconds) {
    return `photo-${fnv1a(sourcePath)}-${mtimeSeconds}.png`;
}
```

Run: `node --test lib/photoRotation.test.js` — expect PASS.

- [ ] **Step 13: Run the whole lib suite and commit**

Run: `node --test lib/`
Expected: PASS, all prior suites plus this one's new tests.

```bash
git add lib/photoRotation.js lib/photoRotation.test.js
git commit -m "add: pure rotation/cover-crop/radius/hash logic for the photo booth widget"
```

---

### Task 2: Photo library listing

**Files:**
- Create: `ui/photoLibrary.js`

**Interfaces:**
- Consumes: Task 1's `isImageFile(filename)`.
- Produces: `listPhotoFiles() -> Array<{path: string, mtimeSeconds: number}>`, used by Task 6.

- [ ] **Step 1: Implement `listPhotoFiles()`**

No automated test (GI-dependent `Gio.File` code, matching `ui/ding.js`'s own untested-GI-code precedent). Mirror `ui/ding.js`'s `getOccupiedRects()` shape exactly: resolve `~/Pictures/gallery` via `GLib.build_filenamev([GLib.get_home_dir(), 'Pictures', 'gallery'])`, `Gio.File.new_for_path(...).enumerate_children('standard::name,standard::type,time::modified', Gio.FileQueryInfoFlags.NONE, null)`, iterate with `enumerator.next_file(null)`, skip anything where `info.get_file_type() !== Gio.FileType.REGULAR`, skip names where `isImageFile(name)` is false, and push `{ path: GLib.build_filenamev([folderPath, name]), mtimeSeconds: info.get_attribute_uint64('time::modified') }`. Wrap the whole body in the same blanket try/catch returning `[]` on any failure (missing folder, permission error) as `ui/ding.js` uses.

- [ ] **Step 2: Manually verify against the real folder**

Run a one-off `gjs` script (or `gnome-extensions-cli`-free equivalent) calling `listPhotoFiles()` against the live `~/Pictures/gallery` (currently empty) and confirm it returns `[]` with no exception; temporarily copy one existing photo into that folder, re-run, confirm it appears with a plausible `mtimeSeconds`; remove the temporary copy afterward.
Expected: empty folder → `[]`; folder with one photo → one entry; no exception either way.

- [ ] **Step 3: Commit**

```bash
git add ui/photoLibrary.js
git commit -m "add: list image files in the photo booth's gallery folder"
```

---

### Task 3: Photo thumbnail disk cache

**Files:**
- Create: `ui/photoThumbnails.js`

**Interfaces:**
- Consumes: Task 1's `photoThumbnailFileName(sourcePath, mtimeSeconds)`.
- Produces: `getThumbnail(path: string, mtimeSeconds: number) -> GdkPixbuf.Pixbuf | null`, used by Task 6.

- [ ] **Step 1: Implement `getThumbnail(path, mtimeSeconds)`**

No automated test (GdkPixbuf/Gio-dependent). Mirror `ui/githubFetch.js`'s `loadCache`/`saveCache` cache-dir convention: cache directory
`GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-widgets', 'photo-thumbs'])`, created with `make_directory_with_parents(null)` inside its own try/catch (already-exists is not an error, matching `ui/githubFetch.js`'s `saveCache`). Cache file path is that directory plus `photoThumbnailFileName(path, mtimeSeconds)`.

- If the cache file exists, `GdkPixbuf.Pixbuf.new_from_file(cachePath)` and return it.
- Otherwise, `GdkPixbuf.Pixbuf.new_from_file_at_scale(path, 320, 320, true)`, `pixbuf.savev(cachePath, 'png', [], [])`, return the pixbuf.
- Wrap the whole function body in one try/catch returning `null` on any failure (corrupt source file, unreadable cache dir) — a `null` result means "treat this photo as absent for this rotation," per the Review Focus item on corrupt files.

- [ ] **Step 2: Manually verify cold-miss and warm-hit timing**

Using a real large photo (not one of the tiny test fixtures — a genuine multi-megabyte phone photo, to match the Global Constraints' benchmarked worst case): call `getThumbnail` once (cold — expect it to take roughly the 400-600ms range already measured for a full decode, since this is the one-time cost) and confirm the cache file now exists at the expected path; call it again with the same arguments (warm) and confirm it returns quickly (tens of ms, not hundreds) by timing both calls with `GLib.get_monotonic_time()`.
Expected: cold call succeeds and creates the cache file; warm call is at least an order of magnitude faster than the cold call.

- [ ] **Step 3: Manually verify the corrupt-file case**

Call `getThumbnail` against a path that exists but isn't a real image (e.g. a renamed text file with a `.jpg` name) and confirm it returns `null` rather than throwing.
Expected: `null`, no exception.

- [ ] **Step 4: Commit**

```bash
git add ui/photoThumbnails.js
git commit -m "add: disk-cached photo thumbnails, decoding each unique photo only once"
```

---

### Task 4: The photo booth widget

**Files:**
- Create: `widgets/photoBooth.js`

**Interfaces:**
- Consumes: Task 1's `computeCoverLayout`, `photoInnerRadius`.
- Produces: `PhotoBoothWidget`, a `GObject.registerClass`-based class mirroring `widgets/clock.js` / `widgets/githubGraph.js`'s shape:
  - `new PhotoBoothWidget(cornerRadius, theme)`
  - `.actor` (168x168 `St.Widget`, class `gw-card`)
  - `.setPhoto(pixbuf: GdkPixbuf.Pixbuf)` — cross-fades to the given photo over 400ms.
  - `.showEmpty()` — fades out to just the frame (no picture).
  - `.setCornerRadius(px)`, `.setTheme(theme)`, `.destroy()` — same contracts as the sibling widgets'.
  - `'position-changed'` signal, `(x: int, y: int)` — same contract as the sibling widgets'.

- [ ] **Step 1: Implement `widgets/photoBooth.js`**

No automated test (GObject/Clutter/Cogl widget code, same as `widgets/clock.js` and `widgets/githubGraph.js` themselves). Copy their actor setup, drag/motion/release handlers (`exceedsDragThreshold`, `rectsOverlap`, `getOccupiedRects`), `setCornerRadius`/`setTheme`/`destroy` shape verbatim, with `CARD_WIDTH = CARD_HEIGHT = 168`.

Inside the card, a child `St.Widget` ("photoBox") sized 156x156, positioned at `(6, 6)`, with `clip_to_allocation: true` and its own `border-radius` set from `photoInnerRadius(cornerRadius)` (recomputed inside `setCornerRadius`, not just at construction). Inside `photoBox`, two always-present child actors ("layer A" and "layer B") used for the cross-fade; track which one is currently active.

- `setPhoto(pixbuf)`: compute `{width, height, x, y}` via `computeCoverLayout(pixbuf.width, pixbuf.height, 156, 156)`. Build the image content for the *inactive* layer using the verified call chain from Global Constraints (`St.ImageContent.new_with_preferred_size` + `set_bytes`, using `Cogl.PixelFormat.RGB_888` or `RGBA_8888` depending on `pixbuf.get_has_alpha()`), `set_content()` it onto that layer, `set_size`/`set_position` that layer from the computed layout. Ease the inactive layer's opacity from 0 to 255 over 400ms (`Clutter.AnimationMode.EASE_IN_OUT_QUAD`) while easing the currently-active layer's opacity from 255 to 0 over the same duration, then swap which layer is tracked as active.
- `showEmpty()`: ease both layers' opacity to 0 over 400ms (leaves just the card's `.gw-card` background showing, no special placeholder).

- [ ] **Step 2: Verify the lib suite is still green**

Run: `node --test lib/`
Expected: PASS (this task adds no `lib/` code; run anyway as a regression check before committing GI code that can't itself be tested this way).

- [ ] **Step 3: Commit**

```bash
git add widgets/photoBooth.js
git commit -m "add: photo booth widget rendering and cross-fade"
```

---

### Task 5: GSettings schema and preferences UI

**Files:**
- Modify: `schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml`
- Modify: `prefs.js`

**Interfaces:**
- Produces: GSettings keys `photo-enabled` (bool, default `false`), `photo-x` / `photo-y` (int, default `-1`) — names Task 6 depends on exactly.

- [ ] **Step 1: Add the schema keys**

```xml
<key name="photo-enabled" type="b">
  <default>false</default>
  <summary>Whether the photo booth widget is shown</summary>
</key>
<key name="photo-x" type="i">
  <default>-1</default>
  <summary>Photo booth widget x position (-1 = unset, use default spawn position)</summary>
</key>
<key name="photo-y" type="i">
  <default>-1</default>
  <summary>Photo booth widget y position (-1 = unset, use default spawn position)</summary>
</key>
```

- [ ] **Step 2: Verify the schema still compiles**

Run: `glib-compile-schemas --dry-run schemas/`
Expected: exit 0, no errors.

- [ ] **Step 3: Add a "Photo booth" row to `prefs.js`**

In the existing "Widgets" group, after the GitHub row, add a `photo` `Adw.SwitchRow` titled "Photo booth" the same way the clock/github rows are added: `settings.bind('photo-enabled', photoRow, 'active', Gio.SettingsBindFlags.DEFAULT)`. No new `Adw.PreferencesGroup` — unlike GitHub, this widget has no folder or interval field to hold one.

- [ ] **Step 4: Manually verify**

Recompile the schema (`glib-compile-schemas schemas/`) and round-trip `photo-enabled` through the real compiled schema via `gsettings --schemadir schemas set/get` (same mechanism `settings.bind()` uses), confirming it persists and resets to its `false` default — same verification shape used for the GitHub widget's username field.

- [ ] **Step 5: Commit**

```bash
git add schemas/*.gschema.xml prefs.js
git commit -m "add: photo booth widget toggle to preferences"
```

---

### Task 6: Wire it into the running extension

**Files:**
- Modify: `extension.js`

**Interfaces:**
- Consumes: `PhotoBoothWidget` (Task 4), `listPhotoFiles` (Task 2), `getThumbnail` (Task 3), `pickNextPhoto` (Task 1), the GSettings keys from Task 5.

- [ ] **Step 1: Construct the widget and wire enabled/visibility/position/corner-radius/theme**

In `enable()`, alongside the existing clock and GitHub setup: construct `this._photo = new PhotoBoothWidget(radius, theme)`. Add/remove its actor to `this._overlay` based on `photo-enabled`, using the `(224, 40)` fallback position when `photo-x`/`photo-y` are `-1` — mirroring the existing enabled/visibility/position-changed wiring blocks with `clock`/`github` → `photo`. Extend the `corner-radius`-changed and theme-watcher callbacks to also call `this._photo.setCornerRadius(...)` / `this._photo.setTheme(...)`.

- [ ] **Step 2: The rotation tick**

A method `_rotatePhoto()`: calls `listPhotoFiles()`, then `pickNextPhoto(files.map(f => f.path), this._currentPhotoPath)`.
- If the result is `null`: call `this._photo.showEmpty()`, set `this._currentPhotoPath = null`.
- If the result equals `this._currentPhotoPath`: do nothing (the Review Focus single-photo case — no re-decode, no re-fade).
- Otherwise: find that file's `mtimeSeconds` from the `listPhotoFiles()` result, call `getThumbnail(path, mtimeSeconds)`; if it returns a pixbuf, call `this._photo.setPhoto(pixbuf)` and set `this._currentPhotoPath = path`; if it returns `null` (corrupt file), leave the currently-shown photo alone and leave `this._currentPhotoPath` unchanged, so the *next* tick's `pickNextPhoto` call treats this still-current file as excludable and tries a different one.

- [ ] **Step 3: Start the timer and render immediately**

`this._photoRotationTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 15, () => { this._rotatePhoto(); return GLib.SOURCE_CONTINUE; })`, and call `this._rotatePhoto()` once more directly at the end of `enable()` so the first photo (or the empty frame) appears immediately rather than after the first 15-second wait.

- [ ] **Step 4: Clean teardown in `disable()`**

`GLib.source_remove(this._photoRotationTimerId)`, disconnect the photo `position-changed` and `photo-enabled`-changed signal handlers, `destroy()` the widget — mirroring the existing clock/GitHub teardown exactly, so a disable/enable cycle or a GNOME Shell restart never leaves a dangling timer.

- [ ] **Step 5: Manually verify end-to-end**

Log out and back in (per this project's established need for a full session restart to pick up extension code changes). With the gallery folder populated for this test: confirm (a) with an empty gallery, the card shows just the frame; (b) with exactly one photo, it shows once and stays static — no visible re-fade every 15 seconds (watch for at least 30 seconds); (c) with two or more photos, it rotates every 15 seconds without ever showing the same photo twice in a row; (d) picking a real large (multi-MB) photo for the first time does not produce a multi-second freeze of the whole desktop, and that same photo appearing again later is visibly instant (cache hit).

- [ ] **Step 6: Commit**

```bash
git add extension.js
git commit -m "feat: wire the photo booth widget into the running extension"
```

## Final checks (after all tasks)

- Run `node --test lib/` once more — full suite green.
- Update `CLAUDE.md`'s Status section: photo booth widget implemented, not yet live-verified (if Task 6 Step 5 couldn't be performed in the execution environment).
- Update `README.md`'s status line: drop "Photo booth" from the "not started yet" list.
