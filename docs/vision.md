# Vision & direction

Captured from early-stage conversation, before any implementation. This
is context and intent, not a spec — update it as decisions firm up.

## What we're building

GNOME Shell extension(s) that bring macOS-style desktop widgets to
GNOME. Design inspiration is explicitly macOS/Macintosh widgets (the
Notification Center widget gallery era): rounded cards, clean minimal
layout, translucent/blurred backgrounds.

## Planned widgets (in order)

1. **Clock**
2. **GitHub contribution graph** — renders the user's GitHub
   contribution graph.
3. **Photo booth**
4. **Calendar**

No functional spec for any of these yet — details to be worked out
widget by widget.

## Environment & constraints

- GNOME Shell 51.2, Wayland.
- Deployed via symlink into
  `~/.local/share/gnome-shell/extensions/<uuid>`, never copied.
- Git-tracked from the start, with a structured commit convention (see
  `CLAUDE.md`).

## Translucency / blur — open question

The user has "Blur My Shell" installed and sees it as a candidate blur
engine. Two realistic paths, not yet decided:

- **Native `Shell.BlurEffect`** — GNOME Shell has had a built-in
  GPU blur effect since 3.36 that any extension can apply directly to
  its own actors. Zero external dependency; works whether or not Blur
  My Shell is installed.
- **Depend on Blur My Shell** — only viable if it exposes a usable
  API/DBus interface for a third-party actor to hook into; unconfirmed.
  If it doesn't, native `Shell.BlurEffect` is the fallback regardless.

## Rendering approach — open question

GNOME doesn't have a native "desktop widget" layer like macOS Dashboard
or Notification Center. Candidate approaches:

- **Slide-out panel** — a panel indicator that reveals a blurred
  sidebar of widget cards, matching how macOS Big Sur's Notification
  Center actually works (click an icon, panel slides in). Fully native
  GNOME Shell extension APIs (`St`, `PopupMenu`), most robust across
  GNOME updates.
- **Persistent desktop-pinned overlay** — widgets sit directly on the
  desktop background layer, always visible (closer to the "always
  there" feel), similar to how the Desktop Icons NG extension places
  icons. Trickier z-ordering with normal windows.
- **Standalone layer-shell app(s)** — separate GTK4 windows pinned to
  the desktop via wlr-layer-shell, run outside the gnome-shell process.
  Most visual flexibility, but not really "part of" a GNOME Shell
  extension, and mutter's layer-shell support needs verifying on this
  GNOME version.

## Extension structure — open question

- **One unified extension** (`gnome-widgets@abhishekraj.xyz`) housing
  all widgets as internal modules — one UUID, one settings schema, one
  thing to symlink.
- **One extension per widget** — independently enable/disable/update
  each, at the cost of more boilerplate and more symlinks.

## Visual reference

The user supplied reference screenshots at `~/Pictures/inspo/` — one
per widget, all actual macOS/iOS widget gallery captures:

- `clock.png` — rounded-square card, big bold digital time, small
  tick marks around the border like a clock face.
- `github-graph.png` — a GitHub-style contribution heatmap grid of
  green squares on a plain card.
- `calendar.png` — a month grid with the current day circled in red,
  month name in red at the top.
- `photo-booth.png` — a single photo filling a rounded-square card.

Common thread across all four: rounded-square cards, minimal chrome,
bold/clean typography, soft drop shadow. This is the look each
widget's own spec should match, on top of the translucent blurred
background already decided in the architecture doc.

## Photo booth — data source (captured ahead of its own spec)

The photo booth widget must only ever show images from
`~/Pictures/gallery/` (a folder inside the user's Pictures directory,
separate from `~/Pictures/inspo/` which is design reference only, not
widget content) — picking one at random from whatever is in there,
nothing from anywhere else. The `gallery` folder doesn't exist yet;
this is a note for when the photo booth widget's own functional spec
gets written (it's 3rd in the build order, after the GitHub widget).

## Process notes

- Grill-me / clarifying-question passes are expected throughout — ask
  rather than assume on anything architectural.
