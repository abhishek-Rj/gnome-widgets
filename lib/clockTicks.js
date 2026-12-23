// Tick ring geometry for the 168x168 clock face: 60 ticks evenly spaced by
// arc length along a rounded rectangle inset 8px from the widget edge, tick 0
// at top centre running clockwise, each tick 5px long pointing inward.
//
// The design (docs/design/clock/references/clock-ticks.json) ships this as a
// pre-baked array for a fixed 22px outer radius, but this project's corner
// radius is a live, user-adjustable GSettings setting (0-40px) -- using the
// static array regardless of the actual radius made the ring's own corner
// curvature mismatch the card's real rounded corner, which is what showed up
// as odd-looking ticks right at the corners once the card's rounding was
// fixed. computeClockTicks(outerRadius) recomputes the same ring for
// whatever radius is live; computeClockTicks(22) reproduces the design's
// fixture exactly (checked in clockTicks.test.js).
export function computeClockTicks(outerRadius, {
    size = 168,
    inset = 8,
    tickCount = 60,
    tickLength = 5,
} = {}) {
    const r = Math.max(0, outerRadius - inset);
    const side = size - 2 * inset;
    const straight = side - 2 * r;
    const arcLength = (Math.PI / 2) * r;
    const perimeter = 4 * straight + 4 * arcLength;

    const left = inset, top = inset, right = size - inset, bottom = size - inset;
    const halfTop = straight / 2;

    // Clockwise from top centre: half of the top edge, each corner arc and
    // the straight edge after it, ending with the other half of the top edge.
    const segments = [
        { length: halfTop, type: 'line', from: [size / 2, top], dir: [1, 0], normal: [0, -1] },
        { length: arcLength, type: 'arc', center: [right - r, top + r], startAngle: -Math.PI / 2 },
        { length: straight, type: 'line', from: [right, top + r], dir: [0, 1], normal: [1, 0] },
        { length: arcLength, type: 'arc', center: [right - r, bottom - r], startAngle: 0 },
        { length: straight, type: 'line', from: [right - r, bottom], dir: [-1, 0], normal: [0, 1] },
        { length: arcLength, type: 'arc', center: [left + r, bottom - r], startAngle: Math.PI / 2 },
        { length: straight, type: 'line', from: [left, bottom - r], dir: [0, -1], normal: [-1, 0] },
        { length: arcLength, type: 'arc', center: [left + r, top + r], startAngle: Math.PI },
        { length: halfTop, type: 'line', from: [left + r, top], dir: [1, 0], normal: [0, -1] },
    ];

    const round2 = n => Math.round(n * 100) / 100;
    const ticks = [];

    for (let i = 0; i < tickCount; i++) {
        let distance = (perimeter * i) / tickCount;

        for (let s = 0; s < segments.length; s++) {
            const segment = segments[s];
            const isLastSegment = s === segments.length - 1;

            if (distance <= segment.length + 1e-9 || isLastSegment) {
                let x, y, nx, ny;

                if (segment.type === 'line') {
                    x = segment.from[0] + segment.dir[0] * distance;
                    y = segment.from[1] + segment.dir[1] * distance;
                    [nx, ny] = segment.normal;
                } else {
                    const theta = segment.startAngle + distance / r;
                    nx = Math.cos(theta);
                    ny = Math.sin(theta);
                    x = segment.center[0] + nx * r;
                    y = segment.center[1] + ny * r;
                }

                ticks.push({
                    x1: round2(x),
                    y1: round2(y),
                    x2: round2(x - nx * tickLength),
                    y2: round2(y - ny * tickLength),
                });
                break;
            }

            distance -= segment.length;
        }
    }

    return ticks;
}
