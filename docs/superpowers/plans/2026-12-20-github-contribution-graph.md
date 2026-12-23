# GitHub Contribution Graph Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the second v1 widget: a 352x168 desktop card rendering the given GitHub user's contribution graph, sourced from GitHub's public (no-auth) contributions page, with the username entered and persisted live in the extension's preferences GUI.

**Architecture:** A pure data pipeline in `lib/githubContributions.js` (HTML parsing -> 16-week windowing -> quartile leveling -> grid layout), a thin I/O layer in `ui/githubFetch.js` (Soup3 fetch + disk cache, unexercised by automated tests like the existing `ui/ding.js`), a rendering widget `widgets/githubGraph.js` mirroring `widgets/clock.js`'s existing St.Widget/St.DrawingArea/drag/collision shape, new GSettings keys and a prefs.js group, and orchestration wiring added to `extension.js` alongside the existing clock wiring.

**Tech Stack:** GJS, GObject, St/Clutter/Cairo, Soup3 (libsoup3 GI binding), GLib/Gio, no npm dependencies. Node's built-in test runner (`node --test lib/`) for all pure `lib/` logic.

**Spec:** `docs/superpowers/specs/2026-12-20-github-contribution-graph-design.md`

## Global Constraints

- GNOME Shell 51.2, Wayland, single monitor, no npm dependencies (project-wide).
- No GitHub token or OAuth anywhere — the public `github.com/users/<username>/contributions` endpoint only.
- Card size 352x168, content box 320x136, grid 16 week-columns x 7 day-rows, Sunday on row 0, filled column by column, 4px gap, radius 4 per cell (`docs/design/github/GITHUB_DESIGN.md` section 1).
- Level colors are the exact tokens from `docs/design/github/references/tokens.css`: light `--g0: rgba(23,24,26,0.08)`, `--g1: #b4efbf`, `--g2: #62d57d`, `--g3: #2da44e`, `--g4: #14773a`; dark `--g0: rgba(255,255,255,0.10)`, `--g1: #1e5e34`, `--g2: #2b8a46`, `--g3: #43b862`, `--g4: #7be495`.
- Levels computed via quartiles of the window's own non-zero daily counts, never fixed thresholds, never GitHub's own `data-level`.
- Future days (after today, in the current/last week-column) render with no fill at all, not level 0.
- Empty/error state (no username, or a failed fetch with nothing cached) is just the same grid pipeline run on an all-zero-count window — no special asset or error text.
- `github-enabled` GSettings key defaults to `false` (unlike `clock-enabled`'s `true`), since the card shows nothing useful until a username is set.
- The username-changed handler in `extension.js` must debounce (~800ms, reset on every keystroke) before firing a real fetch, since `settings.bind()` on the prefs `Adw.EntryRow` commits on every keystroke.
- "Today" is the local system date (`GLib.DateTime.new_now_local()`), not UTC, matching the clock widget's existing local-time convention.
- Default fallback spawn position (used when `github-x`/`github-y` are `-1`, unset) is `(40, 228)` — below the clock's `(40, 40)` default, so enabling both widgets for the first time doesn't stack them.
- Commit convention and TDD discipline (`node --test lib/`) per `CLAUDE.md` apply to every task.

## Review Focus

- A username with zero contributions in the whole 16-week window must render as all level-0 (no divide-by-zero or crash when there are no non-zero counts to quartile) — covered in Task 2.
- A username that doesn't exist, or an HTML response with no day cells at all, must parse to an empty array rather than throwing — covered in Task 1.
- Extreme activity skew (mostly low counts, a few very high ones) must still spread across levels 1-4 without crashing or collapsing everything into one level — covered in Task 2.
- A fetch that fails while a cached result already exists must leave the widget showing the cached grid, not clear it — covered in Task 6's extension.js wiring (manual verification, see that task's notes).
- An extension disable/enable cycle (or a GNOME Shell restart) while a fetch or debounce timer is in flight must not leave a dangling callback or double-fire a timer after `disable()` — covered in Task 6 via an explicit `Gio.Cancellable` and timer teardown.

---

### Task 1: Parse the contributions HTML

**Files:**
- Create: `lib/githubContributions.js`
- Create: `lib/fixtures/contributions-sample.html`
- Test: `lib/githubContributions.test.js`

**Interfaces:**
- Produces: `parseContributionsHtml(html: string) -> Array<{date: string, count: number}>`, ascending by date.

- [x] **Step 1: Create the test fixture**

Save a trimmed but real excerpt of GitHub's actual markup to
`lib/fixtures/contributions-sample.html` (this is real markup fetched
live this session from `github.com/users/torvalds/contributions`, not
invented). It must preserve the real structure: each day is a `<td
data-date="YYYY-MM-DD" id="contribution-day-component-X-Y" ...></td>`
with an empty body, and the count lives in a **separate**
`<tool-tip for="contribution-day-component-X-Y" ...>N contributions on
<Month> <Day>.</tool-tip>` element elsewhere in the document (joined by
`id`/`for`, not nested) — a day with no activity reads `No contributions
on <Month> <Day>.` with no leading number. Include at least 6 day/tooltip
pairs covering: a double-digit count (`26 contributions on January
18th.`), a single-digit count, and one zero-count day (`No contributions
on March 9th.`, `data-date="2026-03-09"`).

- [x] **Step 2: Write the failing tests**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseContributionsHtml } from './githubContributions.js';

const fixture = readFileSync(
    fileURLToPath(new URL('./fixtures/contributions-sample.html', import.meta.url)),
    'utf8',
);

test('parses a real day cell into its date and count', () => {
    const days = parseContributionsHtml(fixture);
    const day = days.find(d => d.date === '2025-12-21');
    assert.deepEqual(day, { date: '2025-12-21', count: 7 });
});

test('parses a zero-contribution day as count 0', () => {
    const days = parseContributionsHtml(fixture);
    const day = days.find(d => d.date === '2026-03-09');
    assert.deepEqual(day, { date: '2026-03-09', count: 0 });
});

test('returns days sorted ascending by date', () => {
    const days = parseContributionsHtml(fixture);
    const dates = days.map(d => d.date);
    assert.deepEqual(dates, [...dates].sort());
});

test('returns an empty array for HTML with no day cells', () => {
    assert.deepEqual(parseContributionsHtml('<html><body>not found</body></html>'), []);
});
```

- [x] **Step 3: Run tests to verify they fail**

Run: `node --test lib/githubContributions.test.js`
Expected: FAIL with "parseContributionsHtml is not a function" (or similar — the module doesn't exist yet).

- [x] **Step 4: Implement `parseContributionsHtml(html)` in `lib/githubContributions.js`**

Two-pass regex extraction, since the date and the count live in
different elements joined only by id: first collect every
`id="(contribution-day-component-\S+)"` `data-date="([\d-]+)"` pair from
the `<td ...>` tags (order of attributes in the real markup is
`data-date` before `id`), then collect every `for="(contribution-day-component-\S+)"`
tooltip's inner text, parsing the leading integer (strip commas) or `0`
when the text starts with "No contributions". Join the two passes by
that id, and sort the result ascending by `date` (plain string sort is
correct for `YYYY-MM-DD`).

- [x] **Step 5: Run tests to verify they pass**

Run: `node --test lib/githubContributions.test.js`
Expected: PASS, 4/4.

- [x] **Step 6: Commit**

```bash
git add lib/githubContributions.js lib/githubContributions.test.js lib/fixtures/contributions-sample.html
git commit -m "add: parse GitHub's public contributions page into day/count pairs"
```

---

### Task 2: Window, level, and lay out the grid

**Files:**
- Modify: `lib/githubContributions.js`
- Modify: `lib/githubContributions.test.js`

**Interfaces:**
- Consumes: the `{date, count}` shape produced by Task 1's `parseContributionsHtml`.
- Produces:
  - `selectWindow(days: Array<{date, count}>, todayIso: string, weeks = 16) -> Array<{date, count}>` — exactly `weeks * 7` entries, chronological ascending, starting on the Sunday that begins the week `weeks - 1` weeks before the week containing `todayIso` (i.e. ending on the Saturday of the week containing `todayIso`). Any date not present in `days` gets `count: 0`.
  - `computeLevels(windowDays: Array<{date, count}>) -> Array<{date, count, level}>` — same length and order as input.
  - `layoutGrid(leveledWindow: Array<{date, count, level}>, todayIso: string) -> Array<Array<{date, count, level} | null>>` — shape `[16][7]`, column `c` holds `leveledWindow[c*7 .. c*7+7)`, row `r` within a column is day-of-week `r` (0 = Sunday). Any entry whose `date` is lexicographically greater than `todayIso` becomes `null`.

- [x] **Step 1: Write the failing tests for `selectWindow`**

```js
test('selectWindow returns exactly 112 entries for 16 weeks', () => {
    const window = selectWindow([], '2026-12-20');
    assert.equal(window.length, 112);
});

test('selectWindow starts on a Sunday and ends on the Saturday of today\'s week', () => {
    // 2026-12-20 is a Sunday.
    const window = selectWindow([], '2026-12-20');
    assert.equal(window[0].date, '2026-09-27');
    assert.equal(window[111].date, '2026-12-26');
});

test('selectWindow fills in count 0 for dates missing from the input', () => {
    const window = selectWindow([{ date: '2026-12-20', count: 5 }], '2026-12-20');
    assert.equal(window.find(d => d.date === '2026-12-20').count, 5);
    assert.equal(window.find(d => d.date === '2026-12-19').count, 0);
});
```

- [x] **Step 2: Run to verify failure, then implement `selectWindow`**

Run: `node --test lib/githubContributions.test.js` — expect FAIL (not
defined). Implement using date math on `new Date(todayIso + 'T00:00:00Z')`
and `.getUTCDay()` (UTC-anchored so the runtime's local timezone can't
shift which calendar day `todayIso` lands on): find that week's Sunday,
step back `(weeks - 1) * 7` days for the window start, then build 112
consecutive UTC dates forward, formatting each back to `YYYY-MM-DD` and
looking it up in a `Map` built from `days`.
Run again: expect PASS.

- [x] **Step 3: Write the failing tests for `computeLevels`**

```js
test('a day with count 0 is always level 0', () => {
    const [day] = computeLevels([{ date: '2026-01-01', count: 0 }]);
    assert.equal(day.level, 0);
});

test('an all-zero window has no crash and every level is 0', () => {
    const days = Array.from({ length: 112 }, (_, i) => ({ date: `d${i}`, count: 0 }));
    const levels = computeLevels(days);
    assert.ok(levels.every(d => d.level === 0));
});

test('non-zero counts spread across levels 1-4 by quartile', () => {
    const days = [1, 2, 3, 4, 5, 6, 7, 8].map((count, i) => ({ date: `d${i}`, count }));
    const levels = computeLevels(days).map(d => d.level);
    assert.deepEqual(levels, [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('extreme skew still spans multiple levels', () => {
    const days = [1, 1, 1, 1, 1, 1, 1, 100].map((count, i) => ({ date: `d${i}`, count }));
    const levels = computeLevels(days).map(d => d.level);
    assert.equal(levels[7], 4);
    assert.ok(new Set(levels).size > 1);
});
```

- [x] **Step 4: Run to verify failure, then implement `computeLevels`**

Run: expect FAIL. Implement: collect `nonZero = windowDays.map(d =>
d.count).filter(c => c > 0).sort((a, b) => a - b)`. If `nonZero.length
=== 0`, every `level` is `0`. Otherwise, for each day with `count ===
0`, `level = 0`; for `count > 0`, `rank = nonZero.filter(c => c <=
count).length`, `level = Math.ceil((rank / nonZero.length) * 4)`.
Run again: expect PASS.

- [x] **Step 5: Write the failing tests for `layoutGrid`**

```js
test('layoutGrid produces a 16x7 grid', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    assert.equal(grid.length, 16);
    assert.equal(grid[0].length, 7);
});

test('a date after today is blanked to null', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    // 2026-12-26 (window[111], last column last row) is after today.
    assert.equal(grid[15][6], null);
});

test('today itself is not blanked', () => {
    const window = computeLevels(selectWindow([], '2026-12-20'));
    const grid = layoutGrid(window, '2026-12-20');
    assert.notEqual(grid[15][0], null); // 2026-12-20, Sunday, row 0 of the last column
});
```

- [x] **Step 6: Run to verify failure, then implement `layoutGrid`**

Run: expect FAIL. Implement: `col = Math.floor(i / 7)`, `row = i % 7`
over `leveledWindow`'s existing order (already chronological from
`selectWindow`, so no re-sorting or date math needed here beyond the
blank comparison); blank when `entry.date > todayIso` (plain string
comparison, safe for zero-padded `YYYY-MM-DD`).
Run again: expect PASS.

- [x] **Step 7: Run the whole lib suite**

Run: `node --test lib/`
Expected: PASS, all tests (prior suites plus this task's).

- [x] **Step 8: Commit**

```bash
git add lib/githubContributions.js lib/githubContributions.test.js
git commit -m "add: 16-week windowing, quartile leveling, and grid layout for the contribution graph"
```

---

### Task 3: Disk cache and live fetch

**Files:**
- Create: `lib/githubCache.js`
- Create: `lib/githubCache.test.js`
- Create: `ui/githubFetch.js`

**Interfaces:**
- Consumes: nothing from earlier tasks directly (Task 6 wires this together with Task 1/2's functions).
- Produces:
  - `cacheFileName(username: string) -> string` (pure).
  - `fetchContributionsHtml(username: string, cancellable: Gio.Cancellable) -> Promise<string>` — GETs `https://github.com/users/<username>/contributions`, rejects on a non-200 status or network error.
  - `loadCache(username: string) -> {fetchedAt: number, days: Array<{date, count}>} | null` — `null` if no cache file exists or it fails to parse.
  - `saveCache(username: string, days: Array<{date, count}>) -> void`.

- [x] **Step 1: Write the failing test for `cacheFileName`**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheFileName } from './githubCache.js';

test('builds a plain filename from a normal username', () => {
    assert.equal(cacheFileName('torvalds'), 'github-torvalds.json');
});

test('strips characters that are not safe in a filename', () => {
    assert.equal(cacheFileName('../../etc/passwd'), 'github-________etc_passwd.json');
});
```

- [x] **Step 2: Run to verify failure, then implement `cacheFileName`**

Run: `node --test lib/githubCache.test.js` — expect FAIL. Implement:
``` `github-${username.replace(/[^a-zA-Z0-9-]/g, '_')}.json` ```.
Run again: expect PASS.

- [x] **Step 3: Commit the pure helper**

```bash
git add lib/githubCache.js lib/githubCache.test.js
git commit -m "add: pure cache-filename helper for the GitHub widget"
```

- [x] **Step 4: Implement `ui/githubFetch.js`**

Not unit-testable under `node --test` (depends on `Soup`/`Gio`, same as
the existing untested `ui/ding.js`) — implement directly, verify
manually in Step 5.

- `fetchContributionsHtml(username, cancellable)`: a `Soup.Session` GET
  to `https://github.com/users/${encodeURIComponent(username)}/contributions`,
  using `session.send_and_read_async` (or the project's existing async
  GI call-pattern if `Soup` is already used elsewhere — otherwise plain
  promisified `send_and_read_async`), passing `cancellable` through so
  Task 6 can cancel an in-flight request on `disable()`. Set a
  browser-like `User-Agent` header (e.g. `Mozilla/5.0`) on the request —
  the live test this session used one (`curl -A "Mozilla/5.0"`) and it
  worked; omitting it was never tried, so don't treat it as optional.
  Reject the promise on a non-2xx status, decoding the body as UTF-8
  text on success.
- `loadCache(username)` / `saveCache(username, days)`: read/write a JSON
  file at `GLib.build_filenamev([GLib.get_user_cache_dir(), 'gnome-widgets', cacheFileName(username)])`
  via `Gio.File`, creating the `gnome-widgets` cache directory
  (`make_directory_with_parents`) if missing. `loadCache` catches any
  read/parse error and returns `null` rather than throwing. `saveCache`
  writes `{ fetchedAt: Date.now(), days }`.

- [x] **Step 5: Manually verify**

Run a short standalone `gjs` snippet (or verify once live in Task 6)
confirming `fetchContributionsHtml('torvalds', null)` resolves with HTML
containing `data-date`, and that `saveCache`/`loadCache` round-trip the
same data. Note the result in the task's completion, since this step
has no automated pass/fail.

- [x] **Step 6: Commit**

```bash
git add ui/githubFetch.js
git commit -m "add: GitHub contributions fetch and disk cache"
```

---

### Task 4: The graph widget

**Files:**
- Create: `widgets/githubGraph.js`
- Modify: `stylesheet.css` (if any graph-specific class is needed beyond the shared `.gw-card`)

**Interfaces:**
- Consumes: the `[16][7]` grid shape produced by Task 2's `layoutGrid` (cells are `{date, count, level} | null`).
- Produces: `GithubGraphWidget`, a `GObject.registerClass`-based class mirroring `widgets/clock.js`'s `ClockWidget` shape:
  - `new GithubGraphWidget(cornerRadius, theme)`
  - `.actor` (352x168 `St.Widget`)
  - `.setGrid(grid)` — stores the grid and repaints.
  - `.setCornerRadius(px)`, `.setTheme(theme)`, `.destroy()` — same contracts as `ClockWidget`'s.
  - `'position-changed'` signal, `(x: int, y: int)` — same contract as `ClockWidget`'s.

- [x] **Step 1: Implement `widgets/githubGraph.js`**

No automated test for this file (GObject/Clutter widget code, same as
`widgets/clock.js` itself — only its pure `lib/` dependencies are unit
tested). Copy `widgets/clock.js`'s actor setup, drag/motion/release
handlers (`exceedsDragThreshold`, `rectsOverlap`, `getOccupiedRects`),
`setCornerRadius`/`setTheme`/`destroy` shape verbatim, adjusting
`CARD_WIDTH = 352` / `CARD_HEIGHT = 168` in place of the clock's single
168 constant. Add `setGrid(grid)` storing `this._grid = grid` and
calling `this._face.queue_repaint()`; default `this._grid` to a 16x7
array of `{date: '', count: 0, level: 0}` (not `null`) so the card
renders as an all-level-0 grid before the first `setGrid` call lands —
the same "empty state" the design calls for, with no separate code path.

In `_repaint`, draw the grid within a content box computed from the
card size the same way the design derives it (320x136 inside 352x168,
i.e. 16px margin on every side): `cellW = (320 - 15 * 4) / 16`, `cellH
= (136 - 6 * 4) / 7` (evaluates to 16.25 and 16 respectively — not
hardcoded, so the grid always exactly fills the content box even if
these constants are revisited later). For each `[col][row]` cell: skip
drawing entirely when the cell is `null` (future day — no fill at all);
otherwise fill a `cellW x cellH` rounded rect (radius 4) at
`16 + col * (cellW + 4), 16 + row * (cellH + 4)` using the level color
from a `GRAPH_LEVEL_COLOR` table (exact tokens from `docs/design/github/references/tokens.css`,
listed in Global Constraints above), keyed by `this._theme` the same way
`widgets/clock.js`'s `TICK_COLOR` is.

- [x] **Step 2: Verify the lib suite is still green**

Run: `node --test lib/`
Expected: PASS (this task adds no `lib/` code, so this should be
unaffected — run it anyway as a regression check before committing GI
code that can't itself be tested this way).

- [x] **Step 3: Commit**

```bash
git add widgets/githubGraph.js
git commit -m "add: GitHub contribution graph widget rendering"
```

---

### Task 5: GSettings schema and preferences UI

**Files:**
- Modify: the `.gschema.xml` schema file (same one `clock-enabled` etc. live in)
- Modify: `prefs.js`

**Interfaces:**
- Produces: GSettings keys `github-enabled` (bool, default `false`), `github-x` / `github-y` (int, default `-1`), `github-username` (string, default `""`), `github-refresh-nonce` (int, default `0`) — names Task 6 depends on exactly.

- [x] **Step 1: Add the schema keys**

Add to the schema, following the existing `clock-*` keys' style:

```xml
<key name="github-enabled" type="b">
  <default>false</default>
  <summary>Whether the GitHub contribution graph widget is shown</summary>
</key>
<key name="github-x" type="i">
  <default>-1</default>
  <summary>GitHub graph widget x position (-1 = unset, use default spawn position)</summary>
</key>
<key name="github-y" type="i">
  <default>-1</default>
  <summary>GitHub graph widget y position (-1 = unset, use default spawn position)</summary>
</key>
<key name="github-username" type="s">
  <default>''</default>
  <summary>GitHub username whose public contribution graph is shown</summary>
</key>
<key name="github-refresh-nonce" type="i">
  <default>0</default>
  <summary>Bumped by the prefs "Refresh now" button to request an immediate re-fetch</summary>
</key>
```

- [x] **Step 2: Verify the schema still compiles**

Run: `glib-compile-schemas --dry-run schemas/` (or the schema directory's actual path)
Expected: exit 0, no errors.

- [x] **Step 3: Add the "GitHub" preferences group to `prefs.js`**

After the existing "Widgets" group's clock row, add a `github`
`SwitchRow` the same way (`settings.bind('github-enabled', ...)`). Add a
new `Adw.PreferencesGroup` titled "GitHub" containing:
- An `Adw.EntryRow` titled "Username", bound via
  `settings.bind('github-username', entryRow, 'text', Gio.SettingsBindFlags.DEFAULT)`
  — this is what persists the username as the user types, satisfying the
  "save it live" requirement with no extra code.
- A plain `Gtk.Button` labeled "Refresh now" whose `clicked` handler sets
  `settings.set_int('github-refresh-nonce', settings.get_int('github-refresh-nonce') + 1)`.

- [x] **Step 4: Manually verify**

Open the extension's preferences (`gnome-extensions prefs
gnome-widgets@abhishekraj.xyz`), type a username, close and reopen
prefs, and confirm the field still shows it; confirm `dconf read
/org/gnome/shell/extensions/gnome-widgets/github-username` reflects it
without clicking anything else.

- [x] **Step 5: Commit**

```bash
git add schemas/*.gschema.xml prefs.js
git commit -m "add: GitHub username field and widget toggle to preferences"
```

---

### Task 6: Wire it into the running extension

**Files:**
- Modify: `extension.js`

**Interfaces:**
- Consumes: `GithubGraphWidget` (Task 4), `fetchContributionsHtml`/`loadCache`/`saveCache` (Task 3), `selectWindow`/`computeLevels`/`layoutGrid` (Task 2), the GSettings keys from Task 5.

- [x] **Step 1: Load cache and render on enable**

In `enable()`, alongside the existing clock setup: construct
`this._github = new GithubGraphWidget(radius, theme)`; if
`loadCache(username)` returns a result (and `username` is non-empty),
run it through `selectWindow`/`computeLevels`/`layoutGrid` with today's
local date and call `this._github.setGrid(grid)`. Add/remove the
widget's actor to `this._overlay` based on `github-enabled`, using the
`(40, 228)` fallback position when `github-x`/`github-y` are `-1` —
mirroring the clock's existing enabled/visibility/position-changed
wiring block with `clock` -> `github` (per the design doc's explicit
choice to duplicate rather than factor a shared helper at two widgets).

- [x] **Step 2: Debounced fetch on username change**

`settings.connect('changed::github-username', () => { ... })`: on every
fire, remove any previous pending `GLib.timeout_add` source for this
purpose and schedule a new one at ~800ms; when it actually elapses,
re-run the fetch pipeline (Step 3's helper) for the current
`github-username` value. This is what prevents a scrape request per
keystroke.

- [x] **Step 3: The fetch-and-render helper**

A method (e.g. `_refreshGithub()`) that: skips entirely if
`github-username` is empty; otherwise calls
`fetchContributionsHtml(username, this._githubCancellable)`, and on
success runs `parseContributionsHtml` -> `saveCache` -> the
window/level/layout pipeline -> `this._github.setGrid(grid)`; on
failure (rejected promise, including a cancellation), does nothing to
the widget or the cache — it keeps showing whatever was already
rendered. Keep `this._githubCancellable` as a `Gio.Cancellable` field
created fresh per request.

- [x] **Step 4: Auto-refresh timer and manual refresh**

`GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30 * 60, () => { this._refreshGithub(); return GLib.SOURCE_CONTINUE; })`
started in `enable()`. `settings.connect('changed::github-refresh-nonce', () => this._refreshGithub())`
for the manual button.

- [x] **Step 5: Corner-radius and theme propagation**

Extend the existing `corner-radius`-changed and theme-watcher callbacks
to also call `this._github.setCornerRadius(...)` / `this._github.setTheme(...)`,
alongside the existing clock calls.

- [x] **Step 6: Clean teardown in `disable()`**

Cancel `this._githubCancellable` (if set), `GLib.source_remove` the
debounce timer source (if pending) and the 30-minute refresh timer,
disconnect the `changed::github-username` / `changed::github-refresh-nonce`
/ `position-changed` signal handlers, and `destroy()` the widget —
mirroring the existing clock teardown exactly, so an enable/disable
cycle (or a GNOME Shell restart) never leaves a dangling timer or an
in-flight fetch that fires after the widget is gone.

- [x] **Step 7: Manually verify end-to-end**

Log out and back in (per this project's established need for a full
session restart to pick up extension code changes). Confirm: (a) with
no username set, the card is absent (since `github-enabled` defaults to
`false`) or shows an all-level-0 grid if manually enabled; (b) typing a
real GitHub username in prefs renders the real graph after the debounce
elapses, without one fetch per keystroke (check `journalctl --user` for
request timing); (c) disabling network (or using a nonexistent
username) with a prior successful fetch still shows the last cached
graph; (d) the "Refresh now" button triggers an immediate re-fetch.

- [x] **Step 8: Commit**

```bash
git add extension.js
git commit -m "feat: wire the GitHub contribution graph widget into the running extension"
```

---

## Final checks (after all tasks)

- [x] Run `node --test lib/` once more — full suite green, including everything from the clock widget's earlier work.
- [x] Update `CLAUDE.md`'s Status section to mention the GitHub graph widget is implemented.
- [x] Update `README.md`'s "not started yet" line for the GitHub graph.
