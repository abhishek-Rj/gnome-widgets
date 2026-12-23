const ACTIVE = 1;
const CHART_HEIGHT = 60;
const MIN_BAR_HEIGHT = 3;

// Reads the text of GNOME Shell's session-active-history.json. Throws on
// anything unexpected, so the caller can keep its last good values.
export function parseTransitions(text) {
    const entries = JSON.parse(text);
    if (!Array.isArray(entries))
        throw new Error('screen time history is not a list');

    for (const entry of entries) {
        if (!Number.isFinite(entry?.newState) || !Number.isFinite(entry?.wallTimeSecs))
            throw new Error('screen time history has an unexpected entry');
    }
    return entries;
}

// Active periods as [start, end] in Unix seconds. Two active entries in a row
// are one period: when the session goes idle and active again within the same
// second, GNOME leaves out the idle entry but keeps the active one.
function activePeriods(transitions, nowSecs) {
    const periods = [];
    let start = null;
    for (const { newState, wallTimeSecs } of transitions) {
        if (wallTimeSecs > nowSecs)
            continue;
        if (newState === ACTIVE) {
            start ??= wallTimeSecs;
        } else if (start !== null) {
            periods.push([start, wallTimeSecs]);
            start = null;
        }
    }
    if (start !== null)
        periods.push([start, nowSecs]);
    return periods;
}

// Active hours per day for the current week, from Sunday to today.
export function weekHours(transitions, now) {
    const periods = activePeriods(transitions, now.getTime() / 1000);
    const today = now.getDay();

    const hours = [];
    for (let day = 0; day <= today; day++) {
        // Local dates, not steps of 86400 seconds: a day is 23 or 25 hours
        // long when the clocks change.
        const date = now.getDate() - today + day;
        const dayStart = new Date(now.getFullYear(), now.getMonth(), date).getTime() / 1000;
        const dayEnd = new Date(now.getFullYear(), now.getMonth(), date + 1).getTime() / 1000;

        let seconds = 0;
        for (const [start, end] of periods)
            seconds += Math.max(0, Math.min(end, dayEnd) - Math.max(start, dayStart));
        hours.push(seconds / 3600);
    }
    return hours;
}

export function averageHours(hours) {
    return hours.reduce((sum, h) => sum + h, 0) / hours.length;
}

export function averageParts(hours) {
    const minutes = Math.round(averageHours(hours) * 60);
    return { h: Math.floor(minutes / 60), m: minutes % 60 };
}

// The longest day of the week fills the chart.
export function chartScale(hours) {
    return Math.max(...hours);
}

export function barHeight(hours, scale) {
    if (hours <= 0)
        return 0;
    return Math.max(MIN_BAR_HEIGHT, Math.round(hours / scale * CHART_HEIGHT * 10) / 10);
}
