# Screen Time Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 168x168 widget showing this week's average daily screen time and a bar per day, read from GNOME's own record.

**Architecture:** Pure maths in `lib/screenTime.js`, the file read in `ui/screenTimeHistory.js`, drawing in `widgets/screenTime.js`. `extension.js` refreshes once a minute and passes the widget an array of hours, Sunday to today. The widget knows nothing about the file.

**Tech Stack:** GJS, St/Clutter, Cairo/Pango, GSettings, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-screentime-widget-design.md`, with the look in `docs/design/screentime/SCREENTIME_DESIGN.md`

## Global Constraints

- GNOME Shell 51, Wayland. No npm dependencies. Work on `main` (project convention).
- Never write to GNOME's history file.
- Card 168x168, padding 16, content width 136, 7 equal columns.
- Colours only from `docs/design/screentime/references/tokens.css`; the card background stays the shared `.gw-card`.
- Never show an error on the widget.
- Commit messages follow `CLAUDE.md`.

## Review Focus

1. Two active entries in a row: one unbroken period (Task 1 test). The plan first treated these as crashes; the final review showed that was wrong.
2. A period across midnight, or one that began last week: split by day, last week's part dropped (Task 1 test).
3. A day whose clock changes: 23 or 25 hours, no drift (Task 1 test).
4. Malformed or half-written file: the last values stay (Task 1 parse test, Task 3 wiring).
5. Extension turned off during a file read: no error from the late result (Task 3).

---

### Task 1: Screen time maths

**Files:**
- Create: `lib/screenTime.js`
- Test: `lib/screenTime.test.js`

**Interfaces:**
- Produces:
  - `parseTransitions(text: string) -> Array<{newState: number, wallTimeSecs: number}>`, throws on invalid JSON, a non-array, or an entry without numeric fields
  - `weekHours(transitions, now: Date) -> number[]`, Sunday to today, length `now.getDay() + 1`
  - `averageParts(hours: number[]) -> {h: number, m: number}`
  - `averageHours(hours: number[]) -> number`
  - `chartScale(hours: number[]) -> number`
  - `barHeight(hours: number, scale: number) -> number`

- [x] **Step 1: Write the failing tests**

```js
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime() / 1000; // 20 Dec 2026 is a Sunday
const on = t => ({ oldState: 0, newState: 1, wallTimeSecs: t });
const off = t => ({ oldState: 1, newState: 0, wallTimeSecs: t });
const wed = h => new Date(2026, 11, 23, h);

// weekHours
assert.deepEqual(weekHours([], wed(12)), [0, 0, 0, 0]);
assert.deepEqual(weekHours([on(at(21, 9)), off(at(21, 11))], wed(12)), [0, 2, 0, 0]);
assert.deepEqual(weekHours([on(at(21, 22)), off(at(22, 3))], wed(12)), [0, 2, 3, 0]);   // across midnight
assert.deepEqual(weekHours([on(at(19, 20)), off(at(20, 1))], wed(12)), [1, 0, 0, 0]);   // began last week
assert.deepEqual(weekHours([on(at(23, 10))], wed(12)), [0, 0, 0, 2]);                    // still active
assert.deepEqual(weekHours([on(at(21, 9)), on(at(21, 13)), off(at(21, 14))], wed(12)), [0, 5, 0, 0]); // repeated active entry
assert.deepEqual(weekHours([on(at(21, 9)), off(at(21, 10)), off(at(21, 12))], wed(12)), [0, 1, 0, 0]);
assert.deepEqual(weekHours([on(at(23, 11)), off(at(23, 18))], wed(12)), [0, 0, 0, 1]);   // future entry ignored
assert.deepEqual(weekHours([on(at(20, 1)), off(at(20, 2))], new Date(2026, 11, 20, 12)), [1]); // Sunday
// clock-change day: Sunday 1 Nov 2026 in New York is 25 hours
const sun = new Date(2026, 10, 1), mon = new Date(2026, 10, 2);
assert.equal(weekHours([on(sun / 1000 - 3600), off(mon / 1000 + 3600)], new Date(2026, 10, 2, 12))[0], (mon - sun) / 3.6e6);

// average (the visual spec's own example)
assert.deepEqual(averageParts([3.5, 5, 4.5, 3.8]), { h: 4, m: 12 });
assert.deepEqual(averageParts([0.8]), { h: 0, m: 48 });
assert.deepEqual(averageParts([0.9999]), { h: 1, m: 0 });   // never "0h 60m"

// chart
assert.equal(chartScale([3.5, 5, 4.5, 3.8]), 5);         // the longest day
assert.equal(chartScale([18.7, 12.4, 20.9, 5]), 20.9);
assert.equal(barHeight(5, 5), 60);
assert.equal(barHeight(3.5, 6), 35);
assert.equal(barHeight(3.8, 6), 38);
assert.equal(barHeight(0.01, 6), 3);
assert.equal(barHeight(0, 6), 0);

// parseTransitions
assert.throws(() => parseTransitions('[{"newState":1'));
assert.throws(() => parseTransitions('{}'));
assert.throws(() => parseTransitions('[{"newState":1}]'));
assert.deepEqual(parseTransitions('[]'), []);
```

Group these into named `test(...)` blocks as in `lib/calendarGrid.test.js`.

- [x] **Step 2: Run them and see them fail**

Run: `node --test lib/screenTime.test.js`
Expected: FAIL, module not found

- [x] **Step 3: Implement the six functions**

Day boundaries come from `new Date(year, month, date + n)`, never from adding 86400 seconds. `barHeight` rounds to 0.1 with a 3px minimum above zero.

- [x] **Step 4: Run them in three time zones, then the full suite**

Run: `for z in Asia/Kolkata America/New_York UTC; do TZ=$z node --test lib/screenTime.test.js; done; node --test lib/`
Expected: PASS every time, and the 69 existing tests still pass

- [x] **Step 5: Commit** as `add: screen time calculations`

---

### Task 2: The widget

**Files:**
- Create: `widgets/screenTime.js`

**Interfaces:**
- Consumes: Task 1's `averageParts`, `averageHours`, `chartScale`, `barHeight`; `isWeekendColumn` from `lib/calendarGrid.js`
- Produces: `ScreenTimeWidget(cornerRadius, theme)` with `actor`, `setHours(hours: number[])`, `setCornerRadius(px)`, `setTheme(theme)`, `destroy()`, and the `position-changed` signal

- [x] **Step 1: Build the widget from the `widgets/calendar.js` pattern**

Same card, drawing area, drag and collision code. No timer of its own. Starts with zeros for Sunday to today. Today's column is `hours.length - 1`.

- [x] **Step 2: Draw it** (y measured from the card top)

| Element | Values |
|---|---|
| Label `DAILY AVERAGE` | y 16-30, 10px, letter spacing 0.8px, `--ink-2` |
| Value | y 32-66, digits 30px `--ink`, `h`/`m` 16px `--ink-2` on the same baseline, 5px after each unit |
| Chart | y 74-134 (as in the renders), bars 12px wide, radius 4 (no more than half the bar height), past `--bar-past`, today `--blue` |
| Stub | 12x4, radius 2, `--g0`, on the baseline, for future days and days with no use |
| Average line | 1px dashed, full 136px, `--ink-2` at 75%, over the bars; not drawn when the average is 0 |
| Weekdays | y 136-152 (as in the renders), 10px, weekend `--ink-2`, others `--ink`; today in a 16px `--blue` circle with `--on-blue` text |

All text is `Inter 18pt` Bold, forced in code, with equal-width digits through the Pango attribute `font-features "tnum=1"` (tested here: `11` and `00` both measure 38px at 30px size).

- [x] **Step 3: Compare with the reference renders**

Render the real `_repaint` offscreen with GJS at 2x, as was done for the calendar, for `[3.5, 5, 4.5, 3.8]` in both themes, and compare with `screentime-light.png` and `screentime-dark.png`. Also render `[0, 0, 0, 0]`, `[18.7, 12.4, 20.9, 5]`, and a full Saturday week.
Expected: positions match within 1px except bar and average line heights (the renders use the old 6-hour scale), `4h 12m`, nothing clipped or overlapping

- [x] **Step 4: Run** `node --check widgets/screenTime.js` and `node --test lib/`, expect both clean

- [x] **Step 5: Commit** as `feat: add screen time widget rendering`

---

### Task 3: Connect it

**Files:**
- Create: `ui/screenTimeHistory.js`
- Modify: `extension.js`, `prefs.js`, `schemas/org.gnome.shell.extensions.gnome-widgets.gschema.xml`, `README.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: Tasks 1 and 2
- Produces: `async readHistory(cancellable) -> string`, which returns `'[]'` when the file does not exist and throws on any other failure

- [x] **Step 1: Add the settings and the switch**

Keys `screentime-enabled` (`b`, false), `screentime-x` and `screentime-y` (`i`, -1); a `Screen time` `Adw.SwitchRow` after Calendar.

Run: `glib-compile-schemas --strict --dry-run schemas/ && glib-compile-schemas schemas/`
Expected: no output

- [x] **Step 2: Write `readHistory`** using `load_contents_async`, so it never blocks the desktop

- [x] **Step 3: Wire `extension.js`** the same way as the calendar (construct, theme, radius, position, visibility, teardown), default position `(224, 412)`, plus:

- `async _refreshScreenTime()`: return if hidden; cancel any read in progress; read, parse, `setHours(weekHours(transitions, new Date()))`. On failure, log and keep the current values; ignore cancellation. Check the widget still exists after the read.
- Call it on enable, when the widget is switched on, and every 60 seconds.
- `disable()` removes the timer and cancels the read.

- [x] **Step 4: Check against the real data**

Run `readHistory`, `parseTransitions` and `weekHours` together in a GJS script on the user's real file.
Expected: Sunday 18.7, Monday 12.4, Tuesday 20.9 for the week of 20 December 2026, matching the separate Python calculation

- [x] **Step 5: Update the docs**

README: move Screen time from planned to built; add setup notes (Settings > Wellbeing > Screen Time must be on; Caffeine raises the numbers). CLAUDE.md: status and widget list.

- [x] **Step 6: Run** `node --check` on every changed JS file and `node --test lib/`, expect clean

- [x] **Step 7: Commit** as `feat: add screen time widget`

---

## Final checks

- [x] Tick every completed step in this plan.
- [x] One fresh whole-branch review; fix Critical and Important findings.
- [ ] By the user, after logging out and back in: turn on Screen time; check the numbers, dragging, corner radius, and light and dark themes.
