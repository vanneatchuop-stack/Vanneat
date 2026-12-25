// Random reports through client/layout.js: nothing may overlap, stick out, get lost or change its order.
import { GAP, PAPERS, arrange } from './project/client/layout.js';
import { ok, summary } from './common.mjs';
const SHAPES = [4 / 3, 4 / 3, 4 / 3, 3 / 4, 3 / 4, 16 / 9, 9 / 16, 1, 3, 0.4, 20 / 9, 9 / 20];
let seed = 1;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(random() * list.length)];
const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);
// How high words of this length get in a box: in lines, below them the date and place.
const words = (length, line) => (width) => 12 + Math.max(1, Math.ceil(length / (width - 23))) * line + (width < 170 ? 20 : 10);
const page = (paper) => ({ width: PAPERS[paper].size[0] - 60, space: PAPERS[paper].size[1] - 76 });

const bad = new Map();
let slowest = 0;
for (let n = 0; n < 6000; n++) {
  const [paper, size, same, long] = [pick(['portrait', 'landscape']), pick(['small', 'large']), random() < 0.4 && pick(SHAPES), random() < 0.2];
  const cells = Array.from({ length: 1 + Math.floor(random() * 20) }, () => ({ shape: same || pick(SHAPES), textHeight: words(random() * (long ? 3000 : 300), pick([12.5, 16.5])) }));
  const { width, space } = page(paper);
  const [first, last] = [space - 55 - pick([0, 0, 45, 90, 300, 420]), pick([0, 0, 78])];
  const began = process.cpuUsage(); // not the time on the clock, because other tests run beside this one
  const pages = arrange(cells, { width, space, first, last }, PAPERS[paper][size]);
  const { user, system } = process.cpuUsage(began);
  slowest = Math.max(slowest, (user + system) / 1000);
  const about = JSON.stringify({ paper, size, first, last, shapes: cells.map((c) => +c.shape.toFixed(2)), pages: pages.map((rows) => rows.map((r) => [Math.round(r.height), ...r.boxes.map((b) => Math.round(b.width))])) }).slice(0, 500);
  const check = (name, fine) => { if (!fine && !bad.has(name)) bad.set(name, about); };
  const placed = pages.flat().flatMap((r) => r.boxes).map((b) => b.cell);
  check('every photo, in order', placed.length === cells.length && placed.every((cell, i) => cell === cells[i]));
  pages.forEach((rows, k) => {
    const room = (k ? space : first) - (k === pages.length - 1 ? last : 0);
    check('fits the page, above the signatures', !rows.length || total(rows, (r) => r.height + r.textHeight + GAP) - GAP <= room + 0.01);
    check('no empty page', k === 0 || rows.length > 0);
    for (const r of rows) {
      check('fits the width', total(r.boxes, (b) => b.width + GAP) - GAP <= width + 0.01);
      const [above, below] = [pages.flat()[pages.flat().indexOf(r) - 1], pages.flat().at(-1) !== r];
      check('only a shorter last row is not full', below || r.boxes.length < above?.boxes.length || total(r.boxes, (b) => b.width + GAP) - GAP > width - 0.01);
      check('no holes above', !below || total(r.boxes, (b) => b.width + GAP) - GAP > width - 0.01);
      check('boxes are wide enough', r.boxes.every((b) => b.width >= 123.9));
      check('photos fit their boxes', r.boxes.every((b) => r.height * b.cell.shape <= b.width + 0.01));
      check('words fit their boxes', r.boxes.every((b) => b.cell.textHeight(b.width) <= r.textHeight + 0.01));
      check('no tiny photos', r.height >= 109 || r.boxes.some((b) => b.cell.shape >= 2.5));
    }
  });
}
for (const name of ['every photo, in order', 'fits the page, above the signatures', 'no empty page', 'fits the width', 'only a shorter last row is not full', 'no holes above', 'boxes are wide enough', 'photos fit their boxes', 'words fit their boxes', 'no tiny photos']) ok(name, !bad.has(name), bad.get(name) ?? '');
ok('quick', slowest < 100, `${slowest.toFixed(1)} ms`);

// How some reports come out: the photos in each row, "|" between pages.
const [W, U] = [4 / 3, 3 / 4];
const rowsOf = (shapes, paper, size, head = 55, last = 0) => {
  const { width, space } = page(paper);
  return arrange(shapes.map((shape) => ({ shape, textHeight: words(80, 12.5) })), { width, space, first: space - head, last }, PAPERS[paper][size])
    .map((rows) => rows.map((r) => r.boxes.length).join('+')).join('|');
};
const mixed = [W, U, U, U, W, W, W];
for (const [name, got, wanted] of [
  ['one photo', rowsOf([W], 'portrait', 'small'), '1'],
  ['six wide photos', rowsOf(Array(6).fill(W), 'portrait', 'small'), '2+2+2'],
  ['six upright photos', rowsOf(Array(6).fill(U), 'portrait', 'small'), '3+3'],
  ['seven mixed photos on one page', rowsOf(mixed, 'portrait', 'small'), '3+2+2'],
  ['also with a summary and signatures', rowsOf(mixed, 'portrait', 'small', 110, 78), '3+3+1'],
  ['six wide photos, landscape', rowsOf(Array(6).fill(W), 'landscape', 'small'), '3+3'],
  ['large photos, one below the other', rowsOf([W, W, W, W], 'portrait', 'large'), '1+1|1+1'],
  ['large photos, landscape', rowsOf([W, W], 'landscape', 'large'), '1|1'],
]) ok(name, got === wanted, got);
summary();
