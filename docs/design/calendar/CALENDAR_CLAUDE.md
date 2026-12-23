# Calendar widget, project context

One GNOME desktop widget: the current month with today circled. It is already built. The full visual specification is `CALENDAR_DESIGN.md`; read it before changing the widget's look. Exact numbers are in `references/tokens.css`, and the target renders are in `references/png/`.

## Code

`lib/calendarGrid.js` (which day goes in which cell) and `widgets/calendar.js` (drawing).

## Hard rules

1. Size is 168 x 168, padding 12.
2. Colour dates by column (weekend grey, weekday primary), never by past or future.
3. No year, no days from neighbouring months, week starts on Sunday.
4. Redraw at local midnight.
5. Theme follows the system, live. Cards are solid, with no blur.
6. The shared corner radius setting (0 to 40) must keep working.
7. Use only the colours in `references/tokens.css`.
8. Never show raw errors on the widget.

## Definition of done

The checklist in section 5 of `CALENDAR_DESIGN.md` passes in both themes, and `npm test` passes.
