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
const page = (paper) => ({ width: PAPERS[paper][0] - 60, space: PAPERS[paper][1] - 76 });

const bad = new Map();
let slowest = 0;
for (let n = 0; n < 6000; n++) {
  const [paper, perPage, same, long] = [pick(['portrait', 'landscape']), pick([2, 3, 4, 6, 8]), random() < 0.4 && pick(SHAPES), random() < 0.2];
  const cells = Array.from({ length: 1 + Math.floor(random() * 20) }, () => ({ shape: same || pick(SHAPES), textHeight: words(random() * (long ? 3000 : 300), pick([12.5, 16.5])) }));
  const { width, space } = page(paper);
  const [head, last] = [55 + pick([0, 0, 45, 90, 300, 420]), pick([0, 0, 78])];
  const first = space - head;
  const began = process.cpuUsage(); // not the time on the clock, because other tests run beside this one
  const pages = arrange(cells, { width, space, first, last }, perPage);
  const { user, system } = process.cpuUsage(began);
  slowest = Math.max(slowest, (user + system) / 1000);
  const about = JSON.stringify({ paper, perPage, first, last, shapes: cells.map((c) => +c.shape.toFixed(2)), pages: pages.map((rows) => rows.map((r) => [Math.round(r.height), ...r.boxes.map((b) => Math.round(b.width))])) }).slice(0, 500);
  const check = (name, fine) => { if (!fine && !bad.has(name)) bad.set(name, about); };
  const all = pages.flat();
  const placed = all.flatMap((r) => r.boxes).map((b) => b.cell);
  check('every photo, in order', placed.length === cells.length && placed.every((cell, i) => cell === cells[i]));
  pages.forEach((rows, k) => {
    const [count, isLast] = [total(rows, (r) => r.boxes.length), k === pages.length - 1];
    const room = (k ? space : first) - (isLast ? last : 0);
    check('fits the page, above the signatures', !rows.length || total(rows, (r) => r.height + r.textHeight + GAP) - GAP <= room + 0.01);
    check('no empty page', k === 0 || rows.length > 0);
    check('never more photos than chosen', count <= perPage);
    check('as many as chosen, unless long words leave no room', isLast || long || (!k && head > 100) || count === perPage);
    for (const r of rows) {
      const full = total(r.boxes, (b) => b.width + GAP) - GAP;
      check('fits the width', full <= width + 0.01);
      const before = Math.max(0, ...all.slice(0, all.indexOf(r)).map((other) => other.boxes.length));
      check('only a shorter last row is not full', full > width - 0.01 || (r === all.at(-1) && r.boxes.length < before));
      check('boxes are wide enough', r.boxes.every((b) => b.width >= 123.9));
      check('no tiny photos', r.height >= 89.9 || r.boxes.some((b) => b.cell.shape >= 2.2));
      for (const { cell: { shape, textHeight }, width: box, photoWidth } of r.boxes) {
        check('words beside the photo only for three on portrait paper', !photoWidth || (paper === 'portrait' && r.boxes.length === 1 && Math.min(perPage, cells.length) === 3));
        check('photos fit their boxes', photoWidth ? photoWidth / shape <= r.height + 0.01 : r.height * shape <= box + 0.01);
        check('words fit their boxes', photoWidth ? textHeight(box - photoWidth) <= r.height + 0.01 && box - photoWidth >= 159.9 : textHeight(box) <= r.textHeight + 0.01);
      }
    }
  });
}
for (const name of ['every photo, in order', 'fits the page, above the signatures', 'no empty page', 'never more photos than chosen', 'as many as chosen, unless long words leave no room', 'fits the width', 'only a shorter last row is not full', 'boxes are wide enough', 'no tiny photos', 'words beside the photo only for three on portrait paper', 'photos fit their boxes', 'words fit their boxes']) ok(name, !bad.has(name), bad.get(name) ?? '');
ok('quick', slowest < 100, `${slowest.toFixed(1)} ms`);

// How some reports come out: the photos in each row, "|" between pages, "b" for words beside the photo.
const [W, U] = [4 / 3, 3 / 4];
const lay = (shapes, paper, perPage, head = 55, last = 0) => {
  const { width, space } = page(paper);
  return arrange(shapes.map((shape) => ({ shape, textHeight: words(80, 12.5) })), { width, space, first: space - head, last }, perPage);
};
const rowsOf = (...report) => lay(...report).map((rows) => rows.map((r) => `${r.boxes.length}${r.boxes[0].photoWidth ? 'b' : ''}`).join('+')).join('|');
const wide = (n) => Array(n).fill(W);
const mixed = [W, U, U, U, W, W, W];
for (const [name, got, wanted] of [
  ['one photo', rowsOf([W], 'portrait', 6), '1'],
  ['two', rowsOf(wide(2), 'portrait', 2), '1+1'],
  ['two, landscape', rowsOf(wide(2), 'landscape', 2), '2'],
  ['three, the words beside them', rowsOf(wide(3), 'portrait', 3), '1b+1b+1b'],
  ['three, landscape', rowsOf(wide(3), 'landscape', 3), '3'],
  ['four', rowsOf(wide(4), 'portrait', 4), '2+2'],
  ['four, landscape', rowsOf(wide(4), 'landscape', 4), '2+2'],
  ['six', rowsOf(wide(6), 'portrait', 6), '2+2+2'],
  ['six upright', rowsOf(Array(6).fill(U), 'portrait', 6), '3+3'],
  ['six, landscape', rowsOf(wide(6), 'landscape', 6), '3+3'],
  ['eight', rowsOf(wide(8), 'portrait', 8), '2+2+2+2'],
  ['eight, landscape', rowsOf(wide(8), 'landscape', 8), '4+4'],
  ['one more starts a new page', [2, 3, 4, 6, 8].map((n) => rowsOf(wide(n + 1), 'landscape', n).split('|')[1]).join(), '1,1,1,1,1'],
  ['seven mixed photos with a summary and signatures', rowsOf(mixed, 'portrait', 8, 110, 78), '3+3+1'],
  ['a long summary leaves room for fewer', rowsOf(wide(8), 'portrait', 6, 300), '3+3|2'],
  ['or for none', rowsOf(wide(2), 'landscape', 6, 475), '|2'],
]) ok(name, got === wanted, got);
{
  const [first, second] = lay(wide(7), 'portrait', 6).map((rows) => rows[0].height);
  ok('a last page with one photo is not larger than the others', second <= first * 1.05, `${Math.round(first)} ${Math.round(second)}`);
  const [, [row]] = lay(wide(2), 'landscape', 6, 475);
  ok('photos after a page of words are large', row.height > 200, Math.round(row.height));
}
summary();
