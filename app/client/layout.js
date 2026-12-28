// Places the photos of a report in rows on its pages, in their order. The paper decides how many stand beside each
// other: six photos are two across on portrait paper and three across on landscape paper. The photos in a row are
// equally high, so an upright photo takes less of the width than a wide one. In a box that would be much wider than
// its photo, the words stand beside the photo and not below it. A group of photos with a heading starts a new row, or
// stands beside another one if both fit in the row. Two joined photos stay beside each other. All sizes are in points.

export const PAPERS = { portrait: [595.28, 841.89], landscape: [841.89, 595.28] }; // A4
export const MARGIN = 30; // around each page

// How many photos stand beside each other, for each number of photos on a page
export const COLUMNS = {
  portrait: { 1: 1, 2: 1, 3: 1, 4: 2, 6: 2, 8: 2, 9: 3 },
  landscape: { 1: 1, 2: 2, 3: 3, 4: 2, 6: 3, 8: 4, 9: 3 },
};
const NUMBERS = Object.keys(COLUMNS.portrait).map(Number);

// The number of photos on a page that a report is laid out for. Only a few photos get as large as if that number had
// been chosen.
export const numberFor = (count, perPage) => NUMBERS.find((n) => n >= Math.min(count, perPage));

const GAP = 12; // between two boxes
const GROUP_GAP = 24; // between two groups in one row
const ABOVE_HEADING = 8; // more room than between other rows
const NARROWEST = 124; // box around a photo
const LONG_TEXT = 150; // a caption that would get higher than this has a wider box
const BESIDE = 104; // the least room for words that stand beside a photo
const WORDS = 36; // the usual room for words below a photo
const MOST_WORDS = 72; // a photo gets no higher than another one in its row with this much room for words
const LOWEST = 90; // photo
const STRIP = 1.04; // photos may be this much higher than usual if they fill the width then

// What makes one way to fill a page better than another, measured in the logarithm of the
// height of its photos: 0.1 is worth as much as photos that are 10 % higher.
const GREY = 0.3; // empty room beside the photos, in their boxes
const CRAMPED = 0.5; // photos that are this much lower than on an empty page are too small

// For a report with headings or joined photos, all page breaks are chosen together, so these
// are added up over the photos of a page.
const TIGHT = 0.45; // photos that are this much lower than usual are small,
const SMALL = 6; // and what is lower than that counts this many times
const PAGE = 3; // one more page
const SPLIT = 2.5; // a group that goes on after the page
const BARE = 4; // an empty page before others; a quarter of this if it is half full
const BROKEN_OFF = 8; // that counts this many times if there was room for more of the group

const total = (list, value = (item) => item) => list.reduce((sum, item) => sum + value(item), 0);
const tallestIn = (rows) => Math.max(...rows.map(({ size }) => size));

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

// The least room for the words beside a photo, or 0 if the photo is better above them. place is the
// size of a box if all boxes on a page are equal.
function roomBeside({ shape, textHeight }, place) {
  let words = BESIDE;
  while (words < place.width / 2 && textHeight(words) > place.height) words += 12;
  if (textHeight(words) > place.height) return 0;
  const below = Math.min(place.width, (place.height - textHeight(place.width)) * shape); // width of the photo
  const beside = Math.min(place.width - words, place.height * shape);
  return beside > below * (1 - GREY * (1 - below / place.width)) ? words : 0;
}

// The photos of a page with the room for words beside them. The wide ones get it only if there is some beside all
// of them, so that they look alike.
function withRoom(items, columns) {
  const rooms = items.map(({ beside }) => beside(columns));
  const alike = items.every(({ shape }, i) => shape <= 1 || rooms[i]);
  return items.map((item, i) => ({ ...item, beside: item.shape <= 1 || alike ? rooms[i] : 0 }));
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
  // A shorter row is laid out as if it went on with photos like its last one, to stay in line with the others.
  return rows.map((row) => {
    const more = { ...row.at(-1), cell: null, joined: false, second: false, heading: undefined, textHeight: () => 0 };
    return [...row, ...Array(Math.max(0, columns - row.length)).fill(more)];
  });
}

// A photo with its words beside it is as high as the others with their words. text is the height of those words.
const besideHeight = (height, text) => height + Math.min(text, MOST_WORDS);

// How wide the boxes are if the photos have this height
const widthsAt = (cells, height, text) => cells.map(({ shape, beside, narrowest: least }) =>
  (beside ? besideHeight(height, text) * shape + beside : Math.max(least, height * shape)));

// The wanted height, or a lower one at which the boxes fit in the row.
function fittingHeight(cells, wanted, text, room) {
  const fits = (height) => total(widthsAt(cells, height, text)) <= room;
  if (fits(wanted)) return wanted;
  let [low, high] = [0, wanted];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

// Makes the boxes fill the row, the narrow ones first, so that they get as equal as they can.
function widen(widths, room) {
  let left = room;
  let count = widths.length;
  for (const box of [...widths].sort((a, b) => b - a)) {
    if (box * count <= left) break;
    left -= box;
    count--;
  }
  return widths.map((box) => Math.max(box, count ? left / count : 0));
}

// The row with photos of this height, or lower if they fill the width before, or null if its boxes get too narrow.
// words is the height of the words below the photos in other rows. It counts if there are none in this row.
function layRow(cells, wanted, width, words, strip) {
  const room = width - total(cells.map(before));
  if (total(cells, ({ shape, beside, narrowest: least }) => (beside ? beside + LOWEST * shape : least)) > room) return null;
  const below = [...cells.entries()].filter(([, { beside }]) => !beside);
  let [height, widths, text] = [0, [], words];
  for (let tries = 0; tries < 4; tries++) { // because the words take more room in narrow boxes
    const higher = fittingHeight(cells, wanted * strip, text, room);
    height = higher < wanted * strip ? higher : wanted;
    widths = widen(widthsAt(cells, height, text), room);
    const needed = below.length ? Math.max(...below.map(([i, cell]) => cell.textHeight(widths[i]))) : text;
    const isEnough = needed <= text;
    text = needed;
    if (isEnough) break;
  }
  if (height < LOWEST && below.length < cells.length) { // long words beside a photo can leave little room for the others
    const other = layRow(cells.map((cell) => ({ ...cell, beside: 0 })), wanted, width, words, strip);
    if (other?.size > height) return other;
  }
  const tall = besideHeight(height, text);
  const boxes = cells.map(({ cell, shape, joined, second, beside }, i) => ({
    cell, joined, second, width: widths[i], photoWidth: beside ? Math.min(tall * shape, widths[i] - beside) : undefined,
  }));
  const outer = Math.max(below.length ? height + text : tall, ...cells.map(({ beside, textHeight }) => (beside ? textHeight(beside) : 0)));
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
  return {
    size: height, grey: total(below, ([i, { shape }]) => widths[i] - height * shape) / room,
    height: below.length ? height : outer, textHeight: below.length ? outer - height : 0,
    boxes: boxes.filter(({ cell }) => cell), headings,
    headingHeight: Math.max(0, ...headings.map((place) => place.heading.height(place.width))),
  };
}

// Makes the photos as high as the page allows.
function fillPage(rows, { width, free, highest }) {
  const isBeside = (row) => row.every(({ beside }) => beside);
  const lay = (wanted, strip = 1) => {
    const others = rows.map((row) => !isBeside(row) && layRow(row, wanted, width, WORDS, strip));
    const words = Math.max(...others.map((row) => (row ? row.textHeight : 0))) || WORDS;
    return rows.map((row, i) => (isBeside(row) ? layRow(row, wanted, width, words, strip) : others[i]));
  };
  for (const strip of [STRIP, 1]) {
    const laid = lay(highest, strip);
    if (laid.includes(null)) return null;
    if (heightOf(laid) <= free) return laid;
  }
  let [low, high] = [LOWEST, highest];
  let best = lay(low);
  if (heightOf(best) > free) return null;
  for (let i = 0; i < 10; i++) {
    const middle = (low + high) / 2;
    const laid = lay(middle);
    if (heightOf(laid) > free) high = middle;
    else [low, best] = [middle, laid];
  }
  return best;
}

// How good a row is, added up over its photos
const valueOf = ({ size, grey, boxes }) =>
  total(boxes, ({ cell, photoWidth }) => Math.log(photoWidth ? photoWidth / cell.shape : size) - GREY * grey);

// Finds the rows for the photos of one page: { rows, score }, or null if they do not fit.
// page: { width, free, highest, columns }, where columns are the numbers of photos in a row to try, as lists.
// The best one of the first list is taken, unless long words or very wide photos need more room than it leaves them.
function planPage(items, page) {
  let best = null;
  for (const choices of page.columns) {
    for (const columns of choices) {
      const rows = fillPage(divide(withRoom(items, columns), columns), page);
      if (!rows) continue;
      const score = total(rows, valueOf) / items.length;
      if (!best || score > best.score) best = { rows, score };
    }
    if (best?.rows.every(({ size }) => size >= LOWEST)) break;
  }
  return best;
}

// For words so long that not even one photo fits on a page, or not above the signatures, which then
// get a page of their own.
function crowdedPages(photos, { width, space, last }, isLast) {
  const page = { width, columns: [[1]], free: space, highest: width * 0.9 };
  const { rows } = planPage(photos, page)
    ?? planPage(photos.map((photo) => ({ ...photo, beside: () => 0 })), { ...page, free: Infinity, highest: LOWEST });
  return isLast && last ? [rows, []] : [rows];
}

// Fills one page after the other.
function fillInTurn(items, { width, space, first, last, columns }, perPage) {
  // Photos of this height are never too small: half as high as if they covered the whole page.
  const enough = 0.5 * Math.sqrt((width * space) / perPage / (4 / 3));
  const pages = [];
  let tallest = 0; // photo on the pages before, if they were empty
  for (let rest = items; rest.length;) {
    let plan = null;
    let usual;
    let count = Math.min(perPage, rest.length);
    for (; count; count--) {
      const isLast = count === rest.length;
      const [[usualColumns]] = columns;
      if (!isLast && count > usualColumns && count % usualColumns) continue; // the last row would not be full
      const page = {
        width, free: (pages.length ? space : first) - (isLast ? last : 0),
        // so that all rows are full, except on the last page
        columns: isLast ? columns : count < usualColumns ? [[count]] : columns.filter(([n]) => count % n === 0),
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
    if (plan) tallest = Math.max(tallest, tallestIn(usual.rows));
    rest = rest.slice(count);
  }
  return pages;
}

// Chooses all page breaks together, from the last page to the first, for a report with headings or
// joined photos. A page may have fewer photos than chosen if that keeps a group together or its
// photos large, and photos do not get larger on a page with only a few of them.
function chooseBreaks(items, { width, space, first, last, columns, full }, perPage) {
  // A page with short words and no headings: how high its photos get, and how good it is
  const usualPage = (count, tries) => {
    const bare = Array.from({ length: count }, (_, i) => items[i % items.length]).map(({ cell, shape, beside }) =>
      ({ cell, shape, beside: (inRow) => beside(inRow, count) && BESIDE, narrowest: NARROWEST, textHeight: () => WORDS }));
    const { rows, score } = planPage(bare, { width, columns: tries, free: space, highest: width * 0.9 }) ?? {};
    return rows ? { highest: tallestIn(rows), score } : { highest: width * 0.9, score: Math.log(width * 0.9) };
  };
  const { highest } = usualPage(Math.min(items.length, perPage), columns);
  const { score: good } = usualPage(perPage, [[full]]); // photos may be as small as on a page with all that were chosen

  // The best pages for the photos from this one on: { value, pages }, where free is the room on the first of them
  function choose(start, free) {
    let best = null;
    for (let count = Math.min(perPage, items.length - start); count; count--) {
      const photos = items.slice(start, start + count);
      if (photos.at(-1).joined) continue;
      const [{ heading, again }] = photos;
      if (!heading && again) photos[0] = { ...photos[0], heading: again };
      const next = items[start + count];
      const plan = planPage(photos, { width, columns, highest, free: free - (next ? 0 : last) });
      if (!plan) continue;
      const size = plan.score - good;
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
// which is as high as the row with its words, and second is the one after a joined photo.
export function arrange(cells, page, perPage) {
  const { width, space } = page;
  const isWide = width > space;
  const across = COLUMNS[isWide ? "landscape" : "portrait"];
  const number = numberFor(cells.length, perPage);
  const usual = across[number];
  const isGrouped = cells.some(({ heading, joined }) => heading || joined);
  // On a wide page, small groups and pairs may look better side by side, with more photos in a row than usual.
  const more = isGrouped && isWide ? [2, 3, 4, 5].filter((n) => n > usual && n <= Math.max(4, usual + 1)) : [];
  const fewer = [3, 2, 1].filter((n) => n < usual && number % n === 0); // with full rows
  // Three rows of a wide page can leave no room for the signatures. Then nine photos stand in two.
  const columns = [[usual, ...more], ...[...(isWide && number === 9 ? [5] : []), ...fewer].map((n) => [n])];
  let second = false;
  const items = cells.map((cell, i) => {
    const joined = Boolean(!second && cell.joined && cells[i + 1] && !cells[i + 1].heading);
    const isPair = joined || second;
    // The room for words beside the photo, for a page with this many photos in a row and on the whole page
    const beside = (inRow, count = number) => {
      if (isPair) return 0;
      const lines = Math.ceil(count / inRow);
      return roomBeside(cell, { width: (width - GAP * (inRow - 1)) / inRow, height: (space - GAP * (lines - 1)) / lines });
    };
    const item = { ...cell, cell, joined, second, narrowest: narrowest(cell, isPair ? width / 2 : width), beside };
    second = joined;
    return item;
  });
  const starts = [...items.keys()].filter((i) => items[i].heading);
  for (const [n, start] of starts.entries()) items[start].group = (starts[n + 1] ?? items.length) - start; // photos in it
  const pages = (isGrouped ? chooseBreaks : fillInTurn)(items, { ...page, columns, full: across[perPage] }, perPage);
  return pages.map((rows) => rows.map((row, i) => ({ ...row, above: above(row, i) })));
}
