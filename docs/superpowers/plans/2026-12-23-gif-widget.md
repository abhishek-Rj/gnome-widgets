# GIF Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One widget, square or wide, that loops a GIF file from the user's computer.

**Architecture:** Pure logic in `lib/gif.js`, loading and frame resizing in `ui/gifFrames.js`, drawing and the playback timer in `widgets/gif.js`. `extension.js` connects settings to them.

**Tech Stack:** GJS, St/Clutter/Cogl, GdkPixbuf, Cairo/Pango, GSettings, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-gif-widget-design.md`, with the look in `docs/design/gif/GIFWIDGET_DESIGN.md`

## Global Constraints

- GNOME Shell 45 to 51, Wayland. No npm dependencies. Work on `main` (project convention).
- `St.ImageContent.set_bytes` takes a Cogl context first from GNOME 48; 45 to 47 take none.
- Never download, never write frames to disk, never log the file's location.
- Frame 6px, slot 156x156 or 340x156, slot radius = max(0, radius - 6).
- Limits: 15 MB file, 300 MB decoded, 200 MB resized.
- Colours only from `docs/design/gif/references/tokens.css`; the card stays `.gw-card`.

## Review Focus

1. A small file that decodes to gigabytes: refused before decoding (Task 1).
2. Cut-off or corrupt GIF: a failed state, never an exception or endless loop (Tasks 1 and 2).
3. File or shape changed while another GIF is loading: the old result is dropped (Task 3).
4. Extension disabled during a load or between frames: no late callback (Task 3).
5. Transparent and single-frame GIFs: correct corners, no timer for one frame (Tasks 1 and 2).

---

### Task 1: GIF logic

**Files:** Create `lib/gif.js`, `lib/gif.test.js`

**Produces:**
- `gifInfo(bytes: Uint8Array) -> {width, height, frames} | null` (null when not a GIF or no complete frame; walks blocks, does not decode)
- `isTooLarge({width, height, frames}, slotWidth, slotHeight, scale) -> boolean`
- `frameDelay(ms) -> number`
- `fitRect(srcW, srcH, slotW, slotH, fit) -> {x, y, width, height}`, integers; negative x/y means cropped
- `roundCorners(pixels: Uint8Array, width, height, stride, radius)`, multiplies RGBA alpha in place
- `normalizePath(text, home) -> string`
- `statusText(state) -> {title, wide, square}` for `empty`, `loading`, `missing`, `notGif`, `tooLarge`

- [x] **Step 1: Failing tests**, with GIF bytes built by hand in the test file:
  - 1 and 3 frame files, `GIF87a` and `GIF89a`, with local colour tables and extensions
  - empty, PNG, header only, and every possible cut-off point of the 3-frame file: returns null or a smaller count, never throws
  - `isTooLarge`: 1280x720 with 60 frames is false, with 100 frames true; 50x50 with 3000 frames true
  - `frameDelay`: -1, 0 and 10 give 100; 20 gives 20
  - `fitRect(480, 360, 156, 156, 'cover')` is `{x: -26, y: 0, width: 208, height: 156}`; `'contain'` is `{x: 0, y: 19, width: 156, height: 117}`
  - `roundCorners`: corner alpha 0, centre and edge midpoints unchanged, all four corners mirror each other, radius 0 changes nothing, transparent pixels stay transparent
  - `normalizePath`: spaces and line breaks trimmed, `~/a.gif`, `file:///tmp/a%20b.gif`, empty
- [x] **Step 2:** `node --test lib/gif.test.js` fails (module missing)
- [x] **Step 3:** Implement
- [x] **Step 4:** `npm test` passes in full
- [x] **Step 5:** Commit

### Task 2: Loading and frames

**Files:** Create `ui/gifFrames.js`

**Produces:**
- `async loadGif(path, {slotWidth, slotHeight, scale, fit, radius}, cancellable) -> GifFrames`; throws `GifError` with `kind` `missing`, `notGif` or `tooLarge`; passes a cancelled error through
- `GifFrames`: `count`, `frame(i) -> {bytes: GLib.Bytes, width, height, stride, delay}`; frames are made in order on first use and kept; the decoder is released after the last

- [x] **Step 1:** gjs check script in the scratchpad: 480x360, 1280x720, transparent, single-frame, cut-off, PNG renamed to .gif, missing file, folder. Fails (module missing)
- [x] **Step 2:** Implement: size check, one async read, `gifInfo`, `isTooLarge`, then `PixbufAnimation.new_from_stream_async` on the same bytes
- [x] **Step 3:** Script gives the expected frames or `kind` for each file
- [x] **Step 4:** Commit

### Task 3: Widget, settings and wiring

**Files:** Create `widgets/gif.js`; modify the schema, `extension.js`, `prefs.js`

**Produces:** `GifWidget(cornerRadius, theme, shape)` with `showStatus(state)`, `play(frames, {animate, fit})`, `stop()`, `setShape`, `setCornerRadius`, `setTheme`, `destroy`, and `position-changed`

- [x] **Step 1:** Schema keys as in the spec (`<choices>` for shape and fit); strict dry run, then compile
- [x] **Step 2:** Widget: card, 6px frame, slot, status drawing with exact sizes from the visual spec, one-shot frame timer, drag code as in the other widgets
- [x] **Step 3:** `extension.js`: load on enable and on change, cancel the previous load, 300 ms radius delay, `enable-animations` watcher, nothing loaded while the switch is off, full cleanup in `disable()`
- [x] **Step 4:** Preferences: switch, location box with Browse (`Gtk.FileDialog`, GIF filter), Shape, Fit, Reload
- [x] **Step 5:** `node --check` on changed files, `npm test`
- [x] **Step 6:** Commit

### Task 4: Check in a real GNOME Shell

Run the extension in a separate headless GNOME Shell (own home, session bus and runtime folders), with screenshots.

- [x] **Step 1:** Every state, both shapes, both themes, compared with `docs/design/gif/references/png/`
- [x] **Step 2:** Playing: cover and contain, radius 0, 22 and 40, a transparent GIF; two screenshots at different times differ
- [x] **Step 3:** Change file, shape and radius while loading; disable while loading; turn animations off. No errors in the log
- [x] **Step 4:** Shell memory is stable after 20 reloads
- [x] **Step 5:** Fix what this finds, test first where it is logic

### Task 5: Documents and review

- [x] **Step 1:** README, CLAUDE.md, and a note in both `docs/design/gif/` files that this design replaces their web link parts
- [x] **Step 2:** One independent review of the whole change; fix confirmed problems
- [x] **Step 3:** Tick this plan, commit, ask before pushing
- [ ] **Step 4:** The user checks it on the real desktop

## Changes made while building

- `gifInfo` also returns `delays` and `end`. GdkPixbuf versions report short
  delays differently, and only the checked part of the file is decoded.
- `hasGifSignature` was added so a damaged GIF says "Could not load GIF"
  rather than "Not a GIF".
- With animations off, `loadGif` takes `animate: false` and makes one frame,
  so `play(frames, fit)` needs no such option and the decoder is freed.
- The review found two bugs with other GdkPixbuf versions (a missing last
  frame on 2.44.0 to 2.44.4; reading past the checked part on 2.42). Both
  are fixed and checked on 2.42.12, 2.44.4 and 2.44.8.
