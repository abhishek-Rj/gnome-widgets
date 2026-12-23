# Calendar widget, design specification

The current month, with today circled in red. This file describes only this widget. All lengths are CSS pixels at 1x scale. Rules shared by every widget (theme, surface, corner radius, layout) are in [`../DESIGN.md`](../DESIGN.md).

## 1. Specification, 168 x 168

Reference: `references/png/calendar-light.png`, `calendar-dark.png`.

- Vertical order inside the 16 padding: month label (14px line), 6px gap, weekday row (12px line), 4px gap, date grid filling the rest.
- Date grid: 7 columns x 5 rows, equal cells, content centred. Content width 136, so a column is about 19.4px.
- Colour by column, not by past or future: Sunday and Saturday columns use `--ink-2`, Monday to Friday use `--ink`. The weekday letters follow the same rule.
- Today: solid `--red` circle, 19px across, numeral in `--on-accent`, 12px bold. It is the only filled shape and it keeps the red whichever column today falls in (today in a weekend column still gets the circle, not grey text).
- Month that needs 6 rows: circle 16px, numerals 11px. The widget height never changes.
- Week starts on Sunday. Cells before the 1st and after the last day stay empty. No days from the neighbouring month.
- Month label is the full month name in capitals, no year.
- Redraw at local midnight.

## 2. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`.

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

## 3. Type

Inter weight 700 for all text: month label 11px, uppercase, letter spacing 0.08em, `--red-text`; weekday letters 10px; dates 12px.

## 4. What was built differently

- Solid card instead of the translucent blurred surface, and the corner radius is the user's shared setting (22 in the references).
- Padding is 12px, not 16px, at the user's request.
- All text is the bundled Inter Bold (family name `Inter 18pt`), forced in code because the CSS font family was not applied reliably.

## 5. Checklist

1. Compare with both reference PNGs at 2x (allowing for the 12px padding).
2. A six-row month (for example August 2026) fits without changing the widget height.
3. Today in a weekend column still gets the red circle.

## 6. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Geometry and both themes as CSS variables, plus the base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `png/calendar-light.png`, `png/calendar-dark.png` | The widget at 2x on a stand in wallpaper |
| `source/calendar.dc.html` | The widget as authored in the design file (light theme) |
