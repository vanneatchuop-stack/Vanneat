// Places the photos of a report in rows on its pages, in their order. The photos in a row
// are equally high, so an upright photo takes less of the width than a wide one. A group of
// photos with a heading starts a new row, or stands beside another one if both fit in the row.
// Two joined photos stay beside each other. All sizes are in points.

export const PAPERS = { portrait: [595.28, 841.89], landscape: [841.89, 595.28] }; // A4
export const MARGIN = 30; // around each page
const GAP = 12; // between two boxes
const GROUP_GAP = 24; // between two groups in one row
const ABOVE_HEADING = 8; // more room than between other rows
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

// The same for a report with headings or joined photos, where a row may well be shorter at the end
// of a group. Its page breaks are chosen together, so these are added up over the photos of a page.
const RAGGED = 0.045; // for each photo: rows of a different length in one group
const TIGHT = 0.35; // photos that are this much lower than usual are small,
const SMALL = 6; // and what is lower than that counts this many times
const PAGE = 3; // one more page
const SPLIT = 1.5; // a group that goes on after the page
const BARE = 4; // an empty page before others; a quarter of this if it is half full
const BROKEN_OFF = 5; // that counts this many times if there was room for more of the group
const WORDS = 36; // room for a short caption, to find the usual height of the photos
const STRIP = 1.04; // photos may be this much higher than usual if they fill the width then

const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);
const tallestIn = (rows) => Math.max(...rows.map(({ height }) => height));

// The room above a row, which is none at the top of a page, and the room before a box in its row
const above = ({ headings }, i) => (i ? GAP + (headings.length ? ABOVE_HEADING : 0) : 0);
const before = ({ second, heading }, i) => (!i || second ? 0 : heading ? GROUP_GAP : GAP);
const heightOf = (rows) => rows.reduce(
  (sum, row, i) => sum + above(row, i) + row.headingHeight + row.height + row.textHeight, 0,
);

function narrowest({ textHeight }, width) {
  const highest = Math.max(LONG_TEXT, textHeight(width));
  let box = NARROWEST;
  while (box < width && textHeight(box) > highest) box += 12;
  return Math.min(box, width);
}

// A joined photo needs a place for the next one in the same row.
const places = ({ joined }) => (joined ? 2 : 1);

function divide(items, columns) {
  const rows = [];
  for (const item of items) {
    const row = rows.at(-1);
    const needed = item.heading ? item.group : places(item);
    const fits = row && (item.second || row.length + needed <= columns);
    // Beside the end of a longer group, a heading would seem to stand above that one too.
    if (fits && (!item.heading || row[0].heading)) row.push(item);
    else rows.push([item]);
  }
  return rows;
}

// A row, with the height at which its photos fill the width, or null if its boxes get too narrow.
function measureRow(cells, width, { short, beside }) {
  const room = width - cells.reduce((sum, cell, i) => sum + before(cell, i), 0);
  if (total(cells, (cell) => cell.narrowest) > room) return null;
  // Boxes that have to be wider than their photo leave less room for the others.
  let left = room;
  let shapes = total(cells, ({ shape }) => shape);
  for (const cell of [...cells].sort((a, b) => b.narrowest / b.shape - a.narrowest / a.shape)) {
    if ((left / shapes) * cell.shape >= cell.narrowest - 0.01) break;
    left -= cell.narrowest;
    shapes -= cell.shape;
  }
  return { cells, room, short, beside, full: left / shapes };
}

// The row with photos of this height, or of the height that fills the width if that is less.
function layRow(row, wanted, width) {
  const { cells, beside } = row;
  const { boxes, ...rest } = beside ? layBeside(cells[0], wanted, width) : layPhotos(row, wanted, width);
  const headings = [];
  let end = 0;
  for (const [i, box] of boxes.entries()) {
    const { heading } = cells[i];
    box.x = end + before(cells[i], i);
    end = box.x + box.width;
    if (heading) headings.push({ heading, x: box.x });
  }
  // A heading is as wide as its group, and the last one may reach to the edge of the page.
  for (const [i, place] of headings.entries()) place.width = (headings[i + 1] ? headings[i + 1].x - GROUP_GAP : width) - place.x;
  return { ...rest, boxes, headings, headingHeight: Math.max(0, ...headings.map((place) => place.heading.height(place.width))) };
}

// A short row does not have to fill the width.
function layPhotos({ cells, room, short, full }, wanted, width) {
  const height = Math.min(wanted, full);
  let widths = cells.map((cell) => Math.max(cell.narrowest, height * cell.shape));
  const used = total(widths, (box) => box);
  if (!short || room - used <= width * SHARED) widths = widths.map((box) => (box * room) / used);
  return {
    height, grey: 1 - (height * total(cells, ({ shape }) => shape)) / total(widths, (box) => box),
    textHeight: Math.max(...cells.map((cell, i) => cell.textHeight(widths[i]))),
    boxes: cells.map(({ cell, joined, second }, i) => ({ cell, joined, second, width: widths[i] })),
  };
}

// One photo with its words beside it.
function layBeside({ cell, shape, textHeight }, wanted, width) {
  const photoWidth = Math.min(wanted * shape, width - BESIDE);
  const height = Math.max(photoWidth / shape, textHeight(width - photoWidth));
  return { height, grey: 0, textHeight: 0, boxes: [{ cell, width, photoWidth }] };
}

// Makes the photos as high as the page allows. Short rows stay in line with the full ones, or
// with the longest if none is full.
function fillPage(rows, { width, free, highest, isGrouped }) {
  const longest = Math.max(...rows.map(({ cells }) => cells.length));
  const isFull = rows.map((row, _, all) => (all.every(({ short }) => short) ? row.cells.length === longest : !row.short));
  const lay = (wanted, strip = 1) => {
    const laid = rows.map((row) => layRow(row, row.full < wanted * strip ? row.full : wanted, width));
    const line = tallestIn(laid.filter((_, i) => isFull[i]));
    return laid.map((row, i) => (row.height > line ? layRow(rows[i], line, width) : row));
  };
  // Joined photos have no gap between them, so they need a little more height to fill the width.
  const filled = isGrouped && lay(highest, STRIP);
  if (filled && heightOf(filled) <= free) return filled;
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

// Finds the best rows for the photos of one page: { rows, columns, score }, or null if they do not fit.
// page: { width, free, highest, beside, columns, isLast, isGrouped }, where columns is from the page before.
function planPage(items, page) {
  let best = null;
  for (const columns of page.beside ? [1] : COLUMNS) {
    if (columns > items.length && columns !== page.columns) continue;
    const parts = divide(items, columns);
    const rows = parts.map((row) => {
      const beside = page.beside && row.length === 1;
      return measureRow(row, page.width, { beside, short: beside || (row.length < columns && (page.isLast || page.isGrouped)) });
    });
    const filled = rows.every(Boolean) && fillPage(rows, page);
    if (!filled) continue;
    // The rows should be equally long, except where a group simply has fewer photos.
    const starts = [...parts.map((row, i) => !i || Boolean(row[0].heading)), true]; // which rows start a group
    const isShared = parts.some((row) => row.filter(({ heading }) => heading).length > 1); // by several groups
    const isUneven = page.isLast && page.columns
      ? columns !== page.columns
      : parts.some((row, i) => row.length !== columns && (isShared || !(starts[i] && starts[i + 1])));
    const score = total(filled, ({ height, grey, boxes }) => boxes.length * (Math.log(height) - GREY * grey)) / items.length
      - (isUneven ? (page.isGrouped ? RAGGED : UNEVEN) : 0);
    if (!best || score > best.score + 0.001) best = { rows: filled, columns, score };
  }
  return best;
}

// For words so long that not even one photo fits on a page, or not above the signatures, which then
// get a page of their own.
function crowdedPages(photos, { width, space, last }, isLast) {
  const page = { width, free: space, highest: width * 0.9 };
  const { rows } = planPage(photos, page) ?? planPage(photos, { ...page, free: Infinity, highest: LOWEST });
  return isLast && last ? [rows, []] : [rows];
}

// Fills one page after the other.
function fillInTurn(items, { width, space, first, last, beside }, perPage) {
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
    if (!plan && pages.length) {
      pages.push(...crowdedPages(rest.slice(0, 1), { width, space, last }, rest.length === 1));
      count = 1;
    } else pages.push(plan?.rows ?? []);
    columns = plan?.columns;
    if (plan) tallest = Math.max(tallest, tallestIn(usual.rows));
    rest = rest.slice(count);
  }
  return pages;
}

// Chooses all page breaks together, from the last page to the first, for a report with headings or
// joined photos. A page may have fewer photos than chosen if that keeps a group together or its
// photos large, and photos do not get larger on a page with only a few of them.
function chooseBreaks(items, { width, space, first, last, beside }, perPage) {
  const bare = items.slice(0, perPage).map(({ shape }) => ({ shape, narrowest: NARROWEST, textHeight: () => WORDS }));
  const usual = planPage(bare, { width, beside, isGrouped: true, free: space, highest: width * 0.9 });
  const highest = usual ? tallestIn(usual.rows) : width * 0.9;

  // The best pages for the photos from this one on: { value, pages }, where free is the room on the first of them
  function choose(start, free) {
    let best = null;
    for (let count = Math.min(perPage, items.length - start); count; count--) {
      const photos = items.slice(start, start + count);
      if (photos.at(-1).joined) continue;
      const [{ heading, again }] = photos;
      if (!heading && again) photos[0] = { ...photos[0], heading: again };
      const next = items[start + count];
      const plan = planPage(photos, { width, beside, highest, isLast: !next, isGrouped: true, free: free - (next ? 0 : last) });
      if (!plan) continue;
      const size = plan.score - Math.log(highest);
      const breaksOff = next && !next.heading;
      const cost = PAGE + (breaksOff ? SPLIT : 0) + (next ? BARE * (1 - count / perPage) ** 2 * (breaksOff ? BROKEN_OFF : 1) : 0);
      const after = pagesFrom(start + count);
      const value = count * (size + SMALL * Math.min(0, size + TIGHT)) - cost + after.value;
      if (!best || value > best.value + 0.001) best = { value, pages: [plan.rows, ...after.pages] };
    }
    return best;
  }

  const known = new Map([[items.length, { value: 0, pages: [] }]]);
  function pagesFrom(start) {
    if (!known.has(start)) known.set(start, choose(start, space) ?? crowded(start));
    return known.get(start);
  }
  function crowded(start) {
    const end = start + places(items[start]);
    const after = pagesFrom(end);
    return { value: after.value, pages: [...crowdedPages(items.slice(start, end), { width, space, last }, end === items.length), ...after.pages] };
  }

  // A long summary can leave so little room that the photos look better from the second page on.
  const [here, later] = [choose(0, first), pagesFrom(0)];
  return here && here.value >= later.value - PAGE - BARE ? here.pages : [[], ...later.pages];
}

// cells: [{ shape, textHeight(width), heading, again, joined }]. shape is the width of a photo divided by
// its height, and textHeight says how much room its words need in a box of that width. A heading, { height(width) },
// starts a group with this photo, and again is what stands above it if a page starts here in the middle of a group.
// A joined photo stays beside the next one, without a gap.
// page: { width, space, first, last }: the size of a page, the height that is free on the first page, and
// the height that the last page needs below its photos.
// Returns the pages, each a list of rows: { above, headings, headingHeight, height, textHeight, boxes }, where above
// is the room between the row and the one before. headings: [{ heading, x, width }], all above the photos of the row.
// boxes: [{ cell, x, width, photoWidth, joined, second }]. A box with a photoWidth has its words beside the photo,
// and second is the one after a joined photo.
export function arrange(cells, page, perPage) {
  let second = false;
  const items = cells.map((cell, i) => {
    const joined = Boolean(!second && cell.joined && cells[i + 1] && !cells[i + 1].heading);
    const item = { ...cell, cell, joined, second, narrowest: narrowest(cell, joined || second ? page.width / 2 : page.width) };
    second = joined;
    return item;
  });
  const starts = [...items.keys()].filter((i) => items[i].heading);
  for (const [n, start] of starts.entries()) items[start].group = (starts[n + 1] ?? items.length) - start; // photos in it
  // Three photos below each other leave much of the width free on portrait paper.
  const beside = page.width < page.space && Math.min(perPage, items.length) === 3;
  const isGrouped = items.some(({ heading, joined }) => heading || joined);
  const pages = (isGrouped ? chooseBreaks : fillInTurn)(items, { ...page, beside }, perPage);
  return pages.map((rows) => rows.map((row, i) => ({ ...row, above: above(row, i) })));
}
