# GitHub Contribution Graph Widget — Design

## Intent & why

Second widget in the v1 build order (Clock → **GitHub graph** → Photo booth →
Calendar). Mirrors the user's own public GitHub contribution graph as a
desktop widget, visually consistent with the existing Clock card (same
corner radius, theme-following, drag/position persistence), with zero
account setup beyond typing a GitHub username.

## Goals

- A 352x168 card rendering the contribution grid: 16 week-columns x 7
  day-rows, Sunday on the top row, filled column by column, per
  `docs/design/github/GITHUB_DESIGN.md` section 1.
- Username is entered in the extension's GNOME Extensions preferences GUI
  and is **saved as the user types/leaves the field** — no separate Save
  button, matching how every other prefs control in this project already
  persists via `settings.bind()`.
- No GitHub token or OAuth of any kind. Uses the public, unauthenticated
  `github.com/users/<username>/contributions` endpoint — confirmed live
  this session to return, per day, an exact date, GitHub's own 0-4
  `data-level`, and an exact count via tooltip text ("7 contributions on
  December 21st.").
- Levels (0-4) computed ourselves via quartiles of the user's own
  non-zero daily counts, per the existing design spec — not fixed
  thresholds, not trusted from GitHub's own `data-level` directly.
- Last successful fetch is cached to disk; a failed refresh falls back to
  the cached data.
- Auto-refresh roughly every 30 minutes, plus a manual "Refresh now"
  control in prefs for retrying after a transient failure without
  waiting.
- Empty/error state (no username yet, or a failed fetch with nothing
  cached) renders the same grid with every cell at level 0 — no special
  graphic, no error text. (A pixel-art "sad Octocat" was explored and
  explicitly dropped by the user in favor of this simpler, more
  consistent option.)
- Future days (after today, in the last week-column) render with no fill
  at all, not even level 0, per the design spec.
- Follows existing architecture unchanged: actor on
  `Main.layoutManager._backgroundGroup`, freely draggable with persisted
  position, shared global corner-radius and light/dark theme-following,
  DING collision avoidance.

## Non-goals (v1)

- No per-repo breakdown, streaks, hover tooltips, or click-through to
  GitHub.
- No private contribution data — only whatever the public profile page
  itself would show.
- No multi-user/multi-account support; one username, one shared GSettings
  key.
- No OAuth/token-based GraphQL path — deliberately dropped in favor of
  the scrape endpoint (see Approaches).

## Anti-goals

- Never require generating/pasting a GitHub Personal Access Token.
- Never show stale data with no way to force a refresh.
- Never let a network failure or a GitHub markup change crash or hang the
  widget or GNOME Shell — always degrade to cache, then to the empty
  (all level-0) grid.

## Constraints

- GNOME Shell 51.2, GJS, no npm dependencies, consistent with the rest of
  the project.
- Existing conventions apply: commit message format, TDD for all `lib/`
  pure logic (`node --test`), existing GSettings/prefs patterns, existing
  `.gw-card` CSS/theme classes.
- The scrape endpoint is unofficial and undocumented; it could change
  without notice. Mitigated by isolating all HTML parsing in one pure,
  unit-tested function, and by always degrading gracefully (cache, then
  empty grid) rather than surfacing an error.

## Approaches considered

1. **GitHub GraphQL API** (`contributionsCollection.contributionCalendar`)
   — official and stable, exact counts straight from GitHub. Rejected:
   requires every user to generate and paste a Personal Access Token,
   meaning a token-entry field in prefs and plaintext secret storage in
   GSettings — a heavier, riskier setup step than "type your username."
2. **Scraping the public contributions endpoint** (chosen) — no
   authentication, returns the same data GitHub's own profile page
   renders. Verified live this session against a real profile: 365
   `data-date`/`data-level` cells plus an exact count per day via tooltip
   text. Matches the "just type a username" UX directly. Tradeoff:
   unofficial, could change; mitigated by isolating the parser and always
   falling back to cache/empty-grid on failure.
3. **Custom "sad Octocat" pixel-art empty/error state** — explored with a
   procedurally-generated mockup (same style as the clock's tick-ring
   math) in the visual companion. Dropped by the user: an all-level-0
   grid is simpler and matches the design spec's existing "just dots, no
   extra decoration" principle, so there is no separate error-state asset
   at all.

## Decisions made (the "how")

- **HTTP**: `Soup` (libsoup3 GI binding) — already part of the GNOME
  runtime, no new dependency.
- **Parsing**: isolated in a new pure module, e.g. `lib/githubContributions.js`,
  exporting something like `parseContributionsHtml(html) -> Array<{date, count}>`
  and a quartile-based `computeLevels(days) -> Array<{date, count, level}>`,
  both unit-testable against a saved real HTML fixture with no live
  network call needed for tests.
- **Disk cache**: last successful parsed+leveled result, plus a
  fetched-at timestamp, written as JSON under `GLib.get_user_cache_dir()`.
  Exact path/format left to the plan.
- **Refresh cadence**: ~30 min automatic timer (`GLib.timeout_add_seconds`),
  plus the manual "Refresh now" control.
- **New GSettings keys**, following the existing per-widget naming
  convention (`clock-enabled`/`clock-x`/`clock-y`):
  - `github-enabled` (boolean, default **false** — unlike the clock,
    this card shows nothing useful until a username is configured, so it
    does not turn on by default the way the clock does).
  - `github-x` / `github-y` (int, default -1, same semantics as the
    clock's position keys).
  - `github-username` (string, default empty).
  - A refresh-trigger key (e.g. `github-refresh-nonce`, int)
    for the manual refresh button — see IPC note below.
- **Prefs UI**: a new "GitHub" `Adw.PreferencesGroup` with a `SwitchRow`
  for `github-enabled` (bound like the clock's), an `Adw.EntryRow` for
  `github-username` **bound directly via `settings.bind()`** so it
  persists automatically as the user types or leaves the field — this is
  what satisfies "make sure the username is saved when the user puts
  their name in the GNOME extension GUI" — and a button that bumps the
  refresh-nonce key.
- **Prefs-to-shell IPC note**: the preferences window and the running
  GNOME Shell extension are separate GJS processes that can only
  communicate through GSettings (or D-Bus); the refresh button can't call
  the widget directly. Changing `github-username` already fires
  `settings.connect('changed::github-username', ...)` in `extension.js`
  (mirroring the existing `changed::corner-radius` pattern), which
  already triggers a refetch — so saving a new username and refreshing
  happen together for free. The manual refresh button (via the nonce key)
  only matters for "same username, but retry now after a failed fetch."
- **Debounce the username-triggered refetch**: `Adw.EntryRow` bound via
  `settings.bind()` commits on every keystroke, not on focus-out — typed
  character by character, that would fire a scrape request (mostly
  404s on partial strings) on every keystroke against an endpoint
  already flagged as fragile. The `changed::github-username` handler in
  `extension.js` must debounce before actually fetching: reset a
  `GLib.timeout_add` (e.g. ~800ms) on every signal fire, and only
  trigger the real request once it elapses without being reset again.
  This is required behavior, not left open — a caught issue from the
  builder check, not a style preference.
- **"Today" reference for future-day blanking**: the local system date
  (`GLib.DateTime.new_now_local()`), compared against each parsed
  `data-date` as a plain `YYYY-MM-DD` string. This matches how the clock
  widget already treats time (system/local, not UTC) and is what a
  desktop-widget viewer intuitively expects, regardless of what
  timezone GitHub's own server used to generate the calendar.
- **Default spawn position**: `github-x`/`github-y` share the clock's
  `-1` "unset" sentinel semantics, but the fallback coordinates used when
  unset must differ from the clock's hardcoded `(40, 40)` — e.g.
  `(40, 228)`, stacking below the clock with a 20px gap (both cards are
  168 tall) — so enabling both widgets for the first time doesn't land
  them exactly on top of each other.
- **extension.js wiring**: the current per-widget enable/disable,
  position-changed, enabled-changed, and corner-radius-changed wiring is
  written inline per widget. Adding a second widget means either
  duplicating that block with `clock` -> `github`, or factoring a small
  shared helper — left to the plan to decide; either is consistent with
  the existing code's shape.

## What's left to the builder (the plan)

- Exact `lib/githubContributions.js` signatures, and the quartile
  algorithm's edge cases (fewer than 4 non-zero days in the whole
  window, an all-zero year).
- Exact disk cache file path/format and the GLib/Gio APIs used to read
  and write it (match the existing code's style — sync vs async).
- Exact Soup3 request code. The live test this session used a
  browser-like User-Agent (`curl -A "Mozilla/5.0"`) and that worked;
  omitting the header was never tried, so the plan should just always
  send one rather than treat it as optional.
- `widgets/githubGraph.js`, following the clock widget's pattern:
  `St.DrawingArea` + Cairo for the dot grid, sharing the `.gw-card`
  CSS/theme classes.
- GSettings schema additions, `prefs.js` additions (EntryRow, switch,
  refresh button + nonce wiring), `extension.js` wiring for the second
  widget.
- A trimmed, committed HTML fixture (a real saved response from the
  contributions endpoint) for the parser's unit tests.

## Review Focus (candidates for the plan)

- A username with zero contributions in the whole window (does it render
  as all level-0 the same as "no data", and is that an acceptable
  behavior to not distinguish from "not configured yet"?).
- A username that doesn't exist, or whose profile has contributions
  hidden — does the endpoint 404 or return an empty/different shape than
  a normal profile? Both should degrade to cache/empty-grid either way.
- Extreme activity skew (a handful of very high-count days vs. mostly
  low) and its effect on the quartile boundaries.
- Network timeout / GitHub unreachable while a cached result already
  exists (must keep showing the cache, not clear it).
- A GNOME Shell restart or extension disable/enable cycle mid-fetch
  (must not leave a dangling Soup request or double-fire the refresh
  timer).
