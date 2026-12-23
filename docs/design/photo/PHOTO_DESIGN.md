# Photo booth widget, design specification

Rotating photos from a folder, in a 6px frame. This file describes only this widget. All lengths are CSS pixels at 1x scale. Rules shared by every widget (theme, surface, corner radius, layout) are in [`../DESIGN.md`](../DESIGN.md).

## 1. Specification, 168 x 168

Reference: `references/png/photo-light.png`, `photo-dark.png`. The grey block with the word Photo in the references is a placeholder for the picture and is not drawn in the product.

- Frame: `--photo-frame`, 6px padding, outer radius 22, same ring and shadow as the other widgets.
- Picture: 156 x 156, radius 16, `object-fit: cover`, centred.
- Rotate through a configurable folder on a configurable interval, 400ms cross fade. No caption, no overlay.

## 2. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`.

| Token | Light | Dark |
| --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) |
| `--ring` (1px inset) | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) |
| `--shadow` | 0 8px 24px rgba(0,0,0,0.16), 0 1px 2px rgba(0,0,0,0.12) | 0 8px 24px rgba(0,0,0,0.40), 0 1px 2px rgba(0,0,0,0.50) |
| `--photo-frame` | rgba(255,255,255,0.92) | rgba(28,30,32,0.82) |

## 3. Type

None. The widget has no text.

## 4. What was built differently

- Solid card instead of the translucent blurred surface, and the corner radius is the user's shared setting (22 in the references).
- The folder is fixed to `~/Pictures/gallery/`. The interval is a setting, 5 to 3600 seconds, 15 by default.
- The frame is the shared solid card colour, and the picture radius is always the card radius minus 6.

## 5. Checklist

1. Compare with both reference PNGs at 2x.
2. The frame stays an even 6px at every radius from 0 to 40.
3. No caption or overlay.

## 6. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Geometry and both themes as CSS variables, plus the base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `png/photo-light.png`, `png/photo-dark.png` | The widget at 2x on a stand in wallpaper |
| `source/photo.dc.html` | The widget as authored in the design file (light theme) |
