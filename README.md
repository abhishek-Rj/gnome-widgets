# gnome-widgets

macOS-style floating desktop widgets for GNOME Shell: a clock, a GitHub
contribution graph, a photo booth, a calendar, your screen time, and a
GIF player — cards that live directly on the desktop, always
visible, at the same layer as desktop icons.

> **Status:** early development. Foundation, Clock, GitHub contribution
> graph, Photo booth, Calendar, Screen time, and GIF widgets implemented.

## How it works

- One unified GNOME Shell extension (`gnome-widgets@abhishekraj.xyz`),
  not one extension per widget.
- Widgets render as actors attached to GNOME Shell's background layer
  (`Main.layoutManager._backgroundGroup`), so they sit *behind* normal
  windows, like desktop icons — not in a slide-out panel.
- Cards are solid-color by default. If the
  [Blur my Shell](https://extensions.gnome.org/extension/3193/blur-my-shell/)
  extension is enabled, with blur for popups turned on, they become
  see-through with the wallpaper blurred behind them. The
  strength follows its "Popups" settings, and the Blur switch in the
  preferences turns it off for the widgets only.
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

Each widget has its own folder in `docs/design/` with its specification
and a `references/` folder (design tokens, renders, and the design file as
authored). The rules they share are in
[`docs/design/DESIGN.md`](docs/design/DESIGN.md). Reference renders (2x,
on a stand-in wallpaper):

![All four widgets, dark theme](docs/design/overview/png/strip-dark.png)

| Widget | Light | Dark |
|---|---|---|
| Calendar ([spec](docs/design/calendar/CALENDAR_DESIGN.md)) | ![Calendar light](docs/design/calendar/references/png/calendar-light.png) | ![Calendar dark](docs/design/calendar/references/png/calendar-dark.png) |
| Clock ([spec](docs/design/clock/CLOCK_DESIGN.md)) | ![Clock light](docs/design/clock/references/png/clock-light.png) | ![Clock dark](docs/design/clock/references/png/clock-dark.png) |
| GitHub graph ([spec](docs/design/github/GITHUB_DESIGN.md)) | ![Graph light](docs/design/github/references/png/graph-light.png) | ![Graph dark](docs/design/github/references/png/graph-dark.png) |
| Photo ([spec](docs/design/photo/PHOTO_DESIGN.md)) | ![Photo light](docs/design/photo/references/png/photo-light.png) | ![Photo dark](docs/design/photo/references/png/photo-dark.png) |
| Screen time ([spec](docs/design/screentime/SCREENTIME_DESIGN.md)) | ![Screen time light](docs/design/screentime/references/png/screentime-light.png) | ![Screen time dark](docs/design/screentime/references/png/screentime-dark.png) |
| GIF, square ([spec](docs/design/gif/GIFWIDGET_DESIGN.md)) | ![GIF square light](docs/design/gif/references/png/gif-square-light.png) | ![GIF square dark](docs/design/gif/references/png/gif-square-dark.png) |
| GIF, wide | ![GIF wide light](docs/design/gif/references/png/gif-wide-light.png) | ![GIF wide dark](docs/design/gif/references/png/gif-wide-dark.png) |

The renders show a blurred surface; the built widgets are blurred only
with Blur my Shell, and use solid cards without it.

## Requirements

- GNOME Shell 45 to 51, Wayland. Built and used on 51; also reported
  working on 46. The other versions were checked against GNOME's source
  code but not run, so please open an issue if something breaks. GNOME 44
  and older can't load it.
- The Screen time widget needs GNOME 48 or newer, the first version that
  keeps a screen time record. On 45 to 47 its bars stay empty; the other
  widgets don't depend on it.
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

## Setup after install

Open preferences (`gnome-extensions prefs gnome-widgets@abhishekraj.xyz`,
or find "GNOME Widgets" in the Extensions app) to turn widgets on/off.
Clock and Calendar need nothing else and are on by default. The others
are off by default; here is what each one needs:

- **GitHub contribution graph** — type your GitHub username into the
  "Username" field under the "GitHub" group in preferences, then turn
  its switch on. It scrapes your public contributions page
  (`github.com/users/<username>/contributions`), so no token or login
  is needed — just a real, public GitHub username.
- **Photo booth** — put the photos you want it to rotate through in
  `~/Pictures/gallery/` (create the folder if it doesn't exist yet),
  then turn its switch on. This folder path isn't configurable in the
  preferences UI yet. Photos change every 15 seconds by default; set
  your own time (5 to 3600 seconds) under the "Photo booth" group in
  preferences.
- **Screen time** (GNOME 48 or newer) — turn its switch on. It shows this week's daily
  average and a bar per day, from the record GNOME already keeps on your
  computer, so Screen Time must be on in Settings > Wellbeing. GNOME
  counts all time you are not idle, so anything that blocks idle (such as
  the Caffeine extension) raises the numbers.
- **GIF** — press "Browse" under the "GIF" group in preferences and pick
  a `.gif` file on your computer, then turn its switch on. You can also
  type the location and press Enter. Choose a square or wide shape, and
  whether the GIF fills the widget or is shown whole. Very large or very
  long GIFs are refused (over 15 MB, or about 80 frames at 1280x720)
  because their frames are kept in memory. With GNOME's animations turned
  off, only the first frame shows.

## Uninstall

```bash
bash scripts/uninstall.sh
```

`scripts/uninstall.sh` reverses exactly what `scripts/install.sh` did:
it disables the extension if it's enabled, removes the symlink at
`~/.local/share/gnome-shell/extensions/gnome-widgets@abhishekraj.xyz`
(only if that path is actually a symlink — it refuses to touch
anything else there), and removes the two per-user
font files it installed (Barlow Condensed Bold and Inter Bold). It never touches this repo itself.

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

## License

[MIT](LICENSE) — the bundled fonts in `assets/fonts/` are licensed
separately under the SIL Open Font License: Barlow Condensed
(`assets/fonts/OFL.txt`) and Inter (`assets/fonts/Inter-OFL.txt`).
