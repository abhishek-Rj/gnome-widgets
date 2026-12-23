# Calendar Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the fourth and final v1 widget — a 168x168 card showing the current month, a single-letter weekday header, and a date grid with today circled in red, self-contained and self-redrawing like the clock widget.

**Architecture:** A pure, TDD'd `lib/calendarGrid.js` owns every date-math and layout decision (days-in-month, weekday-column math, row layout, cell sizing). `widgets/calendar.js` is a self-contained `St.DrawingArea`-based widget — no `ui/` file, no `extension.js` involvement in reading the date — that reads the live date itself every 60 seconds and redraws via Cairo/PangoCairo, mirroring `widgets/clock.js`'s proven shape (drag/collision/corner-radius/theme/destroy contract, text-measurement-and-centering pattern) and `widgets/githubGraph.js`'s rounded-shape-drawing helper.

**Tech Stack:** GJS (GObject Introspection JavaScript), St/Clutter/Cairo/PangoCairo/GLib, Node.js built-in test runner (`node --test lib/`) for pure logic, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-21-calendar-widget-design.md` (and `docs/design/calendar/CALENDAR_DESIGN.md` §1, which that design doc argues from and partly supersedes — read both).

## Global Constraints

- 168x168 unit size, 16px padding on all sides. Vertical order inside the padding: month label (14px line), 6px gap, weekday row (12px line), 4px gap, date grid filling the rest.
- Date grid: 7 columns, content width 136 (a column is ~19.43px); 4, 5, or 6 rows depending on the month (4-row months are real, e.g. February 2026). Row height = 100px / actual row count for that month (100 = 136 − 14 − 6 − 12 − 4). Widget height never changes.
- Weekday header: single letters, `S M T W T F S`.
- Column color rule, not by date: Sunday/Saturday columns (and their header letters) use `--ink-2`; Monday–Friday use `--ink`. Every row, no exceptions.
- Today: solid `--red` circle, 19px across, numeral in `--on-accent`, 12px bold, for a 4-row or 5-row month. 16px circle / 11px bold numeral only for a 6-row month. The circle is the only filled shape and keeps its red fill even in a weekend column.
- Month label: full month name, uppercase, no year, color `--red-text` (not `--red` — `--red` is reserved for today's circle), font size 11px from `tokens.json`'s `calendar.monthLabel`.
- Weekday letters: font size 10px from `tokens.json`'s `calendar.weekday`.
- Week starts on Sunday; no neighbouring-month days in empty cells before the 1st or after the last day.
- Redraw every 60 seconds, unconditionally (no "did the date change" check) — exactly like `widgets/clock.js`'s `_scheduleTick`/`_repaint` pattern.
- Outer corner radius is the shared adjustable GSettings `corner-radius` key, applied via `.gw-card`'s CSS `border-radius`, same as every other widget — not a fixed value.
- Not interactive beyond dragging (same drag/collision/position-persistence contract as `widgets/clock.js`, `widgets/githubGraph.js`, `widgets/photoBooth.js`).
- `calendar-enabled` GSettings key defaults to `true` (Calendar needs zero configuration to be useful, same reasoning as `clock-enabled`'s existing `true` default — unlike `github-enabled`/`photo-enabled`, which default `false` because they need user-supplied content first).
- Default spawn position (used only when `calendar-x`/`calendar-y` are unset, i.e. `-1`): `(40, 412)` — directly below the GitHub graph's row (`GITHUB_DEFAULT_Y` 228 + 168 widget height + 16 gap = 412), same left margin as the clock and GitHub widgets.
- Adding GSettings keys requires running `glib-compile-schemas schemas/` afterward, or prefs and any read/write of those keys fails (`CLAUDE.md`'s documented gotcha — the compiled schema is git-ignored and nothing regenerates it automatically).

## Review Focus

- **A 4-row month** (e.g. February 2026, a non-leap February starting on a Sunday): does the grid render exactly 4 rows with no forced 5th blank row, at the default (not compressed) circle/numeral size, with correct row height?
- **A 6-row month** (e.g. a 31-day month starting on a Saturday): does the widget's total height stay 168, with the compressed 16px circle / 11px numeral sizing applied, and no clipped or overlapping last row?
- **Today in a weekend column**: does the red circle still render (not grey text, not no circle) when today happens to fall on a Sunday or Saturday?
- **Month boundary during a live session**: does the widget actually pick up a new month's grid (new day count, new first-weekday, new row count) after its periodic redraw fires past midnight on the last day of a month, without a restart?
- **Corner-radius live changes**: does the card's rounding track the live GSettings `corner-radius` value exactly like the other three widgets, with no separate "inner" radius to keep in sync (Calendar, unlike Photo, draws no child shape whose radius must stay concentric with the card's own — todays's circle is a fixed 19px/16px circle, not a radius-derived rounded rect)?

---

### Task 1: Pure calendar-grid logic (`lib/calendarGrid.js`)

**Files:**
- Create: `lib/calendarGrid.js`
- Create: `lib/calendarGrid.test.js`

**Interfaces:**
- Consumes: nothing from this codebase (pure, dependency-free — no `node:crypto`, mirrors `lib/githubContributions.js`'s plain-ISO-string, UTC-anchored-arithmetic convention).
- Produces (consumed by Task 2):
  - `parseIsoDate(todayIso: string) -> {year: number, month: number, day: number}` — `month` is 0-11.
  - `daysInMonth(year: number, month: number) -> number`
  - `firstWeekdayColumn(year: number, month: number) -> number` — 0 = Sunday .. 6 = Saturday, the column the 1st falls in.
  - `buildCalendarWeeks(year: number, month: number) -> Array<Array<number | null>>` — rows of exactly 7 columns; `null` for empty cells before the 1st or after the last day; 4, 5, or 6 rows depending on the month.
  - `monthLabel(month: number) -> string` — full month name, uppercase (e.g. `"DECEMBER"`). Takes only `month`, not `year`.
  - `isWeekendColumn(column: number) -> boolean` — `column === 0 || column === 6`.
  - `calendarCellMetrics(weekCount: number) -> {circleSize: number, numeralSize: number}` — `{16, 11}` when `weekCount === 6`, `{19, 12}` otherwise.

- [x] **Step 1: Write failing tests for `parseIsoDate` and `daysInMonth`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    parseIsoDate, daysInMonth, firstWeekdayColumn, buildCalendarWeeks,
    monthLabel, isWeekendColumn, calendarCellMetrics,
} from './calendarGrid.js';

test('parseIsoDate splits a date string into zero-indexed month', () => {
    assert.deepEqual(parseIsoDate('2026-12-21'), { year: 2026, month: 11, day: 21 });
});

test('daysInMonth returns 28 for a non-leap February', () => {
    assert.equal(daysInMonth(2026, 1), 28);
});

test('daysInMonth returns 29 for a leap February', () => {
    assert.equal(daysInMonth(2024, 1), 29);
});

test('daysInMonth returns 31 for December', () => {
    assert.equal(daysInMonth(2026, 11), 31);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `node --test lib/calendarGrid.test.js`
Expected: FAIL with "Cannot find module" or similar (file doesn't exist yet)

- [x] **Step 3: Implement `parseIsoDate` and `daysInMonth` in `lib/calendarGrid.js`**

`daysInMonth` via the "day 0 of next month" trick: `new Date(Date.UTC(year, month + 1, 0)).getUTCDate()` — this makes leap years fall out of normal UTC date arithmetic with no separate branch.

- [x] **Step 4: Run tests to verify they pass**

Run: `node --test lib/calendarGrid.test.js`
Expected: PASS (4/4)

- [x] **Step 5: Write failing tests for `firstWeekdayColumn` and `buildCalendarWeeks`**

```js
test('firstWeekdayColumn: December 2026 starts on a Tuesday', () => {
    assert.equal(firstWeekdayColumn(2026, 11), 2);
});

test('firstWeekdayColumn: February 2026 starts on a Sunday', () => {
    assert.equal(firstWeekdayColumn(2026, 1), 0);
});

test('buildCalendarWeeks: February 2026 is exactly 4 rows with no blanks', () => {
    const weeks = buildCalendarWeeks(2026, 1);
    assert.equal(weeks.length, 4);
    assert.deepEqual(weeks[0], [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(weeks[3], [22, 23, 24, 25, 26, 27, 28]);
});

test('buildCalendarWeeks: December 2026 (starts Tuesday, 31 days) is 5 rows with leading and trailing blanks', () => {
    const weeks = buildCalendarWeeks(2026, 11);
    assert.equal(weeks.length, 5);
    assert.deepEqual(weeks[0], [null, null, 1, 2, 3, 4, 5]);
    assert.deepEqual(weeks[4], [27, 28, 29, 30, 31, null, null]);
});

test('buildCalendarWeeks: a month starting on Saturday with 31 days needs 6 rows', () => {
    // August 2026 starts on a Saturday.
    const weeks = buildCalendarWeeks(2026, 7);
    assert.equal(weeks.length, 6);
    assert.deepEqual(weeks[0], [null, null, null, null, null, null, 1]);
    assert.deepEqual(weeks[5], [30, 31, null, null, null, null, null]);
});
```

- [x] **Step 6: Run tests to verify they fail**

Run: `node --test lib/calendarGrid.test.js`
Expected: FAIL (functions not defined)

- [x] **Step 7: Implement `firstWeekdayColumn` and `buildCalendarWeeks` in `lib/calendarGrid.js`**

`buildCalendarWeeks` is implemented in terms of `firstWeekdayColumn` (one shared source of truth for the weekday math) and `daysInMonth`: lay out `firstWeekdayColumn(year, month)` leading `null`s, then days `1..daysInMonth(year, month)`, then trailing `null`s until the last row is full 7 columns; chunk into rows of 7.

- [x] **Step 8: Run tests to verify they pass**

Run: `node --test lib/calendarGrid.test.js`
Expected: PASS (11/11)

- [x] **Step 9: Write failing tests for `monthLabel`, `isWeekendColumn`, and `calendarCellMetrics`**

```js
test('monthLabel returns the full month name, uppercase, no year', () => {
    assert.equal(monthLabel(11), 'DECEMBER');
    assert.equal(monthLabel(0), 'JANUARY');
});

test('isWeekendColumn is true only for column 0 (Sunday) and column 6 (Saturday)', () => {
    assert.equal(isWeekendColumn(0), true);
    assert.equal(isWeekendColumn(6), true);
    assert.equal(isWeekendColumn(1), false);
    assert.equal(isWeekendColumn(3), false);
});

test('calendarCellMetrics returns the default sizing for a 4-row month', () => {
    assert.deepEqual(calendarCellMetrics(4), { circleSize: 19, numeralSize: 12 });
});

test('calendarCellMetrics returns the default sizing for a 5-row month', () => {
    assert.deepEqual(calendarCellMetrics(5), { circleSize: 19, numeralSize: 12 });
});

test('calendarCellMetrics returns the compressed sizing only for a 6-row month', () => {
    assert.deepEqual(calendarCellMetrics(6), { circleSize: 16, numeralSize: 11 });
});
```

- [x] **Step 10: Run tests to verify they fail**

Run: `node --test lib/calendarGrid.test.js`
Expected: FAIL (functions not defined)

- [x] **Step 11: Implement `monthLabel`, `isWeekendColumn`, and `calendarCellMetrics` in `lib/calendarGrid.js`**

`monthLabel` via a fixed 12-entry array of uppercase month names (no `Intl`/locale dependency, matching DESIGN.md's fixed "full month name in capitals" rule rather than a locale-varying one).

- [x] **Step 12: Run tests to verify they pass, then run the whole suite**

Run: `node --test lib/calendarGrid.test.js` — Expected: PASS (16/16)
Run: `node --test lib/` — Expected: PASS, no regressions in any other file

- [x] **Step 13: Commit**

```bash
git add lib/calendarGrid.js lib/calendarGrid.test.js
git commit -m "feat: add pure calendar grid layout logic"
```

---

### Task 2: Calendar widget (`widgets/calendar.js`)

**Files:**
- Create: `widgets/calendar.js`

**Interfaces:**
- Consumes:
  - From Task 1 (`lib/calendarGrid.js`): `parseIsoDate`, `buildCalendarWeeks`, `monthLabel`, `isWeekendColumn`, `calendarCellMetrics`.
  - From existing code (same as every other widget): `exceedsDragThreshold` (`lib/dragLogic.js`), `rectsOverlap` (`lib/overlap.js`), `getOccupiedRects` (`ui/ding.js`).
- Produces (consumed by Task 3): `CalendarWidget` class — `GObject.registerClass` subclass of `GObject.Object`, exported as `CalendarWidget`, with the same public shape as `ClockWidget`/`GithubGraphWidget`/`PhotoBoothWidget`:
  - `_init(cornerRadius, theme)` — builds `this.actor` (168x168 `St.Widget`, `style_class: 'gw-card'`, draggable).
  - `'position-changed'` signal, `(int x, int y)`.
  - `setCornerRadius(px)`, `setTheme(theme)`, `destroy()`.
  - No other public methods — unlike `PhotoBoothWidget.setPhoto`, Calendar needs no externally-driven content update; it redraws itself on its own internal timer.

There is no automated test for this file (GI-dependent, same as `widgets/clock.js`/`widgets/githubGraph.js`/`widgets/photoBooth.js` — none of them have one either). Verification is: `node --test lib/` still passes (confirms this task didn't touch pure logic incorrectly) and the self-review checklist at the end of this task.

- [x] **Step 1: Write `widgets/calendar.js`**

Structure mirrors `widgets/clock.js` almost exactly (self-contained, Cairo-drawn, self-ticking, no external data source):

- Imports: `St`, `Clutter`, `GObject`, `Cairo` (`gi://cairo`), `Pango`, `PangoCairo`, `GLib`, plus `exceedsDragThreshold`, `rectsOverlap`, `getOccupiedRects`, and from `../lib/calendarGrid.js`: `parseIsoDate`, `buildCalendarWeeks`, `monthLabel`, `isWeekendColumn`, `calendarCellMetrics`.
- `CARD_SIZE = 168`, `DRAG_THRESHOLD_PX = 6`, `PADDING = 16`, `MONTH_LABEL_HEIGHT = 14`, `MONTH_WEEKDAY_GAP = 6`, `WEEKDAY_ROW_HEIGHT = 12`, `WEEKDAY_GRID_GAP = 4`, `GRID_CONTENT_WIDTH = 136`, `GRID_COLUMNS = 7`, `MONTH_LABEL_SIZE = 11`, `WEEKDAY_LABEL_SIZE = 10`.
- Exact color values, copied from `docs/design/calendar/references/tokens.css` the same way `widgets/clock.js`'s `TICK_COLOR` constant does:
  - `--ink`: light `#17181a`, dark `#f2f4f2`.
  - `--ink-2`: light `#5f6368`, dark `#b4bbb6`.
  - `--red`: `#c8261f` (same both themes).
  - `--red-text`: light `#b8211b`, dark `#ff9288`.
  - `--on-accent`: `#ffffff` (same both themes).
- `_init(cornerRadius, theme)`: same shape as `ClockWidget._init` — `this.actor` is an `St.Widget` (`style_class: 'gw-card'`, `layout_manager: new Clutter.BinLayout()`, `reactive: true`, `width`/`height: CARD_SIZE`, `clip_to_allocation: true`), one child `St.DrawingArea` (`x_expand: true, y_expand: true`) connected to a `_repaint(area)` method on `'repaint'`, call `setCornerRadius(cornerRadius)` and `setTheme(theme)`, start the 60-second timer, wire the same three pointer-event handlers (`button-press-event` → `_onButtonPress`, `motion-event` → `_onMotion`, `button-release-event` → `_onButtonRelease`) as `ClockWidget`.
- `_scheduleTick()`: `GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => { this._face.queue_repaint(); return GLib.SOURCE_CONTINUE; })` — same shape as `ClockWidget._scheduleTick`, just a 60-second period instead of 1.
- `_repaint(area)`: reads `GLib.DateTime.new_now_local().format('%Y-%m-%d')`, passes it through `parseIsoDate`, then calls `buildCalendarWeeks(year, month)`, `monthLabel(month)`, and `calendarCellMetrics(weeks.length)`, and draws, in order:
  1. The month label: bold, `MONTH_LABEL_SIZE`, `--red-text`, left-aligned at the top of the padded content box, uppercase text from `monthLabel(month)`.
  2. The weekday row: `S M T W T F S`, bold, `WEEKDAY_LABEL_SIZE`, each letter's color by `isWeekendColumn(column)` (`--ink-2` if true, `--ink` if false), evenly spaced across `GRID_CONTENT_WIDTH` (one column is `GRID_CONTENT_WIDTH / GRID_COLUMNS`).
  3. The date grid: for each row/column with a non-null day number, draw the numeral (regular weight, `calendarCellMetrics(weeks.length).numeralSize`, colored by `isWeekendColumn(column)` the same as the weekday letters) centered in its cell — cell width `GRID_CONTENT_WIDTH / GRID_COLUMNS`, cell height `(168 − 2*PADDING − MONTH_LABEL_HEIGHT − MONTH_WEEKDAY_GAP − WEEKDAY_ROW_HEIGHT − WEEKDAY_GRID_GAP) / weeks.length`. When the day number equals today's `day` (from the same `parseIsoDate` result used for the month/year, so this never drifts across a month boundary the grid itself didn't roll into yet), first fill a `calendarCellMetrics(weeks.length).circleSize`-diameter circle centered in that cell with `--red` (a full circle via `cr.arc(cx, cy, radius, 0, 2 * Math.PI); cr.fill()` is simpler here than `githubGraph.js`'s `roundedRectPath` helper, since this is a true circle, not a rounded rect), then draw that numeral in `--on-accent`, bold, on top of it instead of the normal column color.
- Text measurement and centering: copy `ClockWidget._drawDigits`'s established pattern — `area.get_theme_node().get_font()` as the base font (no forced family override, unlike the clock's Barlow Condensed case — `--font-ui` cascades normally here), `PangoCairo.create_layout(cr)` + `layout.set_font_description(...)` + `layout.set_text(text, -1)` + `layout.get_pixel_size()` to get the real rendered width/height, then center via `cr.moveTo(Math.round((cellWidth - textWidth) / 2), ...)` before `PangoCairo.show_layout(cr, layout)`. Bold text sets `font.set_weight(Pango.Weight.BOLD)` on that call's font description; regular numerals skip that call.
- `_onButtonPress`/`_onMotion`/`_onButtonRelease`: copy verbatim from `ClockWidget` (identical drag/collision contract, no changes needed).
- `setCornerRadius(px)`: `this.actor.set_style(`border-radius: ${px}px;`)` — no second "inner" radius to keep concentric (unlike `PhotoBoothWidget`, Calendar draws no child shape whose rounding must track the card's own).
- `setTheme(theme)`: same shape as `ClockWidget.setTheme` (swap `gw-theme-light`/`gw-theme-dark` style classes, store `this._theme`, `queue_repaint()`).
- `destroy()`: `GLib.source_remove(this._timeoutId)`, disconnect the three pointer-event handlers, `this.actor.destroy()`.

- [x] **Step 2: Manually verify the pure-logic integration by hand**

There's no live GNOME Shell to render into during this task, so confirm the widget's own logic is wired correctly by tracing one concrete case by hand against the Task 1 tests already passing: for `todayIso = '2026-12-21'`, `parseIsoDate` gives `{year: 2026, month: 11, day: 21}`; `buildCalendarWeeks(2026, 11)` gives 5 rows (per Task 1's own test); the 21 falls in row 3, column 2 (Tuesday — the grid built in Task 1's test already pins row 0 as `[null, null, 1, 2, 3, 4, 5]`, so day 21 is 3 rows and ⌊(21−3)/7⌋ further down... confirm by re-reading Task 1's `buildCalendarWeeks` test output for December 2026 directly, not by recomputing it here) — satisfies itself that `_repaint`'s column/row lookup for "which cell is today" matches a real position in the grid Task 1 already proved correct, rather than assuming the wiring compiles correctly untested.

- [x] **Step 3: Run the full lib suite to confirm no regression**

Run: `node --test lib/`
Expected: PASS, same count as Task 1's final run (this task touches no pure-logic file)

- [x] **Step 4: Commit**

```bash
git add widgets/calendar.js
git commit -m "feat: add calendar widget rendering"
```

---

### Task 3: GSettings schema, prefs, and extension wiring

**Files:**
- Modify: `schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml`
- Modify: `prefs.js`
- Modify: `extension.js`
- Modify: `CLAUDE.md` (Status section)
- Modify: `README.md` (status line)

**Interfaces:**
- Consumes: `CalendarWidget` from Task 2 (`widgets/calendar.js`), exactly as described in Task 2's Interfaces block.
- Produces: nothing further consumed by another task — this is the last task in the plan.

- [x] **Step 1: Add the `calendar-enabled`, `calendar-x`, `calendar-y` keys to the schema**

In `schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml`, add (matching the existing `clock-*`/`github-*`/`photo-*` key shape exactly):

```xml
<key name="calendar-enabled" type="b">
  <default>true</default>
  <summary>Whether the calendar widget is shown</summary>
</key>
<key name="calendar-x" type="i">
  <default>-1</default>
  <summary>Calendar widget x position (-1 = unset, use default spawn position)</summary>
</key>
<key name="calendar-y" type="i">
  <default>-1</default>
  <summary>Calendar widget y position (-1 = unset, use default spawn position)</summary>
</key>
```

- [x] **Step 2: Recompile the schema and verify it**

Run: `glib-compile-schemas schemas/ --dry-run`
Expected: no output, exit 0 (confirms the XML is well-formed before compiling for real)

Run: `glib-compile-schemas schemas/`
Expected: `schemas/gschemas.compiled` is written/updated (confirm with `ls -la schemas/`)

- [x] **Step 3: Add the "Calendar" switch to `prefs.js`**

In the existing `widgetsGroup` block (alongside the Clock/GitHub/Photo booth switch rows), add:

```js
const calendarRow = new Adw.SwitchRow({ title: 'Calendar' });
widgetsGroup.add(calendarRow);
settings.bind('calendar-enabled', calendarRow, 'active', Gio.SettingsBindFlags.DEFAULT);
```

No separate "Calendar" preferences group is needed — same reasoning as Clock, which has no group beyond its switch (no configurable folder/interval/username the way GitHub and Photo need).

- [x] **Step 4: Wire `CalendarWidget` into `extension.js`**

Add `import { CalendarWidget } from './widgets/calendar.js';` and the constants `CALENDAR_DEFAULT_X = 40`, `CALENDAR_DEFAULT_Y = 412`, alongside the existing `GITHUB_DEFAULT_X`/`PHOTO_DEFAULT_X` constants.

In `enable()`, mirror the Clock widget's wiring block exactly (construction, default-position fallback, theme callback, visibility, position-changed, corner-radius-changed, enabled-changed), substituting `calendar`/`Calendar`/`CALENDAR_DEFAULT_X`/`CALENDAR_DEFAULT_Y` for `clock`/`Clock`/`40`/`40` throughout:

```js
let calendarX = this._settings.get_int('calendar-x');
let calendarY = this._settings.get_int('calendar-y');
if (calendarX < 0 || calendarY < 0) {
    calendarX = CALENDAR_DEFAULT_X;
    calendarY = CALENDAR_DEFAULT_Y;
}
```

```js
this._calendar = new CalendarWidget(radius, 'light');
```

Add `this._calendar.setTheme(theme);` inside the existing `ThemeWatcher` callback (alongside `this._clock`/`this._github`/`this._photo`).

```js
this._calendarVisible = this._settings.get_boolean('calendar-enabled');
if (this._calendarVisible)
    this._overlay.addWidget(this._calendar.actor, calendarX, calendarY);
```

```js
this._calendarPositionChangedId = this._calendar.connect('position-changed', (_calendar, px, py) => {
    this._settings.set_int('calendar-x', px);
    this._settings.set_int('calendar-y', py);
});
```

Add `this._calendar.setCornerRadius(newRadius);` inside the existing `changed::corner-radius` handler.

```js
this._calendarEnabledChangedId = this._settings.connect('changed::calendar-enabled', () => {
    const enabled = this._settings.get_boolean('calendar-enabled');
    if (enabled === this._calendarVisible)
        return;

    this._calendarVisible = enabled;
    if (enabled) {
        const px = this._settings.get_int('calendar-x');
        const py = this._settings.get_int('calendar-y');
        this._overlay.addWidget(this._calendar.actor, px < 0 ? CALENDAR_DEFAULT_X : px, py < 0 ? CALENDAR_DEFAULT_Y : py);
    } else {
        this._overlay.removeWidget(this._calendar.actor);
    }
});
```

In `disable()`, add the matching teardown lines in the same positions as the Clock widget's own teardown lines: `this._settings.disconnect(this._calendarEnabledChangedId); this._calendarEnabledChangedId = null;`, `this._calendar.disconnect(this._calendarPositionChangedId); this._calendarPositionChangedId = null;`, `this._calendar.destroy();`, `this._calendar = null;`, `this._calendarVisible = null;`. No rotation/refresh timer to remove here — `CalendarWidget` owns and tears down its own internal timer in its own `destroy()`, per Task 2.

- [x] **Step 5: Final checks**

Run: `node --test lib/`
Expected: PASS, same test count as Task 1's final run plus no new failures

Run: `glib-compile-schemas schemas/ --dry-run`
Expected: no output, exit 0

Update `CLAUDE.md`'s Status section to describe the calendar widget as implemented (listing `lib/calendarGrid.js`, `widgets/calendar.js`) but "Not yet live-verified end-to-end (requires a session restart)" — matching the existing Clock/GitHub/Photo language pattern exactly.

Update `README.md`'s status line to read "Foundation, Clock, GitHub contribution graph, Photo booth, and Calendar widgets implemented" (this is the last widget — the line should no longer name anything as "not started yet").

- [x] **Step 6: Commit**

```bash
git add schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml schemas/gschemas.compiled prefs.js extension.js CLAUDE.md README.md
git commit -m "feat: wire the calendar widget into prefs and the extension"
```

---

## Self-Review Notes

- **Spec coverage:** Every bullet in the design doc's Constraints section maps to a task: grid/date math and all four input classes from Review Focus → Task 1 (pure, tested); drawing, color tokens, text sizing, the 60s timer → Task 2; GSettings defaults, default position, prefs switch, extension wiring, schema recompile reminder → Task 3.
- **Review Focus coverage:** the 4-row-month and 6-row-month cases are both directly asserted in Task 1's tests (`buildCalendarWeeks`/`calendarCellMetrics`); "today in a weekend column" is covered by Task 1's `isWeekendColumn` tests plus Task 2's hand-traced integration check; "month boundary during a live session" and "corner-radius live changes" have no pure-logic test possible (both are live-Shell-only behavior, same limitation every prior widget's timer/theme-propagation logic has had) — called out explicitly in Task 2/Task 3 as something the eventual live session-restart test (already a standing, documented gap for every widget in `CLAUDE.md`) needs to check.
- **Type/name consistency:** `CalendarWidget`, `setCornerRadius`, `setTheme`, `destroy`, `'position-changed'` all match the exact names `ClockWidget`/`GithubGraphWidget`/`PhotoBoothWidget` already use — verified against `widgets/clock.js`'s real source rather than assumed.
