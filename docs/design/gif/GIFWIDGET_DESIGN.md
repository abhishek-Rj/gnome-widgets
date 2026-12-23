# GIF widget, design specification

> **What was built differs.** The GIF is a file on the user's computer,
> never a web link, and cards are solid, not blurred. So everything here
> about addresses, downloading, caching, retrying and blur does not apply.
> `docs/superpowers/specs/2026-12-23-gif-widget-design.md` replaces those
> parts, including the settings and the exact words. Sizes, colours and
> layout below still apply.

A desktop widget that plays a GIF. The user pastes the web address of a GIF in the widget settings and the GIF loops inside the widget. This file describes only this widget. All lengths are CSS pixels at 1x scale. Reference renders are in `references/png/`.

## 1. One widget, two shapes

It is a single widget that comes in two shapes. The user picks one in the settings, and everything else (settings, behaviour, states) is identical.

| Shape | Size | Ratio |
| --- | --- | --- |
| Square | 168 x 168 | 1 : 1 |
| Wide | 352 x 168 | about 2.1 : 1 |

Both shapes have the same 22px outer corner radius. The wide shape is exactly two square units plus the 16px gap between them (168 + 16 + 168 = 352).

## 2. Theme behaviour

The widget follows the system theme. Light system theme gives a light translucent surface with dark text. Dark system theme gives a dark translucent surface with light text. The translucent blur background is always on, there is no solid fallback surface. Read the theme from the system and update live (GSettings `org.gnome.desktop.interface color-scheme`, or the `org.freedesktop.appearance color-scheme` portal setting).

The frame colour follows the theme in every state, and the status states use the text colours of the active theme.

## 3. Geometry

The widget has a frame around its content, the same frame style as a picture frame: a 6px rim of the widget surface with the content in a rounded area inside it.

| Item | Value |
| --- | --- |
| Outer corner radius | 22 (the user can change the radius in settings, it must drive everything below) |
| Frame width | 6 on all sides |
| Inner area (the slot) | 156 tall, 156 wide in the square shape and 340 wide in the wide shape |
| Slot corner radius | 16 (outer radius minus frame width, so the corners stay concentric) |
| Padding inside the slot in status states | 16 |
| Surface | translucent, `backdrop-filter: blur(24px) saturate(1.4)` |
| Edge ring | 1px inset ring on the outer edge of the frame |
| Drop shadow | soft, two layers, see tokens |

If the user changes the outer radius, the slot radius is always the outer radius minus 6 (never below 0).

The frame is padding on the widget surface, not a border. Do not use a border. A border can leave a faint outline outside the rounded shape. The surface, the blur and the ring are clipped to the outer rounded rectangle, and the GIF or status content is clipped to the slot rounded rectangle.

## 4. Settings the widget needs

| Setting | Values | Default |
| --- | --- | --- |
| GIF address | text field, one web address | empty |
| Shape | square or wide | square |
| Fit | cover or contain | cover |
| Reload | button, fetches the GIF again | not applicable |

The address field accepts a pasted address. Trim spaces and line breaks around it. Accept only `http` and `https` addresses. Keep the address exactly as pasted (query strings included, some GIF hosts need them).

## 5. Playing state

- Frame: the outer 6px rim is filled with `--frame` (nearly opaque white in the light theme, translucent charcoal in the dark theme) on top of the translucent blur surface, with the 1px inset `--ring` on the outer edge.
- Cover (default): the GIF is scaled to fill the whole slot and centred, cropping what does not fit. The slot background is never visible. The GIF is clipped to the slot radius (16).
- Contain: the GIF is scaled to fit inside the slot, centred, with nothing cropped. The slot colour `--slot` shows in the space around it. The GIF is clipped to the same slot radius, with its own corners left square inside the slot.
- No extra ring is drawn on the GIF. The frame separates the GIF from the desktop.
- The reference renders show an original abstract placeholder animation standing in for any GIF.

Playback rules:
- Loop forever and honour each frame delay stored in the file.
- A frame delay of 10ms or less is treated as 100ms (the browser convention).
- Pause when the widget is not visible, the screen is locked or the display is off.
- If GNOME animations are turned off (`org.gnome.desktop.interface enable-animations` is false), show only the first frame.
- Decode frames lazily and keep memory bounded. A GIF that decodes to more than about 100 MB of frames should be streamed frame by frame instead of fully decoded.

## 6. Status states

Shown inside the same frame, on the slot colour `--slot`, when there is no GIF to play. The frame and corners never change between states, so the widget does not jump when a GIF arrives. Layout for each shape is below. Colours come from the tokens table.

### Wide (352 x 168)

Content box 308 x 124 (the 340 x 156 slot minus 16 padding), vertically centred, laid out in a row:
- Badge on the left, 64 x 48, radius 14, 2px outline in `--slot-ink`, the letters `GIF` inside in Inter 700 16px with 0.04em letter spacing, colour `--slot-ink`.
- 16px gap.
- Text block: title Inter 700 14 / 18 in `--ink`, then 4px gap, then sub text Inter 600 11 / 15 in `--slot-ink`.

### Square (168 x 168)

Content box 124 x 124 (the 156 x 156 slot minus 16 padding), centred in a column, text centred:
- Badge 44 x 32, radius 10, 2px outline in `--slot-ink`, letters Inter 700 12px.
- 10px gap.
- Title Inter 700 12 / 16 in `--ink`.
- Sub text Inter 600 10 / 14 in `--slot-ink`, 2px under the title. Omitted in the loading state.

### The three states

| State | Badge | Wide title and sub text | Square title and sub text |
| --- | --- | --- | --- |
| Empty (no address set) | dashed outline | `Paste a GIF link` / `Add the address of any GIF in the widget settings and it plays here.` | `Paste a GIF link` / `in widget settings` |
| Loading | solid outline, pulses between 45 and 100 percent opacity, 1.4s ease in out, repeating | `Loading GIF` / `Fetching the file.` | `Loading GIF` |
| Failed | solid outline plus a red alert dot | `Could not load GIF` / `Check the link in the widget settings. The widget will try again in a few minutes.` | `Could not load GIF` / `Check the link` |

The alert dot: a circle 18px (wide) or 16px (square) filled with `--alert`, a white `!` in Inter 700 11px, centred on the top right corner of the badge (half of it outside the badge).

### Failure variants

The failed state keeps the same look. Only the words change, picked by the cause:

| Cause | Title | Wide sub text | Square sub text |
| --- | --- | --- | --- |
| Network error, timeout, server error | `Could not load GIF` | `Check the link in the widget settings. The widget will try again in a few minutes.` | `Check the link` |
| Not a GIF (web page, other image type) | `Not a GIF` | `That link is not a GIF file. Paste the direct link to the .gif file.` | `Use a direct link` |
| File too large | `GIF is too large` | `The file is over 15 MB. Use a smaller GIF.` | `Over 15 MB` |
| Address is not a web address | `Not a valid link` | `The address must start with http or https.` | `Use http or https` |

Never show a raw error message, status code or stack trace on the widget.

## 7. Tokens

Exact values are in `references/tokens.css` and `references/tokens.json`.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--surface` | rgba(255,255,255,0.84) | rgba(28,30,32,0.72) | translucent blur surface under the frame |
| `--frame` | rgba(255,255,255,0.92) | rgba(28,30,32,0.82) | the 6px frame colour |
| `--ring` | rgba(255,255,255,0.70) | rgba(255,255,255,0.14) | 1px inset ring on the outer edge |
| `--slot` | #cfe0cf | #2a3a2f | slot colour in status states and around a contained GIF |
| `--slot-ink` | #3d4a40 | #c9d4cc | badge and sub text on the slot |
| `--ink` | #17181a | #f2f4f2 | titles |
| `--alert` | #c8261f | #c8261f | alert dot |

Contrast: `--slot-ink` on `--slot` is 6.76:1 in light and 7.89:1 in dark. `--ink` on `--slot` is 12.9:1 in light and 10.9:1 in dark. White on `--alert` is 5.6:1.

## 8. Type

Inter with fallback Adwaita Sans, then Cantarell. Weight 700 for titles and the `GIF` badge letters, weight 600 for sub text. Tabular figures on.

## 9. Getting the GIF

- Download once and keep a copy in a cache folder (for example `~/.cache/<app name>/gif/`, named from a hash of the address). On start, show the cached copy immediately with no loading state. Fetch again only when the address changes or the user presses Reload.
- If a fetch fails and a cached copy exists, keep playing the cached copy and do not show the failed state.
- Only the plain file is requested. No cookies, no login headers, no tracking.
- Allowed schemes: `http` and `https`. Follow up to 5 redirects. Never follow a redirect from `https` down to `http`.
- Timeouts: 10 seconds to connect, 30 seconds in total.
- Size limit: 15 MB. Stop the download and show the "too large" variant when it is exceeded (check the `Content-Length` header first and also count bytes while downloading).
- Check the file really is a GIF by its first six bytes (`GIF87a` or `GIF89a`) and not only the `Content-Type` header. Some hosts send the wrong header.
- Direct links only. Links to a web page that contains a GIF (a gallery or share page) are not supported and show the "Not a GIF" variant.
- Retry after a network failure after 5 minutes, then back off up to every 30 minutes. Do not retry for an invalid address or a file that is not a GIF until the setting changes or the user presses Reload.
- Never write the full address into logs. The query string can carry private tokens.

## 10. Checklist before calling it done

1. Compare against the reference PNGs in both themes at 2x. Positions, sizes and colours match.
2. No sharp square corner pixels and no dark outline at any radius the user can set, in both themes, at 100, 125 and 150 percent scaling, with a GIF playing in cover mode. The frame stays an even 6px all the way round, and the slot radius is the outer radius minus 6.
3. The frame looks the same in every state (empty, loading, failed, playing in cover and contain).
4. Square and wide shapes both work from the same code, switching in settings without restarting.
5. Empty, loading and failed states look like the reference. Failed variants only change words.
6. A cached GIF shows at once on start. A failed refresh keeps the cached GIF.
7. A web page link, a huge file and a non GIF image each show the right failure words.
8. Animations off in GNOME shows only the first frame. A locked screen pauses playback.
9. Switching the system theme updates the status states live.

## 11. Files in `references/`

| Path | What it is |
| --- | --- |
| `tokens.css` | Tokens for both themes as CSS variables, plus a base `.widget` rule |
| `tokens.json` | Same numbers as JSON |
| `png/gif-square-*.png`, `png/gif-wide-*.png` | The two shapes, framed, playing a placeholder GIF, 2x, light and dark |
| `png/gif-states-square-*.png`, `png/gif-states-wide-*.png` | Empty, loading and failed states for each shape, 2x, light and dark |
| `source/*.dc.html` | The boards as authored in the design file (light theme), HTML and inline CSS with exact measurements |
