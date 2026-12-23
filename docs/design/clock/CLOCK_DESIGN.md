# Clock widget, design specification

Digital time inside a ring of 60 ticks that counts the seconds. This file describes only this widget. All lengths are CSS pixels at 1x scale. Rules shared by every widget (theme, surface, corner radius, layout) are in [`../DESIGN.md`](../DESIGN.md).

## 1. Specification, 168 x 168

Reference: `references/png/clock-light.png`, `clock-dark.png`.

- Digits only: no caption, no region or time zone name, no AM or PM glyph. 12 hour time, no leading zero (9:41, 12:05).
- Digits centred in the widget: the 80px line box starts 44px from the top. Text is centred horizontally.
- Digit size: 76px when the hour is 1 to 9, 64px when the hour is 10, 11 or 12 -- as a *starting point* only. The implementation must measure the actual rendered text with the real installed font and shrink below these if needed, so digits never touch or overlap the tick ring regardless of which font is actually available (the 142px/120px clearances below assumed the exact specified font; a fallback font can be wider). This was found to matter in practice: the original spec's fixed sizes overlapped the ring when Barlow Condensed/Oswald weren't installed and a wider system font was substituted.
- Tick ring: 60 ticks at equal arc length along a rounded rectangle inset 8px from the widget edge with corner radius 14 (22 minus 8). Each tick is 5px long with round caps and points inward from the path.
- Tick 0 is at top centre and they run clockwise. **Overridden by the user from this spec's original design**: elapsed ticks represent *seconds past the minute*, not minutes past the hour -- one more tick lights up every second, resetting each minute. (The original idea was minutes-past-the-hour, updated once a minute; the user asked for a live per-second ring instead.) Elapsed ticks use `--tick-on` and 2.25px width, the rest use `--tick-off` and 1.5px width.
- Exact tick coordinates are in `references/clock-ticks.json` (origin top left of the widget). Perimeter of the path is about 583.96px, tick i sits at i / 60 of it.
- Update every second (per the override above), not once a minute.

## 2. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`.

| Token | Light | Dark |
| --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) |
| `--ring` (1px inset) | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) |
| `--shadow` | 0 8px 24px rgba(0,0,0,0.16), 0 1px 2px rgba(0,0,0,0.12) | 0 8px 24px rgba(0,0,0,0.40), 0 1px 2px rgba(0,0,0,0.50) |
| `--ink` (primary text) | #17181a | #f2f4f2 |
| `--tick-on` (elapsed ticks) | #17181a | #f2f4f2 |
| `--tick-off` (remaining ticks) | rgba(23,24,26,0.22) | rgba(242,244,242,0.26) |

## 3. Type

Barlow Condensed, then Oswald, weight 700 (not extra bold). 76px on an 80px line, letter spacing -0.01em.

## 4. What was built differently

- Solid card instead of the translucent blurred surface, and the corner radius is the user's shared setting (22 in the references).
- The tick ring is recalculated for the current corner radius (`lib/clockTicks.js`). `references/clock-ticks.json` is the 22px case and is used as the test fixture.
- The digit font (bundled Barlow Condensed Bold) is forced in code.

## 5. Checklist

1. Compare with both reference PNGs at 2x.
2. 12:45 stays inside the ring.
3. The ring follows the corner at every radius from 0 to 40.
4. No text other than digits.

## 6. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Geometry and both themes as CSS variables, plus the base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `clock-ticks.json` | 60 tick line segments for the 168 widget at a 22px radius |
| `png/clock-light.png`, `png/clock-dark.png` | The widget at 2x on a stand in wallpaper |
| `source/clock.dc.html` | The widget as authored in the design file (light theme) |
