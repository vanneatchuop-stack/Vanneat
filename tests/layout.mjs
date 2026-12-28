// Random reports through client/layout.js: nothing may overlap, stick out, get lost or change its order.
import { COLUMNS, PAPERS, arrange } from './project/app/client/layout.js';
import { ok, summary } from './common.mjs';
const SHAPES = [4 / 3, 4 / 3, 4 / 3, 3 / 4, 3 / 4, 16 / 9, 9 / 16, 1, 3, 0.4, 20 / 9, 9 / 20];
let seed = 1;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(random() * list.length)];
const total = (list, value) => list.reduce((sum, item) => sum + value(item), 0);
// How high words of this length get in a box: in lines, below them the date and place.
const words = (length, line) => (width) => 12 + Math.max(1, Math.ceil(length / (width - 23))) * line + (width < 170 ? 20 : 10);
// How high a heading of this length gets, with the room below it.
const heading = (length) => ({ height: (width) => 5 + Math.ceil(length / width) * 16.25 });
const GAP = 12;
const page = (paper) => ({ width: PAPERS[paper][0] - 60, space: PAPERS[paper][1] - 76 });

const bad = new Map();
const names = new Set();
let slowest = 0;
for (let n = 0; n < 20000; n++) {
  const [paper, perPage, same, long] = [pick(['portrait', 'landscape']), pick([2, 3, 4, 6, 8, 9]), random() < 0.4 && pick(SHAPES), random() < 0.2];
  // A third of the reports have headings, a third have joined photos, and some have words that are too long for a page.
  const [headings, pairs, endless] = [random() < 0.33 && pick([0.1, 0.25, 0.6]), random() < 0.33 && pick([0.1, 0.4, 1]), random() < 0.02];
  let grouped = false;
  const cells = Array.from({ length: 1 + Math.floor(random() * 40) }, () => {
    const cell = { shape: same || pick(SHAPES), textHeight: words(random() * (endless ? 60000 : long ? 3000 : 300), pick([12.5, 16.5])), joined: random() < pairs };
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
  const about = JSON.stringify({ paper, perPage, first, last, cells: cells.map((c) => `${c.heading ? '#' : ''}${+c.shape.toFixed(2)}${c.joined ? '&' : ''}`).join(' '), pages: pages.map((rows) => rows.map((r) => [Math.round(r.height), ...r.boxes.map((b) => Math.round(b.width))])) }).slice(0, 700);
  const check = (name, fine) => { names.add(name); if (!fine && !bad.has(name)) bad.set(name, about); return fine; };
  const all = pages.flat();
  const placed = all.flatMap((r) => r.boxes).map((b) => b.cell);
  check('every photo, in order', placed.length === cells.length && placed.every((cell, i) => cell === cells[i]));
  check('no empty page', pages.every((rows, k) => rows.length || k === 0 || (k === pages.length - 1 && last && endless)));
  check('never more photos than chosen', pages.every((rows) => total(rows, (r) => r.boxes.length) <= Math.max(perPage, 2)));
  const plain = !headings && !cells.some((cell, i) => cell.joined && cells[i + 1]);
  pages.forEach((rows, k) => {
    const [count, isLast] = [total(rows, (r) => r.boxes.length), k === pages.length - 1];
    const room = (k ? space : first) - (isLast ? last : 0);
    if (!endless) check('fits the page, above the signatures', total(rows, (r) => r.above + r.headingHeight + r.height + r.textHeight) <= room + 0.01);
    if (plain) check('as many as chosen, unless long words leave no room', isLast || long || endless || (!k && head > 100) || count === perPage);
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
        const next = cells[cells.indexOf(b.cell) + 1];
        const room = j ? b.x - r.boxes[j - 1].x - r.boxes[j - 1].width : b.x;
        check('the right room between the boxes', Math.abs(room - (!j || b.second ? 0 : b.cell.heading ? 24 : GAP)) < 0.01);
        check('joined photos stay beside each other', b.joined ? r.boxes[j + 1]?.second && r.boxes[j + 1].cell === next : b.second || !b.cell.joined || !next || Boolean(next.heading));
        check('only two photos are joined', !b.second || (r.boxes[j - 1].joined && !b.joined));
      });
      const full = r.boxes.at(-1).x + r.boxes.at(-1).width;
      check('fits the width', full <= width + 0.01);
      const before = Math.max(0, ...all.slice(0, all.indexOf(r)).map((other) => other.boxes.length));
      if (plain) check('only a shorter last row is not full', full > width - 0.01 || (r === all.at(-1) && r.boxes.length < before));
      check('boxes are wide enough', r.boxes.every((b) => b.width >= 123.9));
      const outer = r.height + r.textHeight; // of the boxes
      for (const { cell: { shape, textHeight }, width: box, photoWidth, joined, second } of r.boxes) {
        const height = photoWidth ? photoWidth / shape : r.height;
        check('no tiny photos', height >= 89.9 || r.boxes.some((b) => b.cell.shape >= 2.2));
        check('photos fit their boxes', photoWidth ? height <= outer + 0.01 : height * shape <= box + 0.01);
        check('words fit their boxes', photoWidth ? textHeight(box - photoWidth) <= outer + 0.01 && box - photoWidth >= 103.9 : textHeight(box) <= r.textHeight + 0.01);
        check('no words beside joined photos', !photoWidth || (!joined && !second));
      }
      if (plain && !long && !endless && !cells.some(({ shape }) => shape > 2)) {
        const number = [1, 2, 3, 4, 6, 8, 9].find((k) => k >= Math.min(perPage, cells.length));
        // Nine on a wide page can stand in two rows, five and four, to leave room for the signatures.
        const across = number === 9 && paper === 'landscape' && rows[0].boxes.length === 5 && rows.length <= 2 ? 5 : COLUMNS[paper][number];
        check('as many beside each other as the paper wants', r.boxes.length === across || (r === rows.at(-1) && r.boxes.length < across));
      }
    });
  });
}
for (const name of names) ok(name, !bad.has(name), bad.get(name) ?? '');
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
// Reports with headings "#" and joined photos "()", each photo W (wide) or U (upright)
const layGroups = (text, paper, perPage, head = 55, last = 0) => {
  const { width, space } = page(paper);
  let inGroup = false;
  const cells = [...text.matchAll(/(#?)(\(?)([WU])/g)].map(([, mark, open, letter]) => {
    const cell = { shape: letter === 'W' ? W : U, textHeight: words(80, 12.5), joined: Boolean(open) };
    if (mark) [cell.heading, inGroup] = [heading(110), true];
    else if (inGroup) cell.again = heading(180);
    return cell;
  });
  return arrange(cells, { width, space, first: space - head, last }, perPage);
};
const grouped = (...report) => layGroups(...report).map((rows) => rows.map((r) =>
  r.boxes.map((b) => (r.headings.some(({ x }) => x === b.x) ? '#' : '') + (b.joined ? '(' : b.second ? ')' : 'o')).join('')).join('+')).join('|');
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
  ['before and after', '(WW)', 'portrait', 6, '()'],
  ['three times before and after', '(WW)(WW)(WW)', 'portrait', 6, '()+()+()'],
  ['the same, landscape', '(WW)(WW)(WW)', 'landscape', 6, '()()+()'],
  ['a pair between other photos', 'WW(WW)WW', 'portrait', 6, 'oo+()+oo'],
  ['a pair never goes over two pages', 'WWW(WW)WWW', 'landscape', 4, 'oo+o|()+oo|o'],
  ['two per page', 'W(WW)W', 'portrait', 2, 'o|()|o'],
  ['the photos wait for the next page after a long summary', '#WWWW', 'landscape', 6, '|#oo+oo', 475],
  ['little room above the signatures', '#WWWW', 'landscape', 4, '#oo+oo', 55, 96],
  ['small groups stay on one page', '#WW#(WW)', 'landscape', 6, '#oo#()', 85, 96],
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
  const [[usual, pair]] = layGroups('#WW#(WW)', 'portrait', 4);
  const free = [usual, pair].map(({ height, boxes }) => boxes.at(-1).x + boxes.at(-1).width - height * W * 2);
  ok('before and after fill the width, without a gap', Math.abs(free[0] - GAP) < 0.01 && Math.abs(free[1]) < 0.01, free);
}
summary();
