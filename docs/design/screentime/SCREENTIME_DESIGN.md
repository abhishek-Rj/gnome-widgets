# Screen time widget, design specification

A square desktop widget that shows the average screen time per day for the current week, in the style of macOS Screen Time. This file describes only this widget. All lengths are CSS pixels at 1x scale. Reference renders are in `references/png/`.

## 1. What it looks like

Top to bottom: a small grey label, a large average value such as `4h 12m`, a row of seven rounded bars (one per day) with a dashed average line across them, and a row of weekday letters. Today is highlighted in blue. Days that have not happened yet show a faint stub instead of a bar.

## 2. Theme behaviour

The widget follows the system theme. Light system theme gives a light translucent surface with dark text. Dark system theme gives a dark translucent surface with light text. The translucent blur background is always on in both themes. There is no solid fallback surface. Read the theme from the system and update live when it changes (GSettings `org.gnome.desktop.interface color-scheme`, or the `org.freedesktop.appearance color-scheme` portal setting).

## 3. Geometry

| Item | Value |
| --- | --- |
| Widget size | 168 x 168 |
| Outer corner radius | 22 |
| Padding | 16 on all sides, so the content box is 136 x 136 |
| Surface | translucent, `backdrop-filter: blur(24px) saturate(1.4)` |
| Edge | 1px inset ring drawn as a box shadow, not a border |
| Drop shadow | soft, two layers, see tokens |
| Bar width | 12 |
| Bar radius | 4 on all four corners |
| Chart height | 60 |
| Stub (empty day) | 12 x 4, radius 2 |
| Today circle | 16 diameter |

Do not use a CSS or Clutter border for the edge ring. Use an inset shadow so no outline can show outside the rounded shape. The blur layer and every child must be clipped to the same 22px rounded rectangle.

## 4. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`. Summary:

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) | widget background over the blur |
| `--ring` | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) | 1px inset ring |
| `--ink` | #17181a | #f2f4f2 | value digits, weekday letters on weekdays |
| `--ink-2` | #5f6368 | #b4bbb6 | label, units, weekend letters, dashed average line |
| `--g0` | rgba(23,24,26,0.08) | rgba(255,255,255,0.10) | stub for days that have not happened |
| `--blue` | #0868e8 | #409cff | today bar, today circle |
| `--bar-past` | rgba(8,104,232,0.38) | rgba(64,156,255,0.42) | bars of past days |
| `--on-blue` | #ffffff | #0b0d0f | letter inside the today circle |

Contrast: `--on-blue` on `--blue` is 5.05:1 in light and 6.88:1 in dark. `--ink-2` on the surface is at least 4.75:1 in light and 5.3:1 in dark across wallpaper extremes. The blue is used only for shapes and for the letter inside the circle, never for small text on the bare surface.

## 5. Type

Font: Inter, with fallback Adwaita Sans, then Cantarell. Weight 700 for everything in this widget. Tabular figures on (`font-variant-numeric: tabular-nums`). SF Pro is not used. The macOS feel comes from the large number with small units, the rounded bars, the dashed average and the blue accent, not from the typeface.

| Text | Size / line height | Other |
| --- | --- | --- |
| Label `DAILY AVERAGE` | 10 / 14 | letter spacing 0.08em, `--ink-2` |
| Value digits | 30 / 34 | letter spacing -0.02em, `--ink` |
| Value units `h` and `m` | 16 / 34 | `--ink-2`, margin 0 5px 0 1px |
| Weekday letters | 10 / 1 | `--ink` or `--ink-2` |

## 6. Layout, measured from the widget top

| y range | Element |
| --- | --- |
| 16 to 30 | label |
| 32 to 66 | value row (2px gap under the label) |
| 70 to 130 | chart, 60px tall (4px gap under the value) |
| 132 to 148 | weekday row, 16px tall (2px gap under the chart) |
| 148 to 168 | bottom padding area, 16px padding plus 4px of slack |

The chart and the weekday row use 7 equal columns across the 136px content width (19.43px each). Every bar and every letter is centred in its column.

## 7. Bars and the average line

- Bar height = hours / scale x 60, rounded to 0.1px, minimum 3px for any day that has usage greater than zero.
- Scale is the longest day of the current week, so that day's bar is always the full 60px. There is no fixed number of hours. (The reference renders were drawn with an earlier fixed 6 hour scale, so their bars are shorter.) The scale applies to all bars and to the average line together.
- Past days (not today): `--bar-past`.
- Today: `--blue`, full strength.
- Days that have not happened yet: no bar. Draw only the 12 x 4px stub in `--g0`, sitting on the baseline.
- Average line: 1px dashed line across the full 136px content width, at height average / scale x 60 above the baseline. Colour `--ink-2` at 75 percent opacity, drawn in front of the bars. No text label on it.

## 8. Weekday row

Letters `S M T W T F S`, Sunday first. Saturday and Sunday letters use `--ink-2`, the other five use `--ink`. Today's letter sits inside a 16px circle filled with `--blue`, with the letter drawn in `--on-blue`.

## 9. The average value

- Average = total hours of the days that have started this week (Sunday up to and including today) divided by the number of those days. Because today is included, the number changes during the day.
- The week starts on Sunday at local midnight and resets then.
- Format `{h}h {m}m` with the minutes rounded to the nearest minute. Show `0m` when minutes are zero (`4h 0m`). Under one hour show `0h 48m`.
- Example in the reference render: Sunday 3.5h, Monday 5.0h, Tuesday 4.5h, Wednesday (today) 3.8h gives 16.8 / 4 = 4.2h = `4h 12m`.

## 10. States

- Normal: as above.
- No data yet (first launch, nothing recorded): value `0h 0m`, no bars, stubs on all seven days, no dashed line, today circle still shown.
- Data source unavailable: keep the last good values on screen. Do not show raw errors on the widget.

## 11. Data source

Not decided yet. The widget needs active time per day, where idle time does not count. Ask the user before building. Options:

1. ActivityWatch with its AFK watcher, read from its local HTTP API.
2. A small timer inside the GNOME extension that counts seconds while the session is not idle (GNOME idle monitor), stored in a local file, one number per day.

Whichever is chosen, hide it behind one function that returns hours per day for the current week, for example `getWeekHours(): number[]` with one entry per day from Sunday to today. The drawing code must only depend on that array.

## 12. Implementation notes for GNOME

- Mutter does not implement wlr-layer-shell. Use a GNOME Shell extension with St actors, or another approach the project already uses for its widgets.
- The surface needs a real blur behind it and the blur must be masked to the same rounded shape as the widget, with the same radius value. If the radius is user configurable, clamp it to half of the widget size (84) and drive the surface, the blur mask and the clip from a single value.
- Redraw once a minute and at local midnight. Redraw immediately when the system theme changes.

## 13. Checklist before calling it done

1. Compare against `references/png/screentime-light.png` and `screentime-dark.png` at 2x. Positions, sizes and colours should match.
2. No sharp corner pixels or dark outline at any radius the user can set, in both themes, at 100, 125 and 150 percent scaling.
3. Today's circle and bar are blue, past bars are lighter blue, future days show stubs.
4. The dashed line sits at the average height and stays in front of the bars.
5. The longest day of the week fills the chart height and every other bar is in proportion to it.
6. Switching the system theme updates the widget live.

## 14. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Tokens for both themes as CSS variables, plus a base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `png/screentime-light.png`, `png/screentime-dark.png` | The widget at 2x on a stand in wallpaper |
| `source/screentime.dc.html` | The widget as authored in the design file (light theme), HTML and inline CSS with the exact measurements |
