// Where the photos were taken on a plan. The spot of a photo is [x, y], in shares of the plan's width and height. Photos
// with the same spot, such as before and after, have one point with all their numbers.

// How a point looks, in letter heights
export const POINT = { height: 1.9, side: 0.5, edge: 0.16, middle: 0.36 }; // middle: from the line of the letters up to theirs

const near = (value) => Math.round(Math.max(0, Math.min(1, value)) * 1e4) / 1e4;
export const spotOf = (x, y) => [near(x), near(y)];

// "3", "3–4" or "1, 3–5"
function labelOf(photos, digits) {
  const runs = [];
  for (const i of photos) {
    if (runs.length && runs.at(-1).at(-1) === i - 1) runs.at(-1).push(i);
    else runs.push([i]);
  }
  return runs.map((run) => [run[0], ...(run.length > 1 ? [run.at(-1)] : [])].map((i) => digits(i + 1)).join("–")).join(", ");
}

// The points for these photos: [{ spot, photos, label }], where photos are their indexes. digits(n) writes a number.
export function pointsOf(photos, digits = String) {
  const points = new Map();
  for (const [i, { spot }] of photos.entries()) {
    if (!spot) continue;
    const key = spot.join();
    if (!points.has(key)) points.set(key, { spot, photos: [] });
    points.get(key).photos.push(i);
  }
  return [...points.values()].map((point) => ({ ...point, label: labelOf(point.photos, digits) }));
}

export function sameFile(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return !a && !b;
  const [first, second] = [new Uint8Array(a), new Uint8Array(b)];
  return first.every((byte, i) => byte === second[i]);
}
