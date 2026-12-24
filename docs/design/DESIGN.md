# DESIGN.md: GNOME desktop widgets

The rules shared by the first four widgets: calendar, clock, GitHub contribution graph, photo frame. Each widget's own specification is in its own folder (see section 12). All lengths are CSS pixels at 1x scale.

The wallpaper in the PNGs is only a stand in so the translucent surface has something to blur. It is not part of the widgets.

## 1. Principles

- One surface, one corner radius, one type scale for all four widgets.
- The theme follows the system. Light and dark are both first class and share every measurement. Only colours change.
- The surface is translucent and background blur is always on. There is no opaque or solid variant and no setting to turn blur off.
  **Overridden, project-wide:** blur was dropped. `Shell.BlurEffect`
  combined with corner rounding broke in two different ways on the
  live system (a visible artifact at the corners, then — once that was
  fixed — blur silently stopping and finally the whole widget going
  invisible after a second fix attempt), so cards are solid-color
  instead (`#1f1f1f` dark, `#f2f2f2` light) with no blur at all. See
  `CLAUDE.md`'s Visual design section.
  **Later:** blur is back when the Blur my Shell extension is enabled;
  cards are then 0.75 (light) and 0.35 (dark) opaque. Without it they
  stay solid.
- Content is minimal. The graph shows only dots. The clock shows only digits and ticks. No decorative labels, names or icons anywhere.

## 2. Theme behaviour

- Read the system colour scheme at start and react to changes live, with no restart. On GNOME that is the `color-scheme` key of `org.gnome.desktop.interface` (`default`, `prefer-dark`, `prefer-light`) or the portal setting `org.freedesktop.appearance` `color-scheme` (0 no preference, 1 dark, 2 light). Treat no preference as light.
- Never hard code a colour in widget code. Everything comes from the tokens in section 4.
- Switching theme swaps colour tokens only. Layout, radius, type sizes and blur stay the same.

## 3. Geometry

| Item | Value |
| --- | --- |
| Unit (small widget) | 168 x 168 |
| Wide widget | 352 x 168 (2 units + 1 gap) |
| Gap between widgets | 16 |
| Outer corner radius | 22, every widget, fixed, also on the wide one |
| Content padding | 16 on all sides (content box 136 x 136, wide 320 x 136) |
| Inner radius rule | outer radius minus inset (concentric). Panel at the 16 padding: 6. Photo inside its 6 frame: 16 |
| Graph cell radius | 4 |
| Inner ring | 1px inset box shadow (never a border, so the content box does not change) |

If display scaling is fractional, multiply every length by one factor. Do not round the radius on its own.

## 4. Tokens

All four widgets' colours together. Each widget's `references/tokens.css` holds the ones it uses, under the same names.

| Token | Light | Dark |
| --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) |
| `--ring` (1px inset) | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) |
| `--shadow` | 0 8px 24px rgba(0,0,0,0.16), 0 1px 2px rgba(0,0,0,0.12) | 0 8px 24px rgba(0,0,0,0.40), 0 1px 2px rgba(0,0,0,0.50) |
| `--ink` (primary text) | #17181a | #f2f4f2 |
| `--ink-2` (secondary text, weekend columns) | #5f6368 | #b4bbb6 |
| `--red` (today circle fill) | #c8261f | #c8261f |
| `--red-text` (month label) | #b8211b | #ff9288 |
| `--on-accent` (numeral on the red circle) | #ffffff | #ffffff |
| `--tick-on` (elapsed ticks) | #17181a | #f2f4f2 |
| `--tick-off` (remaining ticks) | rgba(23,24,26,0.22) | rgba(242,244,242,0.26) |
| `--g0` (no contributions) | rgba(23,24,26,0.08) | rgba(255,255,255,0.10) |
| `--g1` | #b4efbf | #1e5e34 |
| `--g2` | #62d57d | #2b8a46 |
| `--g3` | #2da44e | #43b862 |
| `--g4` | #14773a | #7be495 |
| `--photo-frame` | rgba(255,255,255,0.92) | rgba(28,30,32,0.82) |

Blur on every widget surface: `backdrop-filter: blur(24px) saturate(1.4)`. It is not part of plain GTK or St CSS, so it has to come from the compositor or a blur extension. The surface alpha values above are tuned for blur being on.

Shared surface:

```css
.widget {
  border-radius: var(--radius);            /* 22px */
  background: var(--surface);
  backdrop-filter: var(--blur);
  box-shadow: inset 0 0 0 1px var(--ring), var(--shadow);
  overflow: hidden;
  font-family: var(--font-ui);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
```

Contrast, measured on the darkest and brightest areas of the stand in wallpaper: light theme secondary text at least 4.7 to 1, red month label at least 5.0 to 1; dark theme secondary text at least 5.3 to 1, red month label at least 4.8 to 1; numeral on the red circle 5.6 to 1 in both. Very bright or very dark wallpapers can lower these, so check any new wallpaper.

## 5. Type

- UI font: Inter, then Adwaita Sans, then Cantarell. Tabular numerals always.
- Clock digits: Barlow Condensed, then Oswald. Weight 700 (bold). Not extra bold.
- Month label: 11px, weight 700, uppercase, letter spacing 0.08em, `--red-text`.
- Weekday letters: 10px, weight 700.
- Dates: 12px, weight 700.
- Clock digits: 76px on an 80px line, letter spacing -0.01em.

## 6. Calendar, 168 x 168

Moved to [`calendar/CALENDAR_DESIGN.md`](calendar/CALENDAR_DESIGN.md).

## 7. Clock, 168 x 168

Moved to [`clock/CLOCK_DESIGN.md`](clock/CLOCK_DESIGN.md).

## 8. Contribution graph, 352 x 168

Moved to [`github/GITHUB_DESIGN.md`](github/GITHUB_DESIGN.md).

## 9. Photo, 168 x 168

Moved to [`photo/PHOTO_DESIGN.md`](photo/PHOTO_DESIGN.md).

## 10. Layout on the desktop

- Place widgets on a 168px grid with 16px gaps and snap to it. The reference strip (`overview/png/strip-light.png`, `strip-dark.png`) is calendar, clock, graph (2 units wide), photo.
- Widgets are not interactive in v1. No hover or click states.

## 11. Checklist before calling a widget done

1. Overlay the 2x render on the matching PNG in both themes. Corners, padding and baselines line up within 1px at 1x.
2. Corner radius is 22 on the outer shape, 16 on the photo, 14 on the tick path.
3. Blur is visible over a busy wallpaper in both themes.
4. Switching the system theme updates all four widgets live.
5. Clock at 12:45 stays inside the ring. Calendar for a 6 row month (for example August 2026, which starts on a Saturday) fits.
6. No text on the graph. No text other than digits on the clock.

## 12. Folders

Every widget has its own folder with the same contents: `<NAME>_DESIGN.md` (specification), `<NAME>_CLAUDE.md` (short project context) and `references/` (`tokens.css`, `tokens.json`, `png/`, `source/`).

| Folder | Widget |
| --- | --- |
| `calendar/` | Calendar |
| `clock/` | Clock (also has `references/clock-ticks.json`) |
| `github/` | GitHub contribution graph |
| `photo/` | Photo booth |
| `screentime/` | Screen time |
| `gif/` | GIF |
| `overview/` | Pictures and design boards that show the first four widgets together |
