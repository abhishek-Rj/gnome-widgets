export function formatClockTime(date) {
    const hour12 = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hour12}:${minutes}`;
}

export function clockDigitFontSize(date) {
    const hour12 = date.getHours() % 12 || 12;
    return hour12 >= 10 ? 64 : 76;
}
