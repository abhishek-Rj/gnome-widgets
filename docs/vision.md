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

## Process notes

- Grill-me / clarifying-question passes are expected throughout — ask
  rather than assume on anything architectural.
