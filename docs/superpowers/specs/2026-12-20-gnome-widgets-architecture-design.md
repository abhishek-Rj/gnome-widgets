# GNOME Widgets — Architecture Design

## Intent and why

Bring macOS-style desktop widgets to GNOME Shell: small translucent
cards (clock, GitHub contribution graph, photo booth, calendar) sitting
directly on the desktop, freely positionable, individually toggleable —
the classic macOS Dashboard / desktop-widget feel, not the modern
click-to-reveal Notification Center style. This was the user's original
vision for the project before any other approach was discussed;
motivation is personal desktop customization, no external deadline or
stakeholder.

## Goals

- Widgets render persistently on the GNOME desktop background layer:
  visible when the desktop is exposed, covered by open windows — the
  same visual tier desktop icons occupy.
- Each widget card has a translucent, blurred background using GNOME
  Shell's native `Shell.BlurEffect`.
- The user can drag any widget to any position on the desktop; the
  position persists across logout/reboot.
- A single, central preferences panel lists all widgets with a
  checkbox each, to show/hide. Hiding a widget only hides it — its
  position is remembered, and re-checking it restores it exactly where
  it was.
- Delivered as one unified GNOME Shell extension, UUID
  `gnome-widgets@abhishekraj.xyz`, symlinked (never copied) into
  `~/.local/share/gnome-shell/extensions/`.
- Runs on GNOME Shell 51.2, Wayland, single monitor.
- v1 widget set, built and landed one at a time in this order: Clock →
  GitHub contribution graph → Photo booth → Calendar.
- Widgets coexist cleanly with a desktop-icons extension (Desktop
  Icons NG / DING) if the user enables one later: neither occupies the
  other's space — no overlap between a widget and an icon grid cell,
  even though the two are separate, uncoordinated extensions.
- Every widget supports a light and a dark appearance, auto-following
  GNOME's own system light/dark preference (`org.gnome.desktop.interface`
  `color-scheme`) live — no manual per-widget or extension-wide override
  in v1.
- Every widget's corner roundness is controlled by one shared,
  global preferences setting (sharp to fully round) — not configured
  per widget.

## Non-goals (v1)

- No slide-out/panel-triggered UI — considered and explicitly rejected
  in favor of always-on-desktop.
- No dependency on the "Blur My Shell" extension — blur is native and
  self-contained.
- No per-widget resize handles or a snap/grid system among widgets
  themselves — widgets are free-floating at whatever pixel position
  they're dropped (the DING-collision rule above is a separate,
  narrower concern — avoiding a specific other extension's icons, not
  a general layout grid).
- No multi-monitor or dock/undock handling — the user runs single
  monitor only, so no bounds-checking on restore for v1.
- No cloud sync of layout or settings — local only.
- No X11 support — Wayland only, matching the user's actual session.

## Anti-goals

- A widget must not intercept clicks meant for the desktop or desktop
  icons when it isn't being interacted with — only its own card area
  captures drag/click events.
- A widget must never be dropped onto a desktop-icon grid cell that
  Desktop Icons NG (DING) considers occupied, if DING is installed and
  active — each stays confined to its own area, no overlap, even
  though neither extension knows about the other beyond this check.
- Must not silently fail to restore a widget's position on login — if
  saved state is unreadable or corrupt, fall back to a sane default
  position rather than breaking the extension.
- Hiding a widget must never be destructive — its saved position and
  settings always survive being hidden.

## Constraints

- GNOME Shell 51.2, Wayland only, single monitor.
- Deployment is by symlink, never copy, into
  `~/.local/share/gnome-shell/extensions/<uuid>`.
- Git-tracked, with the `feat`/`add`/`improve`/`fix`/`docs`/`chore`
  commit convention recorded in `CLAUDE.md`.
- Must stay inside GNOME Shell's normal extension model (GJS,
  St/Clutter) — no separate out-of-process app.

## Approaches considered

### Rendering surface

1. **Slide-out panel** (rejected) — a panel icon reveals a blurred
   sidebar of widgets, matching macOS's actual Notification Center
   behavior. Most robust against GNOME Shell API changes, but not what
   the user wants: they want widgets always on the desktop, not
   click-to-reveal.
2. **Persistent desktop-pinned overlay** (chosen) — St/Clutter actors
   added to GNOME Shell's background layer, below normal windows and
   above the wallpaper — the same tier desktop icons live on. Matches
   the user's original vision directly.
3. **Standalone layer-shell app(s)** (rejected) — same visual result as
   #2, but as a separate process outside the extension. More moving
   parts, unconfirmed wlr-layer-shell support in mutter at this
   version, and contradicts the project's premise of being built as a
   GNOME Shell extension.

### Extension structure

1. **Single unified extension** `gnome-widgets@abhishekraj.xyz` (chosen)
   — one UUID, one settings schema, one symlink; each widget is an
   internal module.
2. **One extension per widget** (rejected) — independent
   enable/disable/update per widget, at the cost of more boilerplate
   and more symlinks, for no benefit the user asked for.

### Blur mechanism

1. **Native `Shell.BlurEffect`** (chosen) — built into GNOME Shell
   since 3.36, applied directly to each widget's own actor. No external
   dependency; works whether or not Blur My Shell is installed.
2. **Depend on "Blur My Shell"** (rejected) — only viable if it exposes
   a third-party actor hook, which is unconfirmed; the native effect is
   simpler and guaranteed to work.

## Decided (the user's calls)

- Widgets are always-on-desktop, not panel-triggered.
- Freeform drag-and-drop positioning; position persists indefinitely
  (survives logout/reboot).
- Visibility control lives in one central preferences panel, as a
  checkbox list — not per-widget right-click menus.
- Hiding a widget just makes it disappear; its position is remembered;
  re-checking it restores it exactly where it was.
- Single unified extension.
- Native blur, no Blur My Shell dependency.
- v1 widgets, in build order: Clock → GitHub contribution graph →
  Photo booth → Calendar.
- Single monitor only — no bounds-checking/recovery logic for v1.
- **Always-live dragging**: click-and-hold anywhere on a widget's card
  can start a drag, at all times — no separate "rearrange mode."
- **Coexistence with DING**: if a desktop-icons extension is active,
  widgets and icons must not overlap. Each stays in its own area.
- **Theme**: auto-follow GNOME's system light/dark setting only, live,
  no manual override.
- **Corner radius**: one global setting shared by every widget, not
  per-widget.

## My calls (flagged for review)

- **Settings storage**: a GSettings schema
  (`org.gnome.shell.extensions.gnome-widgets`) with explicit keys per
  widget (e.g. `clock-enabled`, `clock-x`, `clock-y`, …) rather than a
  dynamic/JSON blob. Standard for GNOME extensions, inspectable with
  `dconf-editor`/`gsettings`, and the widget set is fixed and small
  enough that explicit keys stay manageable.
- **Preferences UI**: the modern GNOME 45+ extension prefs API
  (`ExtensionPreferences` + `Adw.PreferencesWindow`), opened the normal
  way (Extensions app or `gnome-extensions prefs`) — not a custom
  window of our own.
- **Where the overlay actors attach**: `Main.layoutManager`'s
  background group, the same tier desktop icons use — the exact API
  gets confirmed/spiked against GNOME Shell 51.2 directly during
  implementation rather than assumed here, since Shell's internal
  layout APIs shift between versions.
- **Click vs. drag disambiguation**: since dragging is always-live,
  each widget starts a drag only once the pointer moves past a small
  threshold (a few pixels) while the button is held; anything under
  that threshold is treated as a click to the widget's own content
  (e.g. a calendar date, a GitHub graph cell). Standard technique, not
  something that needs a design decision.
- **DING collision check**: read DING's own stored icon positions
  (its GSettings schema, e.g. `org.gnome.shell.extensions.ding`) to
  know which grid cells are occupied, only when DING is detected as
  installed/enabled; if it isn't, skip the check entirely. Default
  behavior on conflict: reject the drop and snap the widget back to
  its last valid position, rather than pushing it to a new spot
  automatically. Exact schema/keys to be confirmed against the
  installed DING version during implementation — flagged as a spike,
  not assumed here.

## What's left to the builder

- Each widget's own functional spec — what the clock shows, how the
  GitHub graph fetches/caches contribution data and whether it needs a
  token, how the photo booth gets camera access on Wayland/PipeWire,
  what the calendar's data source is. Out of scope here; written up one
  at a time, in build order, before each widget is implemented.
- Exact drag-and-drop implementation (Clutter drag action vs. manual
  button-press/motion handling).
- Visual sizing system for widget cards (fixed small/medium/large sizes
  vs. free sizing) — deferred to each widget's own spec.
- Fallback behavior for corrupt/missing saved positions, per the
  anti-goals above — exact default position TBD per widget.
