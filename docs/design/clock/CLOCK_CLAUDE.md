# Clock widget, project context

One GNOME desktop widget: the time, with a tick ring that counts seconds. It is already built. The full visual specification is `CLOCK_DESIGN.md`; read it before changing the widget's look. Exact numbers are in `references/tokens.css`, and the target renders are in `references/png/`.

## Code

`lib/clockFormat.js` and `lib/clockTicks.js` (time text and ring geometry) and `widgets/clock.js` (drawing).

## Hard rules

1. Size is 168 x 168.
2. Digits only: 12 hour time, no leading zero, no caption, no AM or PM.
3. Digits never touch the ring: measure the real text and shrink it if needed.
4. One more tick lights up each second, resetting every minute.
5. Do not move `references/clock-ticks.json` without updating `lib/clockTicks.test.js`, which reads it.
6. Theme follows the system, live. Cards are solid, with no blur.
7. The shared corner radius setting (0 to 40) must keep working.
8. Use only the colours in `references/tokens.css`.
9. Never show raw errors on the widget.

## Definition of done

The checklist in section 5 of `CLOCK_DESIGN.md` passes in both themes, and `npm test` passes.
