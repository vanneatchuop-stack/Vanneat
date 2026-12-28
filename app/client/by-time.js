// Puts photos in the order in which they were taken. Those with the same time stay in their order, and one without a
// time keeps its place.
//
// blocks: [[{ photo }]], where two joined photos are one block. They count by the later one, because the other can be
// from a report of weeks ago.
export function byTime(blocks) {
  const time = (block) => block.map(({ photo }) => photo.taken ?? "").sort().at(-1);
  const sorted = blocks.filter(time).sort((a, b) => (time(a) < time(b) ? -1 : time(a) > time(b) ? 1 : 0));
  return blocks.map((block) => (time(block) ? sorted.shift() : block));
}
