# DESIGN.md: GNOME desktop widgets

Four desktop widgets that read as one set: calendar, clock, GitHub contribution graph, photo frame. This file is the full visual specification. All lengths are CSS pixels at 1x scale.

Source of truth, in this order:
1. This file.
2. `references/tokens.css` and `references/tokens.json` (same numbers, machine readable).
3. `references/png/*.png` (rendered references at 2x, light and dark, on a stand in green wallpaper).
4. `references/source/*.dc.html` (the design file as authored, plain HTML with inline styles).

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

Names match `references/tokens.css`.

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

Reference: `references/png/calendar-light.png`, `calendar-dark.png`.

- Vertical order inside the 16 padding: month label (14px line), 6px gap, weekday row (12px line), 4px gap, date grid filling the rest.
- Date grid: 7 columns x 5 rows, equal cells, content centred. Content width 136, so a column is about 19.4px.
- Colour by column, not by past or future: Sunday and Saturday columns use `--ink-2`, Monday to Friday use `--ink`. The weekday letters follow the same rule.
- Today: solid `--red` circle, 19px across, numeral in `--on-accent`, 12px bold. It is the only filled shape and it keeps the red whichever column today falls in (today in a weekend column still gets the circle, not grey text).
- Month that needs 6 rows: circle 16px, numerals 11px. The widget height never changes.
- Week starts on Sunday. Cells before the 1st and after the last day stay empty. No days from the neighbouring month.
- Month label is the full month name in capitals, no year.
- Redraw at local midnight.

## 7. Clock, 168 x 168

Reference: `references/png/clock-light.png`, `clock-dark.png`.

- Digits only: no caption, no region or time zone name, no AM or PM glyph. 12 hour time, no leading zero (9:41, 12:05).
- Digits centred in the widget: the 80px line box starts 44px from the top. Text is centred horizontally.
- Digit size: 76px when the hour is 1 to 9, 64px when the hour is 10, 11 or 12 -- as a *starting point* only. The implementation must measure the actual rendered text with the real installed font and shrink below these if needed, so digits never touch or overlap the tick ring regardless of which font is actually available (the 142px/120px clearances below assumed the exact specified font; a fallback font can be wider). This was found to matter in practice: the original spec's fixed sizes overlapped the ring when Barlow Condensed/Oswald weren't installed and a wider system font was substituted.
- Tick ring: 60 ticks at equal arc length along a rounded rectangle inset 8px from the widget edge with corner radius 14 (22 minus 8). Each tick is 5px long with round caps and points inward from the path.
- Tick 0 is at top centre and they run clockwise. **Overridden by the user from this spec's original design**: elapsed ticks represent *seconds past the minute*, not minutes past the hour -- one more tick lights up every second, resetting each minute. (The original idea was minutes-past-the-hour, updated once a minute; the user asked for a live per-second ring instead.) Elapsed ticks use `--tick-on` and 2.25px width, the rest use `--tick-off` and 1.5px width.
- Exact tick coordinates are in `references/clock-ticks.json` (origin top left of the widget). Perimeter of the path is about 583.96px, tick i sits at i / 60 of it.
- Update every second (per the override above), not once a minute.

## 8. Contribution graph, 352 x 168

Reference: `references/png/graph-light.png`, `graph-dark.png`.

- Only the dots. No name, no title, no range label, no legend, no counts, no tooltips.
- The grid fills the 320 x 136 content box: 16 week columns x 7 day rows, filled column by column, Sunday on the top row. Gap 4. Cells are square, about 16 x 16, radius 4.
- Levels `--g0` to `--g4`. Level 0 is a day with no contributions. For levels 1 to 4, split the visible range non zero daily counts into quartiles of the user's own data. Do not use fixed thresholds.
- Days after today in the last column have no fill at all (not even `--g0`).
- Data: GitHub GraphQL `contributionsCollection.contributionCalendar`, which needs a personal access token. Cache the last result on disk and show it if a refresh fails. Refresh about every 30 minutes.

## 9. Photo, 168 x 168

Reference: `references/png/photo-light.png`, `photo-dark.png`. The grey block with the word Photo in the references is a placeholder for the picture and is not drawn in the product.

- Frame: `--photo-frame`, 6px padding, outer radius 22, same ring and shadow as the other widgets.
- Picture: 156 x 156, radius 16, `object-fit: cover`, centred.
- Rotate through a configurable folder on a configurable interval, 400ms cross fade. No caption, no overlay.

## 10. Layout on the desktop

- Place widgets on a 168px grid with 16px gaps and snap to it. The reference strip (`strip-light.png`, `strip-dark.png`) is calendar, clock, graph (2 units wide), photo.
- Widgets are not interactive in v1. No hover or click states.

## 11. Checklist before calling a widget done

1. Overlay the 2x render on the matching PNG in both themes. Corners, padding and baselines line up within 1px at 1x.
2. Corner radius is 22 on the outer shape, 16 on the photo, 14 on the tick path.
3. Blur is visible over a busy wallpaper in both themes.
4. Switching the system theme updates all four widgets live.
5. Clock at 12:45 stays inside the ring. Calendar for a 6 row month (for example August 2026, which starts on a Saturday) fits.
6. No text on the graph. No text other than digits on the clock.

## 12. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Geometry and both themes as CSS variables, plus the shared `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `clock-ticks.json` | 60 tick line segments for the 168 widget |
| `png/calendar-*.png`, `clock-*.png`, `graph-*.png`, `photo-*.png` | Each widget at 2x on the stand in wallpaper, light and dark |
| `png/strip-*.png` | All four together, 2x |
| `source/*.dc.html`, `source/canvas.json` | The design file as authored (light theme). Calendar, Clock, Graph, Photo, Main (the strip) and Spec (the spec sheet) |
