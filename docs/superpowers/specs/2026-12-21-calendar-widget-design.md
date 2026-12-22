# Calendar widget — design

## Intent

A macOS-style calendar desktop widget showing the current month, with
today's date circled. Fourth and final widget in the v1 build order
(after Clock, the GitHub contribution graph, and the Photo booth).

## Goals

- A 168x168 card showing the full current month: month name, a
  weekday-letter header row, and a 7-column date grid.
- Today's date is the only filled shape: a solid red circle around its
  numeral, regardless of which weekday column it falls in.
- Weekend columns (Sunday, Saturday) are visually distinct from weekday
  columns by color, not by date — consistent for every row.
- Redraw automatically when the date rolls over to a new day, with no
  restart needed.
- Mirror the existing widgets' drag / collision / position-persistence
  / corner-radius / theme contract exactly (same shape as
  `widgets/clock.js`, `widgets/githubGraph.js`, `widgets/photoBooth.js`).

## Non-goals

- No month navigation (next/previous month, click to jump) — DESIGN.md
  §10 says widgets aren't interactive in v1 beyond dragging, and the
  spec describes only ever showing the current month.
- No events, reminders, or calendar-app integration of any kind — this
  is a static date display, not a calendar client.
- No neighbouring-month days in the empty cells before the 1st or after
  the last day (DESIGN.md §6: "No days from the neighbouring month").
- No year shown anywhere (DESIGN.md §6: "full month name in capitals,
  no year").

## Anti-goals

- A 6-row month (e.g. a month starting on Saturday with 31 days)
  changing the widget's height, or clipping/overlapping its last row —
  and symmetrically, a 4-row month (e.g. February 2026, a non-leap
  February starting on a Sunday) leaving an unexplained gap or forcing
  in a fake 5th row of blanks that DESIGN.md's "no neighbouring-month
  days" rule doesn't call for.
- The weekend-column color rule being applied by *date parity* or
  *past/future* instead of by column — DESIGN.md is explicit this is a
  column rule, confirmed against both reference renders (Saturday
  column numerals are grey in every row, not just some).
- Today's circle disappearing or losing its red fill because today
  happens to fall in a weekend column (confirmed in the light
  reference render: the 20th is a Sunday and still gets the full red
  circle, not grey text with no circle).
- The widget silently showing yesterday's date all day because nothing
  ever re-checks "has the date changed" after construction.

## Constraints

Carried verbatim from `CLAUDE.md` / `docs/design/DESIGN.md` §6, plus
exact values confirmed by viewing both reference renders directly
(`docs/design/references/png/calendar-light.png`,
`calendar-dark.png`) rather than trusting the spec text alone:

- 168x168 unit size, 16px padding on all sides (DESIGN.md §6, §3).
- Vertical order inside the padding: month label (14px line), 6px gap,
  weekday row (12px line), 4px gap, date grid filling the rest.
- Date grid: 7 columns, content width 136 (a column is ~19.43px); 4, 5,
  or 6 rows depending on the month (4 is the real minimum, not a
  hypothetical: a non-leap February starting on a Sunday — e.g.
  February 2026 — fills exactly 4 rows with no leading or trailing
  blank, since 28 days / 7 columns divides evenly only from a Sunday
  start). Row height is the remaining content height (136 − 14 − 6 −
  12 − 4 = 100px) divided by however many rows that month actually
  has — 25px for 4 rows, 20px for 5, ~16.67px for 6 — so a short month
  just gets taller rows, never a forced minimum row count. Widget
  height never changes regardless of row count.
- Weekday header: single letters, **S M T W T F S** (confirmed from
  the reference renders — DESIGN.md's text doesn't spell out the
  letter count).
- Column color rule (not by date): Sunday and Saturday columns (and
  their header letters) use `--ink-2`; Monday–Friday use `--ink`.
  Confirmed in both reference renders: every weekend-column numeral in
  every row is the lighter grey, every weekday-column numeral is the
  darker ink color, with no exceptions.
- Today: solid `--red` circle, 19px across, numeral in `--on-accent`,
  12px bold — the default sizing, used for both a 4-row and a 5-row
  month (DESIGN.md's spec and both reference renders only ever
  describe the 5-row case explicitly, and a 4-row month has *more*
  vertical room per row, not less, so there's no overflow reason to
  shrink it there). Only a 6-row month compresses to a 16px circle and
  11px bold numerals, the one case DESIGN.md explicitly calls out as
  needing it to keep the widget's height fixed. The circle is the only
  filled shape; it keeps its red fill even in a weekend column.
- **Month label color is `--red-text`, not `--red`** — confirmed by
  the dark render specifically: the "DECEMBER" label is a visibly
  lighter pink-red there (`--red-text` dark value, `#ff9288`) while
  today's circle stays the same solid red in both themes (`--red`,
  `#c8261f` in both). The light render alone doesn't discriminate
  between the two tokens — light `--red-text` (`#b8211b`) and light
  `--red` (`#c8261f`) are both dark reds, close enough to be
  indistinguishable by eye — so it's the dark render's much larger gap
  that actually settles this, not a comparison split evenly across
  both.
- **Month label / weekday-letter font sizes**, from `tokens.json`'s
  `calendar` block (never cited by DESIGN.md's prose, but present and
  exact, the same way `lib/clockFormat.js` already hardcodes the
  clock's sizes straight from this file): `monthLabel: 11`,
  `weekday: 10`. (Date numerals are `date: 12` / `dateSixRows: 11`,
  already covered by the "Today" bullet above and matching DESIGN.md's
  own text.)
- Week starts on Sunday; no neighbouring-month days in empty cells.
- Month label: full month name, uppercase, no year.
- Redraw at local midnight (exact mechanism is an implementation
  decision — see Decided below).
- Outer corner radius is the shared adjustable GSettings
  `corner-radius` (`CLAUDE.md` architecture), not DESIGN.md's fixed 22.
- Blur dropped project-wide; outer card is the existing solid
  `.gw-card` / `.gw-theme-light` / `.gw-theme-dark` classes, same as
  every other widget.
- Not interactive beyond dragging (DESIGN.md §10).

## Approaches considered

**Rendering mechanism.** Only one approach was seriously considered:
`St.DrawingArea` + Cairo + PangoCairo, exactly mirroring
`widgets/clock.js`'s `_repaint`/`_drawDigits` pattern (same
`area.get_theme_node().get_font()` + `PangoCairo.create_layout` +
`layout.get_pixel_size()` measurement-then-center approach, reusing its
proven text-centering math) and `widgets/githubGraph.js`'s rounded-cell
drawing (same `roundedRectPath` helper, reusable verbatim for today's
circle via `cr.arc` or the existing helper with equal corner radii).
An `St.Label`-per-cell approach (42 or so child labels) was not
seriously considered: this project already hit a real bug with
CSS-driven `St.Label` font metrics being unreliable at paint time
(`widgets/clock.js`'s own comment: "the overlap the design review found
came from trusting St.Label's CSS-driven font size at paint time"), so
there's no reason to reintroduce that risk here when the proven
alternative already exists and this widget's whole grid is static text
anyway (cheaper to draw as one surface than manage ~42 child actors).

**Redraw timing.** Two options:
1. **Schedule a one-shot `GLib.timeout_add_seconds` to fire at the next
   local midnight, then reschedule after each fire.** Precise, but
   fragile: a suspended/sleeping machine can miss the exact wall-clock
   moment, and DST transitions make "seconds until midnight" fiddly to
   get exactly right.
2. **A periodic unconditional repaint every 60 seconds, exactly
   mirroring `widgets/clock.js`'s own `_scheduleTick`** (which calls
   `queue_repaint()` unconditionally every second with no "did anything
   change" check at all). `_repaint` always recomputes "today" fresh
   from the live clock and redraws the whole grid; on 59 of every 60
   ticks that's a no-op repaint of identical content, which is the same
   cost class clock.js already pays every single second, so it's not a
   new kind of expense. Self-correcting after a suspend/resume or a DST
   shift for free — it doesn't track "the last thing it drew" at all,
   so there's nothing to get out of sync. A few seconds of day-boundary
   latency (worst case, up to 60s) is invisible for a calendar widget.

Chose option 2: no new state to track (no "last-rendered date" field,
no comparison step), genuinely identical in shape to the clock's own
proven timer rather than a variant of it, and robust to exactly the
kind of real-world interruption (laptop suspend) a single desktop
widget has to survive for days at a time.

## Decided (the "how", this session)

- File layout mirrors the GitHub widget's split: a pure, TDD'd
  `lib/calendarGrid.js` for every date-math and layout decision, and
  `widgets/calendar.js` for the actual Cairo/PangoCairo drawing plus
  the drag/collision/corner-radius/theme/destroy contract. **No `ui/`
  file, and no `extension.js` involvement in reading the date at all**
  — unlike GitHub (network fetch, needs `extension.js` to own a
  refresh timer tied to settings changes) or Photo (file listing,
  thumbnail cache, both GI-dependent enough to want their own files),
  Calendar is fully self-contained the same way `widgets/clock.js` is:
  `widgets/calendar.js` reads `GLib.DateTime.new_now_local().format(
  '%Y-%m-%d')` itself, directly inside its own repaint, the same way
  `clock.js`'s own `_repaint` calls `new Date()` itself rather than
  having `extension.js` hand it the time.
- Pure logic, mirroring `lib/githubContributions.js`'s plain-ISO-string
  convention: date math takes a `todayIso` ("YYYY-MM-DD") string from
  the caller rather than reading live date state itself, and uses
  UTC-anchored `Date` arithmetic (`setUTCDate`/`getUTCDay`) for the
  same reason `selectWindow` does — these are abstract calendar days,
  not instants, and UTC-anchoring keeps the runtime's own local
  timezone from shifting which day a date string lands on.
  - `parseIsoDate(todayIso) -> {year, month, day}` (`month` 0-11, so it
    feeds directly into `Date`'s own month indexing without an
    off-by-one translation anywhere else).
  - `daysInMonth(year, month) -> number` — `new Date(Date.UTC(year,
    month + 1, 0)).getUTCDate()` (the standard "day 0 of next month"
    trick), so a leap February's 29 days falls out of the same UTC
    arithmetic as every other month, with no separate leap-year branch
    or lookup table to maintain or miss.
  - `firstWeekdayColumn(year, month) -> number` (0 = Sunday .. 6 =
    Saturday — the column the 1st falls in). `buildCalendarWeeks` is
    implemented in terms of this function (one shared source of truth
    for the weekday math, instead of two independent calculations that
    could drift apart); `firstWeekdayColumn` is exported in its own
    right mainly so that calculation has a direct, isolated unit test.
    `widgets/calendar.js` itself only ever calls `buildCalendarWeeks`,
    `monthLabel`, and `calendarCellMetrics` — never this one directly.
  - `buildCalendarWeeks(year, month) -> Array<Array<number | null>>`
    (rows of exactly 7 columns each; `null` for the empty cells before
    the 1st or after the last day; 4, 5, or 6 rows depending on the
    month, per the Constraints section above).
  - `monthLabel(month) -> string` (full month name, uppercase, e.g.
    `"DECEMBER"` — takes only `month`, not `year`, since the name
    doesn't depend on which year it is and DESIGN.md explicitly says
    the label never shows one).
  - `isWeekendColumn(column) -> boolean` (`column === 0 || column ===
    6`).
  - `calendarCellMetrics(weekCount) -> {circleSize, numeralSize}` —
    `{16, 11}` when `weekCount === 6`, `{19, 12}` otherwise (covers
    both the 4-row and 5-row cases, which share DESIGN.md's one
    documented default sizing — see Constraints above).
- "Today" is identified by day-number match within the already-known
  current year/month (v1 never shows a month other than the current
  one, so there's no cross-month ambiguity to resolve).
- The widget owns its own 60-second repaint timer internally, the same
  shape as `widgets/clock.js`'s `_scheduleTick`: `GLib.timeout_add_seconds`
  calling `this._face.queue_repaint()` unconditionally on every tick,
  `GLib.source_remove` in `destroy()`. No "last-rendered date" field,
  no comparison — `_repaint` just reads the live date and redraws,
  every time, exactly like the clock's digits do every second. This is
  purely about the widget's own rendering cadence, not external data,
  so it doesn't belong in `extension.js` the way the GitHub widget's
  network-refresh timer does.
- Text rendering mirrors `widgets/clock.js`'s established pattern
  exactly: `area.get_theme_node().get_font()` as the base font (so
  `--font-ui` still cascades normally — no forced family override is
  needed here, unlike the clock's Barlow Condensed situation), copied
  and resized per label via `PangoCairo.create_layout` +
  `layout.get_pixel_size()` for true centering. Month label and weekday
  letters are bold (`Pango.Weight.BOLD`), matching both reference
  renders' visibly heavier stroke. **Revised after a closer look at the
  reference renders**: date numerals are bold in weekday columns and
  regular weight in weekend columns (plus today's, always bold,
  per DESIGN.md) — a genuine stroke-weight difference visible in both
  `calendar-light.png` and `calendar-dark.png`, not just the lighter
  `--ink-2` color reading as thinner. The original version of this doc
  said numerals were regular weight except today's, missing this.
- GSettings: `calendar-enabled` (bool, default **`true`** — unlike
  GitHub/Photo, which default to `false` because they need the user's
  own content in place first to be useful, Calendar needs zero
  configuration and is immediately useful, the same reasoning
  `clock-enabled` already defaults to `true` on), `calendar-x` /
  `calendar-y` (int, default `-1`).
- Default spawn position: `(40, 412)` — the existing three widgets
  already form a grid (clock at (40,40) and photo at (224,40) side by
  side in one row — 168 + 16 gap + 168 = exactly photo's x offset from
  clock; the GitHub graph at (40,228), 352 wide, filling the row below
  both). Calendar continues that same grid downward: 228 + 168 (github
  row height) + 16 (gap) = 412, same left margin as clock and github.
- Outer card reuses the existing `.gw-card` / `.gw-theme-light` /
  `.gw-theme-dark` classes verbatim, same as every other widget.

## What's left to the builder

- Exact Cairo drawing calls for today's circle (likely reusing
  `widgets/githubGraph.js`'s `roundedRectPath`-style helper with equal
  width/height and a radius of half the circle size, or a direct
  `cr.arc` full-circle call — whichever reads more clearly for a true
  circle rather than a rounded square).
- Exact widget class structure (`GObject.registerClass` shape) —
  mirrors `widgets/clock.js` most closely of the three existing
  widgets, since both are self-contained, no-external-data,
  Cairo-drawn, self-ticking widgets.
- Adding `calendar-enabled`/`calendar-x`/`calendar-y` to
  `schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml` also
  requires running `glib-compile-schemas schemas/` afterward (per
  `CLAUDE.md`'s documented gotcha — the compiled schema is git-ignored
  and nothing regenerates it automatically) before prefs or any
  GSettings read/write involving these keys will work.
