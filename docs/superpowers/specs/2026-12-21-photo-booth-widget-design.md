# Photo booth widget — design

## Intent

A macOS-style photo-frame desktop widget that rotates randomly through
the user's own photos in `~/Pictures/gallery/`. Third widget in the v1
build order (after Clock and the GitHub contribution graph).

## Goals

- A 168x168 card containing a 156x156 "cover"-cropped photo, inset 6px
  from the card's own edge.
- Rotate to a new random photo from the folder every 15 seconds
  by default (adjustable in prefs, see Decided),
  cross-fading over 400ms.
- Never show the same photo twice in a row when more than one photo
  exists in the folder.
- Degrade gracefully to an empty frame (no picture, no crash, no
  placeholder art) when the folder is empty, missing, or has no
  decodable images in it — and keep checking on the same timer so
  photos added later show up without a restart.
- Mirror the existing widgets' drag / collision / position-persistence
  / corner-radius / theme contract exactly (same shape as
  `widgets/clock.js` and `widgets/githubGraph.js`).

## Non-goals

- No configurable folder path anywhere in prefs
  (`CLAUDE.md`'s explicit override of the original design package).
- No captions, overlays, click-to-advance, or any interactivity beyond
  the existing free dragging (DESIGN.md §9: "No caption, no overlay";
  §10: "Widgets are not interactive in v1").
- No recursive folder scanning — only direct files in
  `~/Pictures/gallery/`.
- No EXIF-based orientation correction, no filters/editing.

## Anti-goals

Things that would mean this went wrong even if it technically "works":

- Crashing, or spamming the journal, when the folder is empty,
  missing, or unreadable.
- Visibly repeating the same photo back-to-back when others are
  available.
- A cross-fade glitch that leaves two photos overlapping indefinitely,
  or a visible flash of the unstyled frame between photos.
- Loading full-resolution, multi-megabyte photos unscaled on every
  rotation, causing a visible stutter.

## Constraints

Carried verbatim from `CLAUDE.md` / `docs/design/DESIGN.md`:

- 168x168 unit size (DESIGN.md §3, §9).
- Hardcoded source `~/Pictures/gallery/`, random pick only, no
  configurable folder (`CLAUDE.md` override).
- Picture content box 156x156, `object-fit: cover`, centred (DESIGN.md
  §9).
- Frame inset 6px (DESIGN.md §9).
- Cross-fade 400ms (DESIGN.md §9).
- Outer corner radius is the shared adjustable GSettings
  `corner-radius` (`CLAUDE.md` architecture), not DESIGN.md's fixed 22.
- Blur dropped project-wide; every widget's outer card is the existing
  solid `.gw-card` class (`CLAUDE.md`).
- No caption, no overlay, not interactive beyond dragging (DESIGN.md
  §9-10).

## Approaches considered (image display)

**Revised during implementation** (see "What was actually built" below)
— the disk-cache decision (next section) means every shown photo already
has a small PNG file sitting on disk by the time it's displayed, which
quietly undoes the reason approach 1 was first rejected.

1. **St.Widget CSS `background-image`.** Originally rejected: St's CSS
   subset doesn't reliably support cover-style cropping, and swapping
   the image per rotation would need a temp file or data URI; clumsy
   and undocumented for this St version. **This objection no longer
   applies once the thumbnail disk cache (below) exists** — the cached
   file *is* the temp file, already on disk, already keyed and
   invalidated correctly. Re-examined and adopted; see "What was
   actually built."
2. **GdkPixbuf → Clutter.Image, manual cover-crop via an oversized,
   clipped child actor.** Originally chosen. `Clutter.Image` turned out
   not to exist in this mutter version's typelib at all; `St.ImageContent`
   was the real replacement, but after getting its non-obvious call
   signature working, a live-source read of St's own paint code
   (`st-theme-node-drawing.c`) showed `border-radius` only shapes an
   actor's *own* background painting, not a child actor's content —
   so the picture would never actually round, only crop. Abandoned in
   favor of approach 1 once that was known.
3. **A thumbnailer or pixel-level crop math on the decoded buffer.**
   Rejected: more code for the same visual result that `background-size:
   cover` already gives for free once approach 1 was back on the table.

### What was actually built (revised from the plan's Task 4)

The implementation plan's Task 4 first built approach 2
(`St.ImageContent` + `Cogl.PixelFormat.set_bytes`, with the exact call
chain confirmed by reading GNOME Shell's `js/ui/screenshot.js`). A
whole-branch review then caught that this never actually rounds the
photo's corners, and a follow-up read of St's real paint source
(`st-theme-node-drawing.c`'s comment block on how CSS background-image,
background-color, and border-radius interact, plus `ST_BACKGROUND_SIZE_COVER`
in `st-theme-node.c`) confirmed `background-image: url("file://...");
background-size: cover; border-radius: <px>;` rounds *and* crops
correctly — the same proven mechanism `.gw-card`'s own background
already uses, instead of a parallel, never-live-tested one. Switching to
it also let `ui/photoThumbnails.js`'s `getThumbnail` return the cached
thumbnail's file path directly rather than a decoded pixbuf (a
cache-hit no longer needs to decode anything at all, not even the small
cached PNG), and made `computeCoverLayout` dead code, since `cover`
sizing is now native CSS rather than manual geometry. See the plan's
ledger (`.superpowers/sdd/2026-12-21-photo-booth-widget/progress.md`)
for the full trail.

### Decode strategy (added after a builder-check flagged this as unsettled)

The anti-goals rule out blocking the compositor on every rotation, but
decoding *how* was left open. Measured directly on this system before
deciding, against real phone-camera photos (9248x6936, 16-18MB JPEGs,
the realistic worst case for a personal gallery folder):

- **Synchronous full decode:** ~400-600ms. Confirmed unacceptable —
  that's a visible freeze of the whole compositor, not just the widget,
  since this runs in GNOME Shell's own process.
- **`GdkPixbuf.Pixbuf.new_from_file_at_scale` (decode "at scale")
  instead of full-size:** no faster, sometimes slower (580ms on the
  same file). This system's JPEG loader does not do scale-aware
  decoding — it decodes full-size and downsamples after. Scale-on-load
  is not a mitigation here.
- **`GdkPixbuf.Pixbuf.new_from_stream_async` /
  `new_from_stream_finish`:** measured directly with a `GLib.timeout_add`
  tick running every 20ms alongside it — **0 ticks fired during a
  464ms decode.** The async API's callback shape does not mean the
  decode itself yields to the main loop; it still blocks it for the
  full duration.
- **`Gio.Task.run_in_thread` doing the GdkPixbuf call on a worker
  thread:** **segfaults** (confirmed, exit via SIGSEGV). GJS's JS
  engine is not safe to make arbitrary GI calls from off the main
  thread this way. Not viable.

None of the "make the decode itself cheaper or non-blocking" options
work in this environment. The viable fix is **decode once, ever, per
photo, then cache the small result on disk** — the same disk-cache
shape this project already uses for the GitHub widget
(`ui/githubFetch.js`'s `loadCache`/`saveCache`), applied here to
pre-scaled thumbnails instead of JSON:

- On a rotation tick, before showing a candidate photo: look for a
  cached thumbnail at `~/.cache/gnome-widgets/photo-thumbs/<key>.png`,
  keyed by a hash of the source path **and its mtime** (so replacing a
  file at the same path invalidates the old thumbnail). Pure, testable:
  `photoThumbnailFileName(sourcePath, mtimeSeconds) -> string`.
  Loading an already-small cached PNG is fast (confirmed: a 256KB,
  already-modest source photo decodes in ~25ms; a cached ~320px
  thumbnail is smaller still).
- On a cache miss (a photo never seen before), decode it at scale
  (`new_from_file_at_scale`, long edge capped at 320px) and write the
  scaled result to the cache. This is the one remaining blocking
  moment — accepted, because it happens once per unique photo ever
  (the cache persists across rotations and restarts), not once per
  rotation tick, and a new-photo cache miss only ever affects the
  rotation that happens to land on that specific new file.
- This mirrors `ui/githubFetch.js`'s existing cache-or-fetch shape
  closely enough to read as the same pattern, not a new one.

## Decided (the "how", this session)

- First photo renders immediately on construction (same tick the widget
  is created), not after waiting for the first rotation interval to
  elapse — same precedent as the clock (paints before its first 1s
  tick) and the GitHub graph (`extension.js` renders cached data
  immediately specifically so a configured widget never sits blank
  waiting for its timer).
- Rotation interval: **15 seconds** by default. **Revised 2026-12-22**
  at the user's request: originally hardcoded, now adjustable in prefs
  from 5 to 3600 seconds. A change restarts the timer immediately; the
  current photo stays until the new interval ends.
- Pick: pure, testable: `pickNextPhoto(files, currentFile) -> string | null`.
  - `files.length === 0` → returns `null` (empty/unreadable folder; the
    orchestrator renders the empty frame).
  - `files.length === 1` → returns that one file, even if it's already
    `currentFile` — never excludes the only candidate just to satisfy
    "don't repeat," which would leave nothing to pick from.
  - `files.length > 1` → uniform random choice excluding `currentFile`
    from the candidate pool, so it never repeats back-to-back.
  - The orchestrator, not this function, is what skips the visual
    rotation when the result equals `currentFile` (the one-photo case):
    on a tick, if `pickNextPhoto(...)` returns the same file that's
    already showing, don't re-decode, re-cache, or re-run the
    cross-fade — leave the current render alone. This keeps a
    single-photo gallery static (no pointless fade-into-itself every
    tick) without making the picker itself return `null` for a
    case that genuinely has a photo to show.
- Candidate filtering: filenames matching common raster extensions
  (`.png .jpg .jpeg .webp .gif .bmp`, case-insensitive). Pure,
  testable: `isImageFile(filename)`.
- Cover-fit geometry: handled natively by St's own CSS
  `background-size: cover`, not manual geometry (see "What was
  actually built" above) — each cross-fade layer is simply sized to
  fill the 156x156 box, and `background-size: cover` scales and crops
  the image to fill it, preserving aspect ratio, the same way a
  browser's `background-size: cover` would.
- Inner picture radius: pure, testable: `photoInnerRadius(outerRadius)
  -> number`, `Math.max(0, outerRadius - 6)` — recomputed from the live
  adjustable corner-radius, same precedent as `lib/clockTicks.js`'s
  `computeClockTicks(radius)`.
- Empty/unreadable folder: render the frame with no picture content
  (just the `.gw-card` background, no special placeholder graphic —
  same philosophy as the GitHub graph's "just empty dots" decision),
  keep the rotation timer running so photos added later appear without
  a restart.
- A file that fails to decode (corrupt, truncated, unsupported despite
  its extension) is treated as absent for that rotation: catch, don't
  crash, let the next timer tick try a different pick rather than
  looping immediately on the same folder listing.
- GSettings: `photo-enabled` (bool, default `false` — same reasoning as
  the GitHub widget: needs the user's own content in place first to be
  useful), `photo-x` / `photo-y` (int, default `-1`),
  `photo-rotation-interval` (int, 5-3600, default `15`). No folder key.
- Default spawn position: `(224, 40)` — right of the clock, clear of
  the GitHub graph's row at `(40, 228)`.
- Outer card reuses the existing `.gw-card` / `.gw-theme-light` /
  `.gw-theme-dark` classes verbatim; no new CSS token for a separate
  `--photo-frame` color, since that token assumed blur and blur is
  dropped everywhere else.

## What's left to the builder

- Exact file layout within `lib/` / `ui/` / `widgets/` (mirroring the
  GitHub widget's split between pure logic, GI-dependent helpers, and
  the widget itself).
- The exact image-display mechanism — resolved during implementation;
  see "What was actually built" above.
- Whether the two cross-fade actors are both always present (simpler
  state machine) or created/destroyed per rotation (less memory, more
  churn) — built as always-present; no visible difference either way.
- Exact widget class structure (`GObject.registerClass` shape) —
  mirrors `widgets/clock.js` / `widgets/githubGraph.js`.
