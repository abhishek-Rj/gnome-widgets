# GitHub contribution graph widget, design specification

The last 16 weeks of GitHub contributions as a grid of dots. This file describes only this widget. All lengths are CSS pixels at 1x scale. Rules shared by every widget (theme, surface, corner radius, layout) are in [`../DESIGN.md`](../DESIGN.md).

## 1. Specification, 352 x 168

Reference: `references/png/graph-light.png`, `graph-dark.png`.

- Only the dots. No name, no title, no range label, no legend, no counts, no tooltips.
- The grid fills the 320 x 136 content box: 16 week columns x 7 day rows, filled column by column, Sunday on the top row. Gap 4. Cells are square, about 16 x 16, radius 4.
- Levels `--g0` to `--g4`. Level 0 is a day with no contributions. For levels 1 to 4, split the visible range non zero daily counts into quartiles of the user's own data. Do not use fixed thresholds.
- Days after today in the last column have no fill at all (not even `--g0`).
- Data: GitHub GraphQL `contributionsCollection.contributionCalendar`, which needs a personal access token. Cache the last result on disk and show it if a refresh fails. Refresh about every 30 minutes.

## 2. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`.

| Token | Light | Dark |
| --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) |
| `--ring` (1px inset) | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) |
| `--shadow` | 0 8px 24px rgba(0,0,0,0.16), 0 1px 2px rgba(0,0,0,0.12) | 0 8px 24px rgba(0,0,0,0.40), 0 1px 2px rgba(0,0,0,0.50) |
| `--g0` (no contributions) | rgba(23,24,26,0.08) | rgba(255,255,255,0.10) |
| `--g1` | #b4efbf | #1e5e34 |
| `--g2` | #62d57d | #2b8a46 |
| `--g3` | #2da44e | #43b862 |
| `--g4` | #14773a | #7be495 |

## 3. Type

None. The widget has no text.

## 4. What was built differently

- Solid card instead of the translucent blurred surface, and the corner radius is the user's shared setting (22 in the references).
- Data comes from the public page `github.com/users/<username>/contributions`, with no token or login, not from the GraphQL API.

## 5. Checklist

1. Compare with both reference PNGs at 2x.
2. No text anywhere.
3. Days after today have no fill.
4. A failed refresh keeps the cached graph.

## 6. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Geometry and both themes as CSS variables, plus the base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `png/graph-light.png`, `png/graph-dark.png` | The widget at 2x on a stand in wallpaper |
| `source/graph.dc.html` | The widget as authored in the design file (light theme) |
