export function exceedsDragThreshold(dx, dy, thresholdPx) {
  return Math.hypot(dx, dy) > thresholdPx;
}
