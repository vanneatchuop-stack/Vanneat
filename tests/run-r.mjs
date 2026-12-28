// Headings between the photos, and the order of the photos.
import { env, ok, pdfReader, sent, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

// So high that nothing has to scroll while a row is dragged
const { page, browser, errors, close } = await openApp({ height: 1900 });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (query) => page.textContent(query);

// The list in short: "#Roof a b" is a heading with two photos.
const rows = () => page.evaluate(() => [...document.querySelectorAll('#photos > li')].map((li) => {
  const words = li.querySelector('textarea').value;
  return li.matches('.head') ? `#${words}` : words;
}).join(' '));
const isNow = async (name, expected) => { const now = await rows(); ok(name, now === expected, now); };
const row = async (words) => page.locator('#photos > li').nth(await page.evaluate(
  (words) => [...document.querySelectorAll('#photos textarea')].findIndex((box) => box.value === words), words,
));
const part = async (words, query) => (await row(words)).locator(query);
const tap = async (words, query) => (await part(words, query)).click();
const has = async (words, query) => (await part(words, query)).isVisible();
const add = async (names) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', names.map((_, i) => (i % 2 ? 'tall.jpg' : 'wide.jpg')));
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + names.length);
  for (const [i, name] of names.entries()) await page.locator('#photos li:not(.head) textarea').nth(before + i).fill(name);
};
// Drags one row to where another one is
const drag = async (from, to) => {
  const [handle, goal] = [await (await part(from, '.handle')).boundingBox(), await (await row(to)).boundingBox()];
  const x = handle.x + handle.width / 2;
  await page.mouse.move(x, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, goal.y + goal.height / 2, { steps: 12 });
  await page.waitForTimeout(60);
  await page.mouse.up();
};
const dragAll = async (moves) => { for (const [from, to, expected] of moves) { await drag(from, to); await isNow(`${from} dragged onto ${to}`, expected); } };

await page.fill('#title', 'Groups');
await page.fill('#date', '2026-12-25');
await add(['a', 'b', 'c', 'd', 'e', 'f']);

// ---- Headings ----
ok('a heading can stand above any photo', await page.locator('#photos .title:visible').count() === 6 && await page.locator('#photos .title').first().getAttribute('aria-label') === 'Add a heading above');
await tap('c', '.title');
ok('ready to type', await page.evaluate(() => document.activeElement.closest('.head') !== null));
await page.keyboard.type('Level 2');
await page.keyboard.press('Enter');
await isNow('stands above its photo', 'a b #Level 2 c d e f');
ok('Enter closes the keyboard', await page.evaluate(() => document.activeElement === document.body));
ok('that photo needs no other one', !(await has('c', '.title')) && await has('d', '.title'));
ok('a heading is not a photo', await text('#count') === '6 / 80');
await dragAll([['Level 2', 'a', '#Level 2 a b c d e f'], ['Level 2', 'd', 'a b c d #Level 2 e f']]);
await (await part('Level 2', '.handle')).focus();
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await isNow('arrow keys move it too', 'a b #Level 2 c d e f');
await tap('Level 2', '.drop');
await isNow('× removes it', 'a b c d e f');
ok('and says so', await text('#status') === 'Heading removed.' && await page.isVisible('#undo'));
await page.click('#undo');
await isNow('Undo brings it back', 'a b #Level 2 c d e f');
await (await part('Level 2', 'textarea')).fill('Level\n2');
await isNow('a pasted line break has no place in it', 'a b #Level 2 c d e f');

// ---- The order of the photos ----
await dragAll([
  ['a', 'b', 'b a #Level 2 c d e f'],
  ['a', 'd', 'b #Level 2 c d a e f'],
  ['f', 'a', 'b #Level 2 c d f a e'],
  ['Level 2', 'b', '#Level 2 b c d f a e'],
]);
await (await part('b', '.handle')).focus();
await page.keyboard.press('ArrowDown');
await isNow('arrow keys move a photo', '#Level 2 c b d f a e');
ok('the keys stay with it', await page.evaluate(() => document.activeElement.closest('li').querySelector('textarea').value === 'b'));
await page.keyboard.press('ArrowDown');
await isNow('one more', '#Level 2 c d b f a e');
await tap('a', '.thumb');
await page.click('#remove');
await isNow('a photo is removed', '#Level 2 c d b f e');
await page.click('#undo');
await isNow('Undo brings it back', '#Level 2 c d b f a e');
await dragAll([['a', 'b', '#Level 2 c d a b f e']]);

// ---- Khmer, and after closing the app ----
await page.check('[value=km]');
ok('Khmer', eq(await page.evaluate(() => ['.title', '.drop'].map((q) => document.querySelector(`#photos ${q}`).getAttribute('aria-label'))), ['បន្ថែមចំណងជើងរងខាងលើ', 'លុបចំណងជើងរង']));
await page.check('[value=en]');
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 6);
await isNow('kept after closing', '#Level 2 c d a b f e');

// ---- In the PDF and in the list of sent reports ----
await tap('f', '.title');
await page.keyboard.type('Roof');
await tap('e', '.title'); // stays empty
await isNow('three headings', '#Level 2 c d a b #Roof f # e');
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
await send();
const reader = await pdfReader(browser);
const printed = async () => readPdf(reader, sent.filter((x) => x.buf).at(-1).buf);
const pages = await printed();
const find = (words) => pages[0].filter((i) => i.text === words)[0];
ok('on one page', pages.length === 1, pages.length);
ok('headings above their photos', find('Level 2').y > find('1').y && find('Roof').y > find('5').y && find('Roof').x === 30,
  JSON.stringify([find('Level 2'), find('1'), find('Roof'), find('5')]));
ok('two photos beside each other', find('1').y === find('2').y && find('3').y === find('4').y && find('1').x < find('2').x, JSON.stringify(['1', '2', '3', '4'].map(find)));
ok('in the same order', eq(['c', 'd', 'a', 'b', 'f', 'e'].map((words, i) => [find(words).y, find(words).x > find(String(i + 1)).x]), ['1', '2', '3', '4', '5', '6'].map((n) => [find(n).y, true])));
const details = JSON.parse((await env.dir.report((await env.dir.reports(42, [], Date.now() + 1e4, 1))[0].id)).details);
ok('saved with the report', eq(details.headings, [{ at: 0, text: 'Level 2' }, { at: 4, text: 'Roof' }, { at: 5, text: '' }]), JSON.stringify(details.headings));
const reopen = async (button) => {
  await page.locator('#open-history:visible, #done-history:visible').click();
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
  await page.locator('#reports summary').first().click();
  await page.locator(`#reports .${button}`).first().click();
  await page.waitForSelector('#form:visible');
  await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 6);
};
await reopen('edit');
await isNow('a sent report opens with its groups', '#Level 2 c d a b #Roof f # e');
await reopen('copy');
await isNow('and so does its copy', '#Level 2 c d a b #Roof f # e');
// A report from the time when two photos could be joined as before and after
const [{ id }] = await env.dir.reports(42, [], Date.now() + 1e4, 1);
const { title, number, date, author, file_id: fileId } = await env.dir.report(id);
await env.dir.saveReport({ id, userId: 42, groups: [], title, number, date, author, fileId, details: JSON.stringify({ ...details, photos: details.photos.map((photo, i) => ({ ...photo, pair: i % 2 === 0 })) }) });
await reopen('edit');
await isNow('one with joined photos opens too', '#Level 2 c d a b #Roof f # e');
await send();
ok('and they are ordinary photos then', (await printed()).flat().every(({ text: words }) => !['Before', 'After'].includes(words)) && !(await env.dir.report(id)).details.includes('pair'));
await page.click('#again');
await add(['g']);
await page.click('#restart');
ok('starting over clears all of them', await page.locator('#photos > li').count() === 0);

ok('no page errors', !errors.length, errors.join());
summary();
await close();
