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
