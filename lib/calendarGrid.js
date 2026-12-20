export function parseIsoDate(todayIso) {
    const [year, month, day] = todayIso.split('-').map(Number);
    return { year, month: month - 1, day };
}

export function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function firstWeekdayColumn(year, month) {
    return new Date(Date.UTC(year, month, 1)).getUTCDay();
}

export function buildCalendarWeeks(year, month) {
    const leading = firstWeekdayColumn(year, month);
    const total = daysInMonth(year, month);

    const cells = [];
    for (let i = 0; i < leading; i++)
        cells.push(null);
    for (let day = 1; day <= total; day++)
        cells.push(day);
    while (cells.length % 7 !== 0)
        cells.push(null);

    const weeks = [];
    for (let i = 0; i < cells.length; i += 7)
        weeks.push(cells.slice(i, i + 7));
    return weeks;
}

const MONTH_NAMES = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

export function monthLabel(month) {
    return MONTH_NAMES[month];
}

export function isWeekendColumn(column) {
    return column === 0 || column === 6;
}

export function calendarCellMetrics(weekCount) {
    return weekCount === 6
        ? { circleSize: 16, numeralSize: 11 }
        : { circleSize: 19, numeralSize: 12 };
}
