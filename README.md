# gnome-widgets

macOS-style floating desktop widgets for GNOME Shell: a clock, a GitHub
contribution graph, a photo booth, and a calendar — solid-color cards
that live directly on the desktop, always visible, at the same layer
as desktop icons.

> **Status:** early development. Foundation, Clock, and GitHub
> contribution graph widgets implemented; Photo booth and Calendar are
> not started yet.

## How it works

- One unified GNOME Shell extension (`gnome-widgets@abhishekraj.xyz`),
  not one extension per widget.
- Widgets render as actors attached to GNOME Shell's background layer
  (`Main.layoutManager._backgroundGroup`), so they sit *behind* normal
  windows, like desktop icons — not in a slide-out panel.
- Cards are solid-color, not blurred — `Shell.BlurEffect` broke in
  combination with corner rounding on the dev system, so blur was
  dropped (see `CLAUDE.md`).
- Widgets are freely draggable anywhere on the desktop; position is
  persisted to GSettings and restored on login.
- A central preferences panel (checkbox list) controls which widgets
  are visible. Hiding a widget never loses its saved position.
- Every widget follows GNOME's system light/dark preference live.
- Corner roundness is one global setting shared by all widgets.
- Coexists with Desktop Icons NG (DING): widgets are never dropped onto
  an occupied icon cell.

See `docs/superpowers/specs/2026-12-20-gnome-widgets-architecture-design.md`
for the full architecture rationale, and `docs/superpowers/plans/` for the
implementation plans this was built from.

## Design

The finalized visual spec for all four widgets lives in
[`docs/design/DESIGN.md`](docs/design/DESIGN.md) — exact geometry, color
tokens (light + dark), typography, and per-widget rules. Reference
renders (2x, on a stand-in wallpaper so the blur has something to show):

![All four widgets, dark theme](docs/design/references/png/strip-dark.png)

| Widget | Light | Dark |
|---|---|---|
| Calendar | ![Calendar light](docs/design/references/png/calendar-light.png) | ![Calendar dark](docs/design/references/png/calendar-dark.png) |
| Clock | ![Clock light](docs/design/references/png/clock-light.png) | ![Clock dark](docs/design/references/png/clock-dark.png) |
| GitHub graph | ![Graph light](docs/design/references/png/graph-light.png) | ![Graph dark](docs/design/references/png/graph-dark.png) |
| Photo | ![Photo light](docs/design/references/png/photo-light.png) | ![Photo dark](docs/design/references/png/photo-dark.png) |

`docs/design/references/` also has the raw design tokens
(`tokens.css`/`tokens.json`), exact clock tick-mark coordinates
(`clock-ticks.json`), and the design file as authored
(`source/*.dc.html`).

## Requirements

- GNOME Shell 51.x, Wayland.
- No npm dependencies for the extension itself. Node.js is only needed
  to run the pure-logic unit tests in `lib/`.

## Install (development)

The extension directory is **symlinked** into GNOME Shell's extensions
folder — never copied:

```bash
bash scripts/install.sh
gnome-extensions enable gnome-widgets@abhishekraj.xyz
```

`scripts/install.sh` compiles the GSettings schema and creates (or
repairs) the symlink from
`~/.local/share/gnome-shell/extensions/gnome-widgets@abhishekraj.xyz`
to this repo.

**Note:** GNOME Shell only picks up a brand-new extension, or any edit
to an existing extension's code, after a full session restart
(log out, log back in — there is no in-place reload on Wayland). Run
`scripts/install.sh`, then log out/in, then enable it.

## Running tests

Pure logic (drag-threshold math, rectangle overlap, theme resolution,
clock time formatting) lives in `lib/` and is covered by Node's built-in
test runner — no GNOME session required:

```bash
npm test
```

Everything that touches live GNOME Shell UI (actor rendering,
`Shell.BlurEffect`, GSettings, system theme, Desktop Icons NG) is glue
code that can only be verified by hand in a real session.

## Commit convention

Every commit has a descriptive title plus a body explaining what
changed and why. Title prefixes:

| Prefix      | Meaning                                                  |
|-------------|-----------------------------------------------------------|
| `feat:`     | a new capability or new widget                            |
| `add:`      | a new supporting piece (asset, dependency, scaffold)       |
| `improve:`  | an enhancement to something that already exists            |
| `fix:`      | a bug fix                                                  |
| `docs:`     | documentation only                                         |
| `chore:`    | repo maintenance, no behavior change                       |

## Project layout

```
metadata.json       extension manifest
extension.js        Extension subclass: enable()/disable()
prefs.js            preferences window (checkbox list, corner-radius slider)
schemas/            GSettings schema (source XML, compiled output is gitignored)
lib/                pure, framework-free logic + its unit tests
ui/                 GNOME Shell glue: overlay layer, theme watcher, DING interop
widgets/            individual widget implementations (clock, ...)
scripts/install.sh  schema compile + symlink installer
docs/                design docs, specs, and implementation plans
```
