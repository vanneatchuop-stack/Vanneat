// Places the photos of a report in rows on its pages, in their order. The photos in a row
// are equally high, so an upright photo takes less of the width than a wide one. All sizes
// are in points.

// A4. For small and large photos: the usual and the lowest height of a photo, and how many
// usual rows fill a page.
export const PAPERS = {
  portrait: {
    size: [595.28, 841.89],
    small: { usual: 196, lowest: 130, rows: 3 }, large: { usual: 320, lowest: 240, rows: 2 },
  },
  landscape: {
    size: [841.89, 595.28],
    small: { usual: 189, lowest: 145, rows: 2 }, large: { usual: 430, lowest: 290, rows: 1 },
  },
};
export const GAP = 12; // between two boxes
const NARROWEST = 124; // box around a photo
const LONG_TEXT = 150; // a caption that would get higher than this has a wider box
const SHARED = 0.3; // when no more than this part of the width is left over, the boxes in any row share it
const GROWTH = 1.3; // a row can get this much higher to fill the width or the page
const LOWEST = 110; // photo, when long captions leave no other choice

const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);

function narrowest({ textHeight }, width) {
  const highest = Math.max(LONG_TEXT, textHeight(width));
  let box = NARROWEST;
  while (box < width && textHeight(box) > highest) box += 12;
  return Math.min(box, width);
}

// Takes as many photos as fit side by side at this height. before is the row above.
function takeRow(cells, height, width, before) {
  let count = 0;
  for (let used = -GAP; count < cells.length; count++) {
    used += GAP + Math.max(cells[count].narrowest, Math.min(width, height * cells[count].shape));
    if (count && used > width) break;
  }
  const row = cells.slice(0, count);
  const room = width - GAP * (count - 1);

  // The height at which the photos fill the row. Boxes that have to be wider than their
  // photo leave less room for the others.
  let left = room;
  let shapes = total(row, ({ shape }) => shape);
  for (const cell of [...row].sort((a, b) => b.narrowest / b.shape - a.narrowest / a.shape)) {
    if ((left / shapes) * cell.shape >= cell.narrowest - 0.01) break;
    left -= cell.narrowest;
    shapes -= cell.shape;
  }
  // A last row with fewer photos than the one above does not have to fill the width.
  const short = count === cells.length && count < before?.cells.length;
  return { cells: row, room, short, full: left / shapes };
}

// The row with photos of this height, or of the height that fills the width if that is less.
function layRow({ cells, room, short, full }, wanted, width) {
  const height = Math.min(wanted, full);
  let widths = cells.map((cell) => Math.max(cell.narrowest, height * cell.shape));
  const used = total(widths, (box) => box);
  const little = room - used <= width * SHARED;
  if (little || !short) widths = widths.map((box) => (box * room) / used);
  return {
    height, unused: little ? 0 : room - used,
    textHeight: Math.max(...cells.map((cell, i) => cell.textHeight(widths[i]))),
    boxes: cells.map(({ cell }, i) => ({ cell, width: widths[i] })),
  };
}

const rowHeight = ({ height, textHeight }) => height + textHeight;
const heightOf = (rows) => total(rows, (row) => rowHeight(row) + GAP) - GAP;

// cells: [{ shape, textHeight(width) }], where shape is the width of a photo divided by its height, and
// textHeight says how much room its words need in a box of that width.
// page: { width, space, first, last }: the size of a page, the height that is free on the first page, and
// the height that the last page needs below its photos.
// photo: { usual, lowest, rows }, as in PAPERS.
// Returns the pages, each a list of rows: { height, textHeight, boxes: [{ cell, width }] }.
export function arrange(cells, { width, space, first, last }, { usual, lowest, rows: mostRows }) {
  const items = cells.map((cell) => ({ ...cell, cell, narrowest: narrowest(cell, width) }));
  const highest = width * 0.9; // for a report with few photos

  // Fills one page after the other with rows of about this height. Returns null if that does not work.
  function fillPages(height) {
    const pages = [{ rows: [], space: first }];
    let used = 0;
    let usualRows = 0;
    let highestShare = 0;
    let row;
    for (let rest = items; rest.length;) {
      row = takeRow(rest, height, width, row);
      rest = rest.slice(row.cells.length);
      const needed = rowHeight(layRow(row, height, width));
      const below = rest.length ? 0 : last;
      let share = Math.min(1, row.full / usual); // low rows, of very wide photos, count for less
      if (!rest.length && highestShare) share = Math.min(share, highestShare);
      highestShare = Math.max(highestShare, share);
      if (used + needed + below > pages.at(-1).space || usualRows + share > mostRows + 0.01) {
        // Photos only get higher than usual to fill the one page of a short report.
        if (height > usual || needed + below > space) return null;
        pages.push({ rows: [], space });
        used = usualRows = 0;
      }
      pages.at(-1).rows.push(row);
      used += needed + GAP;
      usualRows += share;
    }
    pages.at(-1).space -= last;
    return pages;
  }

  // Makes the rows as high as their page allows. The last row stays in line with the ones before it.
  function finish(pages, height) {
    let tallest = 0;
    const done = pages.map(({ rows, space: free }, n) => {
      const lay = (wanted) => {
        const laid = rows.map((row) => layRow(row, wanted, width));
        const limit = Math.max(tallest, ...laid.slice(0, -1).map((row) => row.height));
        if (n === pages.length - 1 && limit && laid.at(-1).height > limit) laid.splice(-1, 1, layRow(rows.at(-1), limit, width));
        return laid;
      };
      let [low, high] = [height, Math.min(highest, height * GROWTH)];
      let best = lay(high);
      if (heightOf(best) > free) {
        best = lay(low);
        for (let i = 0; i < 8; i++) {
          const middle = (low + high) / 2;
          const laid = lay(middle);
          if (heightOf(laid) > free) high = middle;
          else [low, best] = [middle, laid];
        }
      }
      tallest = Math.max(tallest, ...best.map((row) => row.height));
      return best;
    });
    // Large photos are good, holes between them are not. The last row and the last page may be short.
    const area = ({ height: h, boxes }) => h * h * total(boxes, ({ cell }) => cell.shape);
    const holes = total(done.flat().slice(0, -1), (row) => row.height * row.unused)
      + total(done.slice(0, -1), (rows) => (pages[done.indexOf(rows)].space - heightOf(rows)) * width);
    return { pages: done, score: total(done.flat(), area) - holes };
  }

  let best;
  let tried;
  for (let height = highest; height >= LOWEST && (height >= lowest || !best); height -= 2) {
    const pages = fillPages(height);
    if (!pages) continue;
    const breaks = pages.map(({ rows }) => rows.map((row) => row.cells.length)).join("|");
    if (breaks === tried) continue;
    tried = breaks;
    const plan = finish(pages, height);
    if (!best || plan.pages.length < best.pages.length || (plan.pages.length === best.pages.length && plan.score > best.score)) best = plan;
  }
  return best.pages;
}
