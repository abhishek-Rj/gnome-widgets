# gnome-widgets

GNOME Shell extension(s) that bring macOS-style ("Macintosh"/Notification
Center era) floating widgets to the GNOME desktop: a clock, a GitHub
contribution graph, a photo booth, and a calendar — translucent/blurred
cards, inspired by macOS widget design.

## Environment

- Target: GNOME Shell 51.2, Wayland (not X11).
- Deployment: the extension directory is **symlinked** into
  `~/.local/share/gnome-shell/extensions/<uuid>`, not copied. Never `cp`
  built output there — always `ln -s`.
- Tracked with git from the start; see commit convention below.

## Planned widgets (v1 build order)

1. Clock
2. GitHub contribution graph
3. Photo booth
4. Calendar

## Architecture (decided)

- One unified extension (`gnome-widgets@abhishekraj.xyz`), not one per
  widget.
- Widgets are actors attached to `Main.layoutManager._backgroundGroup`
  — same layer as desktop icons, behind normal windows. Not a
  slide-out panel, not `addChrome()` (that's the UI/overlay layer,
  above windows).
- Blur is native `Shell.BlurEffect` only (`mode: Shell.BlurMode.BACKGROUND`)
  — no dependency on "Blur My Shell" or any other extension.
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

`docs/design/DESIGN.md` is the finalized visual spec (geometry, color
tokens for light + dark, typography, exact per-widget rules) — read it,
and `docs/design/references/tokens.css`/`tokens.json`, before writing or
changing any widget's look. Reference renders are in
`docs/design/references/png/` and embedded in the README.

That design package was authored independently of this project's
already-built architecture and had its own opinions on a few points.
Where the two disagreed, these were resolved explicitly with the user —
**the architecture decisions above win**, not the design package's
defaults:

- Widgets stay freely draggable; the design package's "non-interactive,
  snapped to a 168px grid" suggestion was not adopted.
- Corner radius stays the adjustable global GSettings setting; the
  design package's fixed, non-configurable 22px was not adopted.
- The photo widget's source stays hardcoded to `~/Pictures/gallery/`,
  random pick only; the design package's "configurable folder +
  rotation interval" was not adopted.
- Build order stays Clock → GitHub graph → Photo booth → Calendar; the
  design package's suggested Clock → Calendar → Graph → Photo was not
  adopted.

Everything else in the design package (colors, typography, exact
geometry, the clock's tick-ring coordinates, blur being always-on with
no toggle, theme behavior) applies as specified and supersedes the
original rougher `~/Pictures/inspo/` references for visual decisions.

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

Foundation + Clock widget implemented (extension scaffold, GSettings
schema, overlay rendering, drag/drop + persistence, DING collision
avoidance, preferences checkbox, theme + corner-radius live reactivity).
Clock is being brought in line with `docs/design/DESIGN.md`'s exact
spec. GitHub graph, Photo booth, and Calendar are not started yet.
