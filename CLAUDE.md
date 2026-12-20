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

## Planned widgets (v1 scope)

1. Clock
2. GitHub contribution graph
3. Photo booth
4. Calendar

Design direction: modeled on macOS widgets (rounded cards, translucent /
blurred backgrounds, minimal chrome). See `docs/vision.md` for the full
context and open design questions (rendering approach, extension
structure, blur mechanism) — those are being settled before any widget
code is written.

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

Project scaffolding only. No widget code yet — architecture decisions
(how widgets render on screen, one extension vs. one per widget, blur
mechanism) are still open; see `docs/vision.md`.
