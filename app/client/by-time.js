// Puts photos in the order in which they were taken. Those with the same time stay in their order, and one without a
// time keeps its place. rows: [{ photo }]
export function byTime(rows) {
  const time = ({ photo }) => photo.taken ?? "";
  const sorted = rows.filter(time).sort((a, b) => (time(a) < time(b) ? -1 : time(a) > time(b) ? 1 : 0));
  return rows.map((row) => (time(row) ? sorted.shift() : row));
}
