// GitHub's public contributions page (github.com/users/<name>/contributions)
// puts a day's date on its <td data-date="..." id="..."> cell, but the exact
// contribution count only exists as text in a *separate* <tool-tip for="...">
// element elsewhere in the document, joined to the cell only by id/for -- so
// this has to be a two-pass extract-and-join, not a single per-cell regex.
export function parseContributionsHtml(html) {
    const cellsById = new Map();
    const cellPattern = /data-date="([\d-]+)"[^>]*\sid="(contribution-day-component-[^"]+)"/g;
    for (const match of html.matchAll(cellPattern))
        cellsById.set(match[2], match[1]);

    const days = [];
    const tooltipPattern = /for="(contribution-day-component-[^"]+)"[^>]*>([^<]*)<\/tool-tip>/g;
    for (const match of html.matchAll(tooltipPattern)) {
        const date = cellsById.get(match[1]);
        if (!date)
            continue;

        const text = match[2];
        const count = text.startsWith('No contributions') ? 0 : parseInt(text.replace(/,/g, ''), 10);
        days.push({ date, count });
    }

    return days.sort((a, b) => a.date.localeCompare(b.date));
}

function toIso(date) {
    return date.toISOString().slice(0, 10);
}

// UTC-anchored so the runtime's own local timezone can't shift which
// calendar day a plain "YYYY-MM-DD" string lands on -- these dates are
// treated as abstract calendar days, not instants.
export function selectWindow(days, todayIso, weeks = 16) {
    const byDate = new Map(days.map(d => [d.date, d.count]));

    const today = new Date(`${todayIso}T00:00:00Z`);
    const currentWeekStart = new Date(today);
    currentWeekStart.setUTCDate(currentWeekStart.getUTCDate() - currentWeekStart.getUTCDay());

    const windowStart = new Date(currentWeekStart);
    windowStart.setUTCDate(windowStart.getUTCDate() - (weeks - 1) * 7);

    const window = [];
    for (let i = 0; i < weeks * 7; i++) {
        const date = new Date(windowStart);
        date.setUTCDate(date.getUTCDate() + i);
        const iso = toIso(date);
        window.push({ date: iso, count: byDate.get(iso) ?? 0 });
    }
    return window;
}

// Levels 1-4 by percentile-boundary quartile of the window's own non-zero
// counts -- not a "how many values are <= me" rank, which over-weights
// ties and can collapse an obvious outlier day into the same bucket as
// everything around it when most days share one low count.
export function computeLevels(windowDays) {
    const nonZero = windowDays.map(d => d.count).filter(c => c > 0).sort((a, b) => a - b);
    const n = nonZero.length;

    if (n === 0)
        return windowDays.map(d => ({ ...d, level: 0 }));

    const boundary = p => nonZero[Math.min(n - 1, Math.ceil(p * n) - 1)];
    const q1 = boundary(0.25);
    const q2 = boundary(0.5);
    const q3 = boundary(0.75);

    return windowDays.map(d => {
        let level = 0;
        if (d.count > 0)
            level = d.count <= q1 ? 1 : d.count <= q2 ? 2 : d.count <= q3 ? 3 : 4;
        return { ...d, level };
    });
}

// leveledWindow is already chronological (selectWindow's contract), so
// no re-sorting or date math is needed here beyond the future-day blank
// comparison -- just a straight reshape into column-major weeks.
export function resolveRenderDays(fetchedDays, cachedDays) {
    if (Array.isArray(fetchedDays) && fetchedDays.length > 0)
        return fetchedDays;
    return cachedDays ?? [];
}

export function layoutGrid(leveledWindow, todayIso) {
    const columns = 16;
    const rows = 7;
    const grid = [];
    for (let col = 0; col < columns; col++) {
        const column = [];
        for (let row = 0; row < rows; row++) {
            const entry = leveledWindow[col * rows + row];
            column.push(entry.date > todayIso ? null : entry);
        }
        grid.push(column);
    }
    return grid;
}
