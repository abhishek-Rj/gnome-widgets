# Screen time widget: design

## Intent

Show how many hours a day the user spends on this laptop, using the record
GNOME already keeps, in the style of macOS Screen Time.

The look is fixed by `docs/design/screentime/SCREENTIME_DESIGN.md` (the
"visual spec"). This document covers what that spec left open and where this
project differs from it.

## Goals

- Average per day this week, a bar for each day, today in blue.
- Real history from the first launch, with no setup.
- Same drag, position, corner radius and theme behaviour as the other widgets.

## Non-goals

- No tracker of our own, no per-app usage, no limits or reminders.
- Never write to GNOME's file or change its screen time settings.

## Approaches considered

1. **Read GNOME's record (chosen by the user).** Past data is there at once
   and matches what GNOME itself uses. It counts any time the session is not
   idle, so it runs high while Caffeine blocks idle.
2. **Our own idle tracker.** Not affected by Caffeine, but starts empty and
   can miss time spent watching video. The user judged it a less accurate
   picture of their hours.
3. **ActivityWatch.** Needs a separate program installed.

## Data

- Source: `~/.local/share/gnome-shell/session-active-history.json`, written by
  GNOME Shell's `timeLimitsManager.js`. It is a private format, not a public
  API: a future GNOME version may change it. The format is
  the same in GNOME 48 to 51; older versions keep no record, so the widget
  stays at zero there. Check again before adding a version.
- Format: an array of `{oldState, newState, wallTimeSecs}`; state 1 is active,
  0 is inactive. `wallTimeSecs` is Unix time in seconds.
- An active period runs from an entry with `newState` 1 to the next entry with
  `newState` 0. If the last entry is active, the period runs until now.
- Two active entries in a row are one unbroken period. When the session goes
  idle and active again within one second, GNOME's save step drops the idle
  entry and keeps the active one. The user's file has 17 of these, none with a
  reboot in between. A repeated inactive entry is ignored.
- Known limits: after a sudden power loss, or in rare cases a suspend, the
  file does not show when use stopped, so that gap is counted. GNOME's own
  daily limit restarts at a repeated active entry, so it can count less than
  the widget.
- Entries later than now are ignored.
- Periods are split at local midnight, using local dates rather than fixed
  24-hour steps so clock changes stay correct.
- The week starts on Sunday at local midnight.

## States

| Situation | Widget shows |
|---|---|
| Normal | As the visual spec |
| File missing or empty | `0h 0m`, seven stubs, no average line |
| File unreadable or malformed | The last good values; the error goes to the log |
| A past day with no use | A stub, as for a future day |

GNOME only records while Screen Time is on in Settings > Wellbeing
(`org.gnome.desktop.screen-time-limits history-enabled`). The README says so.

## Differences from the visual spec

- The longest day of the week sets the chart scale, at the user's request.
  The visual spec's fixed 6-hour scale was changed to match.
- Solid card, no blur (project-wide decision in `CLAUDE.md`).
- Corner radius comes from the shared setting, not a fixed 22px.
- The chart and weekday row sit 4px lower than the visual spec's table says,
  because its own reference renders do.
- Text is the bundled Inter Bold (`Inter 18pt`), forced in code as in the
  calendar.
- The week can roll over up to one minute after midnight, because the widget
  refreshes once a minute like the calendar.

## Settings

- `screentime-enabled` (default off), `screentime-x`, `screentime-y`
  (default -1). One "Screen time" switch in preferences.
- First position: `(224, 412)`, to the right of the calendar.

## Left to the builder

Text baselines and sub-pixel placement, checked against the reference renders.
