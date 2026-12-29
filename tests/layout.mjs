// Random reports through client/layout.js: nothing may overlap, stick out, get lost or change its order.
import { CHOICES, COLUMNS, PAPERS, arrange } from './project/app/client/layout.js';
import { ok, summary } from './common.mjs';
const SHAPES = [4 / 3, 4 / 3, 4 / 3, 3 / 4, 3 / 4, 16 / 9, 9 / 16, 1, 3, 0.4, 20 / 9, 9 / 20];
let seed = 1;
const random = () => { // the same numbers each time, without coming round again (mulberry32)
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);
// How high words of this length get in a box: in lines, below them the date and place.
const words = (length, line) => (width) => 12 + Math.max(1, Math.ceil(length / (width - 23))) * line + (width < 170 ? 20 : 10);
// How high a heading of this length gets, with the room below it.
const heading = (length) => ({ height: (width) => 5 + Math.ceil(length / width) * 16.25 });
const GAP = 12;
const page = (paper) => ({ width: PAPERS[paper][0] - 60, space: PAPERS[paper][1] - 76 });

const REPORTS = 20000;
const bad = new Map(); // the first report that fails a check
const names = new Set();
const odd = new Map(); // for the checks on the looks: the numbers of the reports that fail them
let slowest = 0;
for (let n = 0; n < REPORTS; n++) {
  const [paper, perPage, same, long] = [pick(['portrait', 'landscape']), pick([2, 3, 4, 6, 8, 9, 12]), random() < 0.4 && pick(SHAPES), random() < 0.2];
  // A third of the reports have headings, and some have words that are too long for a page.
  const crowded = perPage === 12 && paper === 'landscape'; // three rows need nearly the whole height
  const [headings, endless] = [random() < 0.33 && pick([0.1, 0.25, 0.6]), random() < 0.02];
  let grouped = false;
  const cells = Array.from({ length: 1 + Math.floor(random() * 40) }, () => {
    const cell = { shape: same || pick(SHAPES), textHeight: words(random() * (endless ? 60000 : long ? 3000 : 300), pick([12.5, 16.5])) };
    if (random() < headings) [cell.heading, grouped] = [heading(pick([60, 200, 900])), true];
    else if (grouped) cell.again = heading(150);
    return cell;
  });
  const { width, space } = page(paper);
  const [head, last] = [55 + pick([0, 0, 45, 90, 300, 420]), pick([0, 0, 78, 96])];
  const first = space - head;
  const began = process.cpuUsage(); // not the time on the clock, because other tests run beside this one
  const pages = arrange(cells, { width, space, first, last }, perPage);
  const { user, system } = process.cpuUsage(began);
  slowest = Math.max(slowest, (user + system) / 1000);
  const about = JSON.stringify({ paper, perPage, first, last, cells: cells.map((c) => `${c.heading ? '#' : ''}${+c.shape.toFixed(2)}`).join(' '), pages: pages.map((rows) => rows.map((r) => [Math.round(r.height), ...r.boxes.map((b) => Math.round(b.width))])) }).slice(0, 700);
  const check = (name, fine) => { names.add(name); if (!fine && !bad.has(name)) bad.set(name, about); return fine; };
  // Very long captions, a long summary and signatures can leave no better way.
  const looks = (name, fine) => { if (!odd.has(name)) odd.set(name, new Set()); if (!fine) odd.get(name).add(n); };
  const all = pages.flat();
  const placed = all.flatMap((r) => r.boxes).map((b) => b.cell);
  check('every photo, in order', placed.length === cells.length && placed.every((cell, i) => cell === cells[i]));
  looks('no empty page', pages.every((rows, k) => rows.length || k === 0 || (k === pages.length - 1 && last && endless)));
  check('never more photos than chosen', pages.every((rows) => total(rows, (r) => r.boxes.length) <= perPage));
  pages.forEach((rows, k) => {
    const [count, isLast] = [total(rows, (r) => r.boxes.length), k === pages.length - 1];
    const room = (k ? space : first) - (isLast ? last : 0);
    if (!endless) check('fits the page, above the signatures', total(rows, (r) => r.above + r.headingHeight + r.height + r.textHeight) <= room + 0.01);
    if (!headings) looks('as many as chosen, unless long words leave no room', isLast || long || endless || (!k && head > (crowded ? 0 : 100)) || count === perPage);
    rows.forEach((r, i) => {
      // Which boxes have a heading above them, and which should
      const got = r.boxes.map((b) => r.headings.find(({ x }) => x === b.x)?.heading);
      check('a heading stands above its first photo, and again on a new page', got.every((h, j) => h === (r.boxes[j].cell.heading ?? (i || j ? undefined : r.boxes[j].cell.again))) && got.filter(Boolean).length === r.headings.length);
      check('headings fit above the photos', r.headings.every(({ heading: h, x, width: w }, j) => h.height(w) <= r.headingHeight && w >= 123.9 && x + w <= (r.headings[j + 1]?.x ?? width + 24) - 24 + 0.01));
      const starts = [...got.keys()].filter((j) => got[j]);
      check('groups only share a row if they are whole', starts.length < 2 || (starts[0] === 0 && starts.every((_, n) => {
        const end = starts[n + 1] ?? r.boxes.length;
        const next = cells[cells.indexOf(r.boxes[end - 1].cell) + 1];
        return !next || next.heading || (end === r.boxes.length && i === rows.length - 1);
      })));
      check('room above each row but the first', i ? r.above === (r.headings.length ? 20 : GAP) : r.above === 0);
      r.boxes.forEach((b, j) => {
        const room = j ? b.x - r.boxes[j - 1].x - r.boxes[j - 1].width : b.x;
        check('the right room between the boxes', Math.abs(room - (!j ? 0 : b.cell.heading ? 24 : GAP)) < 0.01);
      });
      const full = r.boxes.at(-1).x + r.boxes.at(-1).width;
      check('fits the width', full <= width + 0.01);
      const before = Math.max(0, ...all.slice(0, all.indexOf(r)).map((other) => other.boxes.length));
      if (!headings) looks('only a shorter last row is not full', full > width - 0.01 || (r === all.at(-1) && r.boxes.length < before));
      check('boxes are wide enough', r.boxes.every((b) => b.width >= 123.9));
      const outer = r.height + r.textHeight; // of the boxes
      for (const { cell: { shape, textHeight }, width: box, photoWidth } of r.boxes) {
        const height = photoWidth ? photoWidth / shape : r.height;
        (long || endless ? looks : check)(`no tiny photos${long || endless ? ', also with long words' : ''}`, height >= (long || endless ? 89.9 : 75) || r.boxes.some((b) => b.cell.shape >= 2.2));
        check('photos fit their boxes', photoWidth ? height <= outer + 0.01 : height * shape <= box + 0.01);
        check('words fit their boxes', photoWidth ? textHeight(box - photoWidth) <= outer + 0.01 && box - photoWidth >= 103.9 : textHeight(box) <= r.textHeight + 0.01);
      }
      if (!headings && !long && !endless && !cells.some(({ shape }) => shape > 2)) {
        const number = [1, 2, 3, 4, 6, 8, 9, 12].find((k) => k >= Math.min(perPage, cells.length));
        // Nine on a wide page can stand in two rows, five and four, to leave room for the signatures.
        const across = number === 9 && paper === 'landscape' && rows[0].boxes.length === 5 && rows.length <= 2 ? 5 : COLUMNS[paper][number];
        // On a last page like that, three with their words beside them are larger than four.
        const beside = crowded && isLast && last && rows[0].boxes.length === 3 && rows[0].boxes.every((b) => b.photoWidth);
        check('as many beside each other as the paper wants', beside || r.boxes.length === across || (r === rows.at(-1) && r.boxes.length < across));
      }
    });
  });
}
for (const name of names) ok(name, !bad.has(name), bad.get(name) ?? '');
for (const [name, reports] of odd) ok(`nearly always: ${name}`, reports.size <= REPORTS / 200, `${reports.size} of ${REPORTS}`);
ok('quick', slowest < 100, `${slowest.toFixed(1)} ms`);

// How some reports come out: the photos in each row, "|" between pages, "b" for words beside the photo.
const [W, U] = [4 / 3, 3 / 4];
const lay = (shapes, paper, perPage, head = 55, last = 0) => {
  const { width, space } = page(paper);
  return arrange(shapes.map((shape) => ({ shape, textHeight: words(80, 12.5) })), { width, space, first: space - head, last }, perPage);
};
const rowsOf = (...report) => lay(...report).map((rows) => rows.map((r) => `${r.boxes.length}${r.boxes[0].photoWidth ? 'b' : ''}`).join('+')).join('|');
const wide = (n) => Array(n).fill(W);
const wordsOf = (...report) => lay(...report).flat().flatMap((row) => row.boxes.map(({ photoWidth }) => (photoWidth ? 'beside' : 'below'))).join(' ');
const mixed = [W, U, U, U, W, W, W];
for (const [name, got, wanted] of [
  ['one photo', rowsOf([W], 'portrait', 6), '1'],
  ['two', rowsOf(wide(2), 'portrait', 2), '1+1'],
  ['two, landscape', rowsOf(wide(2), 'landscape', 2), '2'],
  ['three, the words beside them', rowsOf(wide(3), 'portrait', 3), '1b+1b+1b'],
  ['three, landscape', rowsOf(wide(3), 'landscape', 3), '3'],
  ['four', rowsOf(wide(4), 'portrait', 4), '2+2'],
  ['four, landscape, the words beside them', rowsOf(wide(4), 'landscape', 4), '2b+2b'],
  ['six', rowsOf(wide(6), 'portrait', 6), '2+2+2'],
  ['two upright', rowsOf([U, U], 'portrait', 2), '1b+1b'],
  ['four upright', rowsOf(Array(4).fill(U), 'portrait', 4), '2+2'],
  ['six upright', rowsOf(Array(6).fill(U), 'portrait', 6), '2b+2b+2b'],
  ['six upright, landscape', rowsOf(Array(6).fill(U), 'landscape', 6), '3b+3b'],
  ['six, landscape', rowsOf(wide(6), 'landscape', 6), '3+3'],
  ['eight', rowsOf(wide(8), 'portrait', 8), '2+2+2+2'],
  ['eight, landscape', rowsOf(wide(8), 'landscape', 8), '4+4'],
  ['nine', rowsOf(wide(9), 'portrait', 9), '3+3+3'],
  ['nine, above the signatures', rowsOf(wide(9), 'portrait', 9, 55, 96), '3+3+3'],
  ['nine, landscape', rowsOf(wide(9), 'landscape', 9), '3+3+3'],
  ['nine, landscape, above the signatures', rowsOf(wide(9), 'landscape', 9, 55, 96), '5+4'],
  ['nine upright', rowsOf(Array(9).fill(U), 'portrait', 9), '3+3+3'],
  ['nine upright, landscape, above the signatures', rowsOf(Array(9).fill(U), 'landscape', 9, 55, 96), '5+4'],
  ['twelve', rowsOf(wide(12), 'portrait', 12), '3+3+3+3'],
  ['twelve, above the signatures', rowsOf(wide(12), 'portrait', 12, 55, 96), '3+3+3+3'],
  ['twelve, landscape', rowsOf(wide(12), 'landscape', 12), '4+4+4'],
  ['twelve, landscape, above the signatures', rowsOf(wide(12), 'landscape', 12, 55, 96), '4+4|4'],
  ['twelve upright', rowsOf(Array(12).fill(U), 'portrait', 12), '3+3+3+3'],
  ['thirty on pages for twelve', rowsOf(wide(30), 'portrait', 12), '3+3+3+3|3+3+3+3|3+3'],
  ['ten on a page for twelve', rowsOf(wide(10), 'portrait', 12), '3+3+3+1'],
  ['twenty on pages for nine', rowsOf(wide(20), 'portrait', 9), '3+3+3|3+3+3|2'],
  ['five on a page for six', rowsOf(wide(5), 'landscape', 6), '3+2'],
  ['five upright, above the signatures', rowsOf(Array(5).fill(U), 'landscape', 6, 55, 96), '3b+2b'],
  ['one more starts a new page', [2, 3, 4, 6, 8, 9].map((n) => rowsOf(wide(n + 1), 'landscape', n).split('|')[1]).join(), '1,1,1b,1,1,1'],
  ['seven mixed photos with a summary and signatures', rowsOf(mixed, 'portrait', 8, 110, 78), '2+2b+2+1'],
  ['a long summary leaves room for fewer', rowsOf(wide(8), 'portrait', 6, 300), '2+2|2+2'],
  ['or for none', rowsOf(wide(2), 'landscape', 6, 475), '|2'],
  ['wide photos look alike', wordsOf([1.5, 1.5, 1.25, 1.5], 'landscape', 4), 'below below below below'],
  ['also with the words beside them', wordsOf([1.5, 1.25, 1.78], 'portrait', 3), 'beside beside beside'],
  ['upright ones have their own way', wordsOf([1.5, U, U, 1.5], 'landscape', 4), 'below beside beside below'],
]) ok(name, got === wanted, got);
// Reports with headings "#", each photo W (wide) or U (upright)
const layGroups = (text, paper, perPage, head = 55, last = 0) => {
  const { width, space } = page(paper);
  let inGroup = false;
  const cells = [...text.matchAll(/(#?)([WU])/g)].map(([, mark, letter]) => {
    const cell = { shape: letter === 'W' ? W : U, textHeight: words(80, 12.5) };
    if (mark) [cell.heading, inGroup] = [heading(110), true];
    else if (inGroup) cell.again = heading(180);
    return cell;
  });
  return arrange(cells, { width, space, first: space - head, last }, perPage);
};
const grouped = (...report) => layGroups(...report).map((rows) => rows.map((r) =>
  r.boxes.map((b) => (r.headings.some(({ x }) => x === b.x) ? '#' : '') + 'o').join('')).join('+')).join('|');
for (const [name, text, paper, perPage, wanted, ...rest] of [
  ['a group on each page', '#WWWW#WWWW#WWWW', 'portrait', 4, '#oo+oo|#oo+oo|#oo+oo'],
  ['two small groups share a page', '#WW#WW', 'portrait', 6, '#oo+#oo'],
  ['the same, landscape', '#WW#WW', 'landscape', 6, '#oo+#oo'],
  ['small groups stand side by side', '#WW#WW#WW#WW', 'landscape', 8, '#oo#oo+#oo#oo'],
  ['also with one more in a row than usual', '#WW#WW#WW', 'landscape', 6, '#oo#oo+#oo'],
  ['but not if the photos get smaller', '#WWWWWW', 'landscape', 6, '#ooo+ooo'],
  ['a heading for every photo', '#W#W#W#W#W#W', 'landscape', 6, '#o#o#o+#o#o#o'],
  ['the same on portrait paper', '#W#W#W#W#W#W', 'portrait', 6, '#o#o+#o#o+#o#o'],
  ['not beside a group that goes on', '#W#WWWWW', 'landscape', 6, '#o|#ooo+oo'],
  ['a long group goes on under its heading', '#WWWWWWWWW', 'portrait', 6, '#oo+oo+oo|#oo+o'],
  ['a group stays together, also after photos without a heading', 'WW#WWWWWW', 'landscape', 6, 'oo|#ooo+ooo'],
  ['the photos wait for the next page after a long summary', '#WWWW', 'landscape', 6, '|#oo+oo', 475],
  ['little room above the signatures', '#WWWW', 'landscape', 4, '#oo+oo', 55, 96],
  ['small groups stay on one page', '#WW#WW', 'landscape', 6, '#oo+#oo', 85, 96],
  ['also if one has a single photo', '#WWW#W', 'landscape', 6, '#ooo#o', 85, 96],
  ['the same on portrait paper', '#WWW#W', 'portrait', 6, '#oo+o+#o', 85, 96],
  ['no photo is left alone by its group', '#W#WWWWW', 'portrait', 6, '#o|#oo+oo+o', 85, 96],
  ['full pages inside a long group', '#WWWWWWWWW#WWW', 'portrait', 6, '#oo+oo+oo|#oo+o|#oo+o', 85, 96],
]) { const got = grouped(text, paper, perPage, ...rest); ok(name, got === wanted, got); }
{
  const [first, second] = lay(wide(7), 'portrait', 6).map((rows) => rows[0].height);
  ok('a last page with one photo is not larger than the others', second <= first * 1.05, `${Math.round(first)} ${Math.round(second)}`);
  const [, [row]] = lay(wide(2), 'landscape', 6, 475);
  ok('photos after a page of words are large', row.height > 200, Math.round(row.height));
  const [[only]] = lay(wide(6), 'landscape', 2, 300);
  ok('a single photo below a long summary has the whole width', only.boxes.length === 1 && Math.abs(only.boxes[0].width - page('landscape').width) < 0.01, only.boxes.map((b) => Math.round(b.width)));
}
// Each number to choose from makes wide photos larger than the next one, or uses the page better.
for (const [paper, numbers] of Object.entries(CHOICES)) {
  const [{ width, space }, found] = [page(paper), []];
  for (const n of numbers) {
    const [rows] = lay(wide(n), paper, n);
    const { cell, photoWidth } = rows[0].boxes[0];
    found.push({ n, high: photoWidth ? photoWidth / cell.shape : rows[0].height, used: total(rows, (r) => r.above + r.height + r.textHeight) / (space - 55), width });
  }
  ok(`${paper}: all of them fit on one page`, numbers.every((n) => lay(wide(n), paper, n).length === 1));
  ok(`${paper}: photos never get larger with more of them`, found.every(({ high }, i) => !i || high <= found[i - 1].high + 0.01), JSON.stringify(found.map(({ n, high }) => [n, Math.round(high)])));
}
summary();
