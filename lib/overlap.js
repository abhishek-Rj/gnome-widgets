export function rectsOverlap(a, b) {
  if (a.x + a.width <= b.x || b.x + b.width <= a.x) return false;
  if (a.y + a.height <= b.y || b.y + b.height <= a.y) return false;
  return true;
}
