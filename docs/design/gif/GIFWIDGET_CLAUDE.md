# GIF widget, project context

> **What was built differs.** The GIF is a file on the user's computer,
> never a web link, and cards are solid, not blurred. So everything here
> about addresses, downloading, caching, retrying and blur does not apply.
> `docs/superpowers/specs/2026-12-23-gif-widget-design.md` replaces those
> parts, including the settings and the exact words. Sizes, colours and
> layout below still apply.

Build one GNOME desktop widget that plays a GIF. The user pastes the web address of a GIF in the widget settings, and the widget downloads it and plays it in a loop. The full visual and behaviour specification is `GIFWIDGET_DESIGN.md`. Read it before writing code. Exact numbers are in `references/tokens.css`. The target renders are in `references/png/`.

## Environment

- Arch Linux, GNOME on Wayland.
- The widget is part of a set of desktop widgets that share one surface style. This task covers only the GIF widget. Reuse the project's existing shared surface, theme and corner radius code if it exists. Do not duplicate it and do not change it.

## Hard rules

1. One widget with two shapes, chosen in settings: square 168 x 168 and wide 352 x 168. Same code, same settings, same states.
2. The widget has a 6px frame (the same frame style as a picture frame) and the content sits in a rounded slot inside it. Outer corner radius is 22 by default and the existing user setting for corner radius must drive it. The slot radius is always the outer radius minus 6. The GIF is clipped to the slot radius.
3. Corners must be clean at every radius the user can choose: no sharp square remnants, no faint dark outline, an even frame all the way round. The frame is padding on the surface, not a border. Mask the blur and clip every child to the right rounded shape.
4. Theme follows the system. Light system theme gives a light translucent surface with dark text, dark system theme gives a dark translucent surface with light text. The blur is always on. Never add a solid fallback background.
5. Font is Inter, weight 700 for titles and 600 for sub text, with fallbacks Adwaita Sans, then Cantarell.
6. Use only the colours in `tokens.css`.
7. Never show raw errors, status codes or stack traces on the widget. Use the words in the design file.
8. Fetching rules are strict: http and https only, 15 MB limit, 10 second connect and 30 second total timeout, check the GIF magic bytes, no cookies or login headers, no https to http redirects, never log the full address.
9. If the system has animations turned off, show only the first frame.

## Workflow

- Keep the data layer separate from drawing: one function takes the saved address and returns either a path to a verified cached GIF or an error kind (network, not a GIF, too large, invalid address). The drawing code only depends on that result.
- Show a cached GIF immediately on start. Keep it if a refresh fails.
- Decode lazily and keep memory bounded. Pause when the widget is hidden, the screen is locked or the display is off.
- Build in this order: settings and address validation, fetch and cache, the frame and slot, status states (empty, loading, failed), playing state in cover mode, contain mode, pause and reduced animation rules. After each step compare against the reference PNGs in both themes at 2x and fix differences before moving on.

## Definition of done

The checklist in section 10 of `GIFWIDGET_DESIGN.md` passes in both themes and both shapes.
