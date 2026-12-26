// Headings between the photos, and two photos that belong together as before and after.
import { env, ok, pdfReader, sent, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

// So high that nothing has to scroll while a row is dragged
const { page, browser, errors, close } = await openApp({ height: 1900 });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (query) => page.textContent(query);

// The list in short: "#Roof a( b) c" is a heading, a and b as before and after, and c.
const rows = () => page.evaluate(() => [...document.querySelectorAll('#photos > li')].map((li) => {
  const words = li.querySelector('textarea').value;
  if (li.matches('.head')) return `#${words}`;
  return words + (li.matches('.before') ? '(' : li.matches('.after') ? ')' : '');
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
ok('a heading is not a photo', await text('#count') === '6 / 40');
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

// ---- Before and after ----
ok('two photos can be joined, but not over a heading or after the end', !(await has('b', '.join')) && !(await has('f', '.join')) && await has('a', '.join') && await has('e', '.join'));
await tap('a', '.join');
await isNow('joined', 'a( b) #Level 2 c d e f');
const pressed = async (words) => (await part(words, '.join')).getAttribute('aria-pressed');
ok('both buttons show it', eq([await pressed('a'), await pressed('b'), await pressed('c')], ['true', 'true', 'false']));
ok('named on the photos', eq([await (await part('a', '.side')).textContent(), await (await part('b', '.side')).textContent()], ['Before', 'After']) && !(await has('c', '.side')));
ok('no heading between them', !(await has('b', '.title')) && await has('a', '.title'));
await tap('c', '.join');
await isNow('a second pair', 'a( b) #Level 2 c( d) e f');
await dragAll([
  ['a', 'b', 'b( a) #Level 2 c( d) e f'], // changes sides
  ['a', 'd', '#Level 2 c( d) b( a) e f'], // the other one follows
  ['f', 'a', '#Level 2 c( d) f b( a) e'], // nothing stays between them
  ['f', 'b', '#Level 2 c( d) b( a) f e'],
  ['c', 'b', '#Level 2 b( a) c( d) f e'], // nor another pair
  ['Level 2', 'd', 'b( a) c( d) #Level 2 f e'],
  ['Level 2', 'a', '#Level 2 b( a) c( d) f e'], // nor a heading
]);
await (await part('b', '.handle')).focus();
await page.keyboard.press('ArrowDown');
await isNow('arrow keys: changes sides', '#Level 2 a( b) c( d) f e');
await page.keyboard.press('ArrowDown');
await isNow('and passes the next pair', '#Level 2 c( d) a( b) f e');
ok('the keys stay with the same photo', await page.evaluate(() => document.activeElement.closest('li').querySelector('textarea').value === 'b'));
await tap('b', '.join');
await isNow('a tap on either one separates them', '#Level 2 c( d) a b f e');
ok('a photo before a pair has nobody to join', await has('b', '.join') && await has('a', '.join'));
await tap('b', '.join');
ok('nor has one just before', !(await has('a', '.join')));
await tap('b', '.join');
await tap('a', '.join');

// ---- On the large photo, and removing one of them ----
const side = async () => (await page.isVisible('#sheet-side') ? text('#sheet-side') : '');
await tap('a', '.thumb');
const sides = [await side()];
for (const button of ['#next', '#next']) { await page.click(button); sides.push(await side()); }
ok('named on the large photo as well', eq(sides, ['Before', 'After', '']), sides.join());
await page.click('#previous');
await page.click('#previous');
await page.click('#remove');
await isNow('without it, the other one is alone', '#Level 2 c( d) b f e');
await page.click('#undo');
await isNow('Undo joins them again', '#Level 2 c( d) a( b) f e');

// ---- Khmer, and after closing the app ----
await page.check('[value=km]');
ok('Khmer', eq([await (await part('a', '.side')).textContent(), await (await part('b', '.side')).textContent()], ['មុន', 'ក្រោយ'])
  && eq(await page.evaluate(() => ['.join', '.title', '.drop'].map((q) => document.querySelector(`#photos ${q}`).getAttribute('aria-label'))), ['មុន និងក្រោយ ជាមួយរូបថតបន្ទាប់', 'បន្ថែមចំណងជើងរងខាងលើ', 'លុបចំណងជើងរង']));
await page.check('[value=en]');
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 6);
await isNow('kept after closing', '#Level 2 c( d) a( b) f e');

// ---- In the PDF and in the list of sent reports ----
await tap('f', '.title');
await page.keyboard.type('Roof');
await tap('e', '.title'); // stays empty
await isNow('three headings', '#Level 2 c( d) a( b) #Roof f # e');
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
await send();
const reader = await pdfReader(browser);
const printed = async () => readPdf(reader, sent.filter((x) => x.buf).at(-1).buf);
const pages = await printed();
const find = (words) => pages[0].filter((i) => i.text === words)[0];
ok('on one page', pages.length === 1, pages.length);
ok('headings above their photos', find('Level 2').y > find('1').y && find('Roof').y > find('5').y && find('Roof').x === find('5').x - 6, JSON.stringify([find('Level 2'), find('1'), find('Roof'), find('5')]));
ok('photos of a pair beside each other', find('1').y === find('2').y && find('3').y === find('4').y && find('1').x < find('2').x, JSON.stringify(['1', '2', '3', '4'].map(find)));
ok('in the same order', eq(['c', 'd', 'a', 'b', 'f', 'e'].map((words, i) => [find(words).y, find(words).x > find(String(i + 1)).x]), ['1', '2', '3', '4', '5', '6'].map((n) => [find(n).y, true])));
const details = JSON.parse((await env.dir.report((await env.dir.reports(42, [], Date.now() + 1e4, 1))[0].id)).details);
ok('saved with the report', eq(details.headings, [{ at: 0, text: 'Level 2' }, { at: 4, text: 'Roof' }, { at: 5, text: '' }]) && eq(details.photos.map(({ pair }) => pair), [true, false, true, false, false, false]), JSON.stringify(details.headings));
const reopen = async (button) => {
  await page.locator('#open-history:visible, #done-history:visible').click();
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
  await page.locator('#reports summary').first().click();
  await page.locator(`#reports .${button}`).first().click();
  await page.waitForSelector('#form:visible');
  await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 6);
};
await reopen('edit');
await isNow('a sent report opens with its groups', '#Level 2 c( d) a( b) #Roof f # e');
await reopen('copy');
await isNow('and so does its copy', '#Level 2 c( d) a( b) #Roof f # e');
await page.click('#restart');
ok('starting over clears all of them', await page.locator('#photos > li').count() === 0);

ok('no page errors', !errors.length, errors.join());
summary();
await close();
