// Pure geometry for clipping a width x height rect to a rounded rectangle
// using horizontal strips (one row per pixel near each corner, a full-width
// row for the straight middle band) -- the shape a GPU region clip needs,
// since Cogl.Framebuffer.push_region_clip() only takes rectangle unions, not
// an arbitrary path. Consumed by ui/roundedClipEffect.js to build the real
// Mtk.Region; kept here, framework-free, so the corner math is unit-tested.
export function roundedRectRows(width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));

    if (r <= 0)
        return [{ x: 0, y: 0, width, height }];

    const steps = Math.ceil(r);
    const insetAt = i => {
        const dy = r - (i + 0.5);
        return Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy)));
    };

    const rows = [];

    for (let i = 0; i < steps; i++) {
        const inset = insetAt(i);
        rows.push({ x: inset, y: i, width: width - 2 * inset, height: 1 });
    }

    rows.push({ x: 0, y: steps, width, height: height - 2 * steps });

    for (let i = 0; i < steps; i++) {
        const inset = insetAt(steps - 1 - i);
        rows.push({ x: inset, y: height - steps + i, width: width - 2 * inset, height: 1 });
    }

    return rows;
}
