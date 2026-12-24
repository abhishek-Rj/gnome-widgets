# gnome-widgets

GNOME Shell extension(s) that bring macOS-style ("Macintosh"/Notification
Center era) floating widgets to the GNOME desktop: a clock, a GitHub
contribution graph, a photo booth, a calendar, screen time, and a GIF
player — cards inspired by macOS widget design.

## Environment

- Developed on GNOME Shell 51.2, Wayland (not X11). `metadata.json`
  declares 45 to 51: 45 is the floor (ES modules, `Adw.SwitchRow`), 46 was
  reported working by another user, the rest were checked only by reading
  GNOME's source. Don't use an API newer than 45 without a fallback. Screen
  time data exists only from 48.
- Deployment: the extension directory is **symlinked** into
  `~/.local/share/gnome-shell/extensions/<uuid>`, not copied. Never `cp`
  built output there — always `ln -s`.
- `schemas/gschemas.compiled` is a generated build artifact,
  git-ignored on purpose — but the extension (including its prefs
  window) can't read any GSettings key without it, and nothing
  regenerates it automatically since there's no install/build step in
  this symlinked setup. Run `glib-compile-schemas schemas/` after a
  fresh clone and after any edit to the `.gschema.xml` file, or prefs
  fails with "Failed to open file .../gschemas.compiled".
- Tracked with git from the start; see commit convention below.

## Planned widgets (v1 build order)

1. Clock
2. GitHub contribution graph
3. Photo booth
4. Calendar

After v1:

5. Screen time (built): `docs/design/screentime/SCREENTIME_DESIGN.md`
6. GIF (built): `docs/design/gif/GIFWIDGET_DESIGN.md`

Read the matching spec and its `*_CLAUDE.md` before changing either.
Both specs ask for an always-on blur with no solid fallback; the
project-wide card decision below (blur only through Blur my Shell, solid
otherwise) wins over that.

Decided with the user for the GIF widget, overriding its spec: the GIF is
a local file chosen in preferences, never downloaded. Frames are resized
once and kept in memory, not saved to disk.

## Architecture (decided)

- One unified extension (`gnome-widgets@abhishekraj.xyz`), not one per
  widget.
- Widgets are actors attached to `Main.layoutManager._backgroundGroup`
  — same layer as desktop icons, behind normal windows. Not a
  slide-out panel, not `addChrome()` (that's the UI/overlay layer,
  above windows).
- Blur is optional and comes from the Blur my Shell extension (see
  Visual design below). Without it, cards are solid-color.
- Widgets are **freely draggable anywhere** on the desktop (always-live
  dragging, no separate "rearrange mode"); position persists to
  GSettings and is restored on login.
- Corner roundness is **one global, user-adjustable GSettings setting**
  (0–40px), not fixed, not per-widget.
- Every widget auto-follows the system light/dark preference
  (`org.gnome.desktop.interface`'s `color-scheme`) live — no manual
  override in v1.
- Coexists with Desktop Icons NG (DING): a widget drag is rejected
  (snaps back) if it would land on a cell DING considers occupied.
- Single monitor only for v1.

Full rationale: `docs/superpowers/specs/2026-12-20-gnome-widgets-architecture-design.md`.

## Visual design

Every widget has a folder in `docs/design/` (`calendar`, `clock`, `github`,
`photo`, `screentime`, `gif`) with the same contents: `<NAME>_DESIGN.md`
(exact specification), `<NAME>_CLAUDE.md` (short context) and `references/`
(tokens, renders, source). Read the widget's folder before writing or
changing its look, and give any new widget a folder like these.
`docs/design/DESIGN.md` holds only the shared rules, and
`docs/design/overview/` the pictures of the first four together.

The first four widgets' design package was authored independently of this project's
already-built architecture and had its own opinions on a few points.
Where the two disagreed, these were resolved explicitly with the user —
**the architecture decisions above win**, not the design package's
defaults:

- Widgets stay freely draggable; the design package's "non-interactive,
  snapped to a 168px grid" suggestion was not adopted.
- Corner radius stays the adjustable global GSettings setting; the
  design package's fixed, non-configurable 22px was not adopted.
- The photo widget's source stays hardcoded to `~/Pictures/gallery/`,
  random pick only; the design package's configurable folder was not
  adopted. Its configurable rotation interval was, later, at the user's
  request (`photo-rotation-interval`, 5-3600 seconds, default 15).
- Build order stays Clock → GitHub graph → Photo booth → Calendar; the
  design package's suggested Clock → Calendar → Graph → Photo was not
  adopted.
- Our own blur is dropped, project-wide; the design package's
  "translucent surface, background blur always on, no opaque variant"
  rule was not adopted. `Shell.BlurEffect` turned out to break on this
  system in ways not worth continuing to chase (see `docs/design/DESIGN.md`
  section 1) — cards are solid-color instead (`#1f1f1f` dark, `#f2f2f2`
  light). Corner rounding still works, now via plain CSS `border-radius`
  (no blur to fight with, so no custom mask/clip effect is needed either).
- Blur came back, at the user's request, through Blur my Shell's
  documented opt-in: `ui/overlay.js` gives each card the class
  `bms-popup-blur-target` while `blur-enabled` is on (default), and Blur my Shell adds `bms-popup-blurred`
  while it is blurring behind it. Only then does `stylesheet.css` use the
  see-through colors (0.75 light, 0.35 dark). 0.88/0.84 was tried first;
  the user could not see any blur. Secondary text is harder to read on
  very bright wallpapers as a result. The opt-in is meant for popups
  and follows its "Popups" settings; it reaches our cards because it
  also scans `global.window_group`. Do not copy its code (GPL-3, ours is
  MIT) or use its internals (`global.blur_my_shell`).

Everything else in the design package (colors, typography, exact
geometry, the clock's tick-ring coordinates, theme behavior) applies as
specified and supersedes the original rougher `~/Pictures/inspo/`
references for visual decisions.

Two further user corrections after seeing the clock live, also recorded
in `docs/design/clock/CLOCK_DESIGN.md` directly:

- The tick ring lights up per **second**, not per minute (one more tick
  live every second, resetting each minute) — overriding the design
  package's "update once a minute, no seconds" rule.
- Digit font size is **not** trusted from the design package's fixed
  76px/64px numbers alone — the implementation measures the actual
  rendered text with the real installed font and shrinks it until it
  clears the tick ring, since the installed font can render wider than
  assumed.
- The tick ring's own corner curvature is **not** fixed at the design's
  22px-radius assumption either — `lib/clockTicks.js`'s
  `computeClockTicks(radius)` recomputes all 60 tick positions for
  whatever corner-radius is live, since a mismatch between the card's
  actual rounded corner and a fixed tick-ring corner showed up as
  visibly wrong-angled ticks right at the corners.
- The clock's digit font-family/weight (Barlow Condensed Bold) is
  forced explicitly in code (`widgets/clock.js`'s `_drawDigits`)
  rather than left to the CSS `font-family` cascade — CSS alone did
  not reliably apply it in testing.
- The calendar's text is likewise forced in code to the bundled Inter
  Bold (`assets/fonts/Inter_18pt-Bold.ttf`, whose family name is
  `Inter 18pt`), all of it bold, with 12px padding instead of the
  design's 16px at the user's request.
- Blur was dropped (see Visual design above) after `Shell.BlurEffect`
  combined with corner rounding in ways that, on this system, either
  left a visible artifact at the corners or silently stopped blurring
  anything (two different custom masking/clip approaches were tried and
  live-tested; the second one made the whole widget invisible on
  restart). Do not go back to `Shell.BlurEffect`; Blur my Shell rounds
  the blur in its own shader, which is why that way works.

## Project layout

```
metadata.json          extension manifest
extension.js           Extension subclass: enable()/disable()
prefs.js               preferences window (checkbox list, corner-radius slider)
schemas/               GSettings schema (source XML, compiled output is gitignored)
lib/                   pure, framework-free logic + its unit tests
ui/                    GNOME Shell glue: overlay layer, theme watcher, DING interop
widgets/               clock, githubGraph, photoBooth, calendar, screenTime, gif
scripts/install.sh     schema compile + symlink + font installer
scripts/uninstall.sh   reverses install.sh
docs/                  design docs, specs, and implementation plans
```

## Commit convention

Every commit has a descriptive title plus a body explaining what
changed and why, relative to the previous state. Prefix the title with
one of:

- `feat:` — a new capability or new widget
- `add:` — a new supporting piece (asset, dependency, scaffold) that
  isn't itself a user-facing feature
- `improve:` — an enhancement to something that already exists
- `fix:` — a bug fix
- `docs:` — documentation only (this file, `docs/`)
- `chore:` — repo maintenance (tooling, config, renames) with no
  behavior change

Example:

```
feat: add clock widget with analog/digital toggle

Adds the first widget: a macOS-style clock card. Renders via St.Widget,
blurred with Shell.BlurEffect. No settings UI yet — toggle is hardcoded.
```

## Status

Foundation + Clock widget implemented and in line with
`docs/design/DESIGN.md`'s exact spec (blur dropped, see Visual design
above). GitHub contribution graph widget implemented: public no-auth
scrape of `github.com/users/<username>/contributions`
(`lib/githubContributions.js`, `ui/githubFetch.js`), disk-cached and
refreshed on a timer plus a debounced username-change trigger and a
manual "Refresh now" button, rendered via `widgets/githubGraph.js`. Not
yet live-verified end-to-end (requires a session restart). Photo booth
widget implemented: hardcoded `~/Pictures/gallery/` source, rotation
every 15 seconds by default (adjustable in prefs) with a 400ms cross-fade, photos decoded once and cached as
small thumbnails under `~/.cache/gnome-widgets/photo-thumbs/`
(`lib/photoRotation.js`, `ui/photoLibrary.js`, `ui/photoThumbnails.js`,
`widgets/photoBooth.js`). Not yet live-verified end-to-end (requires a
session restart). Calendar widget implemented: current month, today
circled in red, self-contained and self-redrawing on a 60-second timer
like the clock widget, no network or disk state of its own
(`lib/calendarGrid.js`, `widgets/calendar.js`). Not yet live-verified
end-to-end (requires a session restart). All four v1 widgets are now
implemented.

Screen time widget implemented: daily average and a bar per day for the
current week, read once a minute from GNOME Shell's own private record,
`~/.local/share/gnome-shell/session-active-history.json`
(`lib/screenTime.js`, `ui/screenTimeHistory.js`, `widgets/screenTime.js`).
Never write to that file. Its format is the same in 48 to 51; recheck it
before supporting a new GNOME version. The longest day of the week sets the chart scale. Rendered
correctly in a headless GNOME Shell 51.2; not yet confirmed on the user's
desktop.

GIF widget implemented: one local file, square or wide (`lib/gif.js`,
`ui/gifFrames.js`, `widgets/gif.js`; settings and loading in
`extension.js`). `gifInfo()` reads size, frame count and delays from the
file itself, before decoding: it refuses files that need too much memory,
and GdkPixbuf versions report different delays. St does not clip a child
to a rounded shape, so the corners are cut into each frame's alpha. Never
log the file's location. Rendered correctly in a headless GNOME Shell
51.2 at 100 to 200% scaling; not yet confirmed on the user's desktop.

To check UI without a logout, run a throwaway Shell with its own `HOME`,
`XDG_*` folders and `GSETTINGS_BACKEND=keyfile`, never the user's:
`dbus-run-session -- gnome-shell --headless --wayland --no-x11
--virtual-monitor 1000x640`, plus a helper extension that takes a
`Shell.Screenshot` and calls `global.context.terminate()`. Dragging and
real monitors still need the user.
