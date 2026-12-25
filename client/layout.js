// Places the photos of a report in rows on its pages, in their order. The photos in a row
// are equally high, so an upright photo takes less of the width than a wide one. All sizes
// are in points.

export const PAPERS = { portrait: [595.28, 841.89], landscape: [841.89, 595.28] }; // A4
export const GAP = 12; // between two boxes
const NARROWEST = 124; // box around a photo
const LONG_TEXT = 150; // a caption that would get higher than this has a wider box
const BESIDE = 160; // the least room for words that stand beside a photo
const SHARED = 0.3; // when no more than this part of the width is left over, the boxes in any row share it
const LOWEST = 90; // photo
const COLUMNS = [5, 4, 3, 2, 1]; // photos in a row

// What makes one way to fill a page better than another, measured in the logarithm of the
// height of its photos: 0.1 is worth as much as photos that are 10 % higher.
const GREY = 0.1; // empty room beside the photos, in their boxes
const UNEVEN = 0.2; // rows of a different length, on one page or from one page to the next
const CRAMPED = 0.5; // photos that are this much lower than on an empty page are too small

const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);
const heightOf = (rows) => total(rows, ({ height, textHeight }) => height + textHeight + GAP) - GAP;

function narrowest({ textHeight }, width) {
  const highest = Math.max(LONG_TEXT, textHeight(width));
  let box = NARROWEST;
  while (box < width && textHeight(box) > highest) box += 12;
  return Math.min(box, width);
}

// A row, with the height at which its photos fill the width, or null if its boxes get too narrow.
function measureRow(cells, width, short) {
  const room = width - GAP * (cells.length - 1);
  if (total(cells, (cell) => cell.narrowest) > room) return null;
  // Boxes that have to be wider than their photo leave less room for the others.
  let left = room;
  let shapes = total(cells, ({ shape }) => shape);
  for (const cell of [...cells].sort((a, b) => b.narrowest / b.shape - a.narrowest / a.shape)) {
    if ((left / shapes) * cell.shape >= cell.narrowest - 0.01) break;
    left -= cell.narrowest;
    shapes -= cell.shape;
  }
  return { cells, room, short, full: left / shapes };
}

// The row with photos of this height, or of the height that fills the width if that is less.
// A short row does not have to fill the width.
function layRow({ cells, room, short, full }, wanted, width) {
  const height = Math.min(wanted, full);
  let widths = cells.map((cell) => Math.max(cell.narrowest, height * cell.shape));
  const used = total(widths, (box) => box);
  if (!short || room - used <= width * SHARED) widths = widths.map((box) => (box * room) / used);
  return {
    height, grey: 1 - (height * total(cells, ({ shape }) => shape)) / total(widths, (box) => box),
    textHeight: Math.max(...cells.map((cell, i) => cell.textHeight(widths[i]))),
    boxes: cells.map(({ cell }, i) => ({ cell, width: widths[i] })),
  };
}

// One photo with its words beside it.
function layBeside({ cells: [{ cell, shape, textHeight }] }, wanted, width) {
  const photoWidth = Math.min(wanted * shape, width - BESIDE);
  const height = Math.max(photoWidth / shape, textHeight(width - photoWidth));
  return { height, grey: 0, textHeight: 0, boxes: [{ cell, width, photoWidth }] };
}

// Makes the photos as high as the page allows. A short row stays in line with the ones above it.
function fillPage(rows, { width, free, highest, beside }) {
  const lay = (wanted) => {
    const laid = rows.map((row) => (beside ? layBeside : layRow)(row, wanted, width));
    const above = Math.max(...laid.slice(0, -1).map(({ height }) => height));
    if (rows.at(-1).short && rows.length > 1 && laid.at(-1).height > above) laid.splice(-1, 1, layRow(rows.at(-1), above, width));
    return laid;
  };
  let [low, high] = [LOWEST, highest];
  let best = lay(high);
  if (heightOf(best) <= free) return best;
  best = lay(low);
  if (heightOf(best) > free) return null;
  for (let i = 0; i < 10; i++) {
    const middle = (low + high) / 2;
    const laid = lay(middle);
    if (heightOf(laid) > free) high = middle;
    else [low, best] = [middle, laid];
  }
  return best;
}

// Finds the best rows for the photos of one page: { rows, columns, score }, or null if they
// do not fit. Only the last page may end with a short row.
function planPage(cells, page) {
  let best = null;
  for (const columns of page.beside ? [1] : COLUMNS) {
    if (columns > cells.length && columns !== page.columns) continue;
    const rows = [];
    for (let i = 0; i < cells.length; i += columns) {
      const row = cells.slice(i, i + columns);
      rows.push(measureRow(row, page.width, page.isLast && row.length < columns));
    }
    const filled = rows.every(Boolean) && fillPage(rows, page);
    if (!filled) continue;
    const uneven = page.isLast && page.columns ? columns !== page.columns : cells.length % columns;
    const score = total(filled, ({ height, grey, boxes }) => boxes.length * (Math.log(height) - GREY * grey)) / cells.length
      - (uneven ? UNEVEN : 0);
    if (!best || score > best.score + 0.001) best = { rows: filled, columns, score };
  }
  return best;
}

// cells: [{ shape, textHeight(width) }], where shape is the width of a photo divided by its height, and
// textHeight says how much room its words need in a box of that width.
// page: { width, space, first, last }: the size of a page, the height that is free on the first page, and
// the height that the last page needs below its photos.
// Returns the pages, each a list of rows: { height, textHeight, boxes: [{ cell, width, photoWidth }] }.
// A box with a photoWidth has its words beside the photo.
export function arrange(cells, { width, space, first, last }, perPage) {
  const items = cells.map((cell) => ({ ...cell, cell, narrowest: narrowest(cell, width) }));
  // Three photos below each other leave much of the width free on portrait paper.
  const beside = width < space && Math.min(perPage, items.length) === 3;
  // Photos of this height are never too small: half as high as if they covered the whole page.
  const enough = 0.5 * Math.sqrt((width * space) / perPage / (4 / 3));
  const pages = [];
  let columns; // on the page before
  let tallest = 0; // photo on the pages before, if they were empty
  for (let rest = items; rest.length;) {
    let plan = null;
    let usual;
    let count = Math.min(perPage, rest.length);
    for (; count; count--) {
      const isLast = count === rest.length;
      const page = {
        width, beside, isLast, columns, free: (pages.length ? space : first) - (isLast ? last : 0),
        // Few photos on a last page do not get larger than those before them.
        highest: (isLast && tallest) || width * 0.9,
      };
      plan = planPage(rest.slice(0, count), page);
      if (!plan) continue;
      // A long summary or long captions can leave too little room. Then the page has fewer photos.
      usual = planPage(rest.slice(0, count), { ...page, free: space });
      if (plan.score > Math.min(usual.score - CRAMPED, Math.log(enough)) || (count === 1 && pages.length)) break;
      plan = null;
    }
    pages.push(plan?.rows ?? []);
    columns = plan?.columns;
    if (plan) tallest = Math.max(tallest, ...usual.rows.map(({ height }) => height));
    rest = rest.slice(count);
  }
  return pages;
}
