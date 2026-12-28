// Several photos at once: one caption, one heading, turned, or removed
import { ok, pdfReader, sent, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const { page, browser, errors, close } = await openApp();

// The list as someone reads it: the captions of the photos, and the headings with a # before them
const rows = () => page.evaluate(() => [...document.querySelectorAll('#photos > li')].map((row) => (row.photo ? '' : '#') + row.querySelector('textarea').value).join(' '));
const status = () => page.textContent('#several-status');
const message = () => page.textContent('#status');
const choosing = () => page.locator('#several').isVisible();
const box = (i) => page.locator('#photos .tick-off input').nth(i); // counts the headings too
const tick = async (...rows) => { for (const i of rows) await box(i).click(); };
const ticked = () => page.evaluate(() => [...document.querySelectorAll('#photos .tick-off input')].map((box) => (box.indeterminate ? '-' : box.checked ? 'x' : '.')).join(''));
const finished = () => page.waitForSelector('#several', { state: 'hidden' });
const start = async (...rows) => { await page.click('#select'); await tick(...rows); };
const add = async (...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
};

// ---- To choose them ----
await add('wide.jpg');
ok('one photo needs no choosing', !(await page.locator('#select').isVisible()));
await add('tall.jpg', 'plain.jpg', 'dated.jpg', 'wide.jpg', 'tall.jpg');
for (const [i, letter] of [...'abcdef'].entries()) await page.locator('#photos textarea').nth(i).fill(letter);
ok('a phone has no button for the full screen', !(await page.locator('#full-screen').isVisible()));
await page.click('#select');
ok('the buttons for them take the place of the main button', (await choosing()) && !(await page.locator('#submit').isVisible()) && (await status()) === 'Tap the photos you want to change.', await status());
ok('nothing else in the list can be tapped', await page.evaluate(() => [...document.querySelectorAll('#photos > li > *')].every((part) => part.inert === !part.matches('.tick-off'))));
ok('and nothing can be changed without a photo', await page.evaluate(() => [...document.querySelectorAll('#several .steps button')].map((button) => button.disabled).join()) === 'false,true,true,true,true');
await tick(0, 2);
ok('two photos', (await status()) === '2 photos chosen' && (await ticked()) === 'x.x...', await status());
await tick(2);
ok('one again', (await status()) === '1 photo chosen');
await page.click('#several-all');
ok('all', (await ticked()) === 'xxxxxx' && (await page.getAttribute('#several-all', 'aria-pressed')) === 'true');
await page.click('#several-all');
ok('none', (await ticked()) === '......');
await box(1).click();
await box(4).click({ modifiers: ['Shift'] });
ok('from one to another with the Shift key', (await ticked()) === '.xxxx.', await ticked());

// ---- One caption ----
await page.click('#several-caption');
ok('they had different ones', (await page.locator('#phrases-note').isVisible()) && (await page.inputValue('#phrases-text')) === '' && (await page.textContent('#phrases-photo')) === '4 photos chosen');
await page.click('#phrases-close');
ok('closed again, nothing changes', (await choosing()) && (await rows()) === 'a b c d e f');
await page.click('#several-caption');
await page.fill('#phrases-text', 'Wall');
ok('typed', (await rows()) === 'a Wall Wall Wall Wall f', await rows());
await page.fill('#phrases-text', '');
ok('and cleared, they have their own again', (await rows()) === 'a b c d e f', await rows());
await page.locator('#phrases .phrase > button:first-child', { hasText: /^Meeting$/ }).click();
await page.click('#phrases-close');
await finished();
ok('a quick caption', !(await choosing()) && (await rows()) === 'a Meeting Meeting Meeting Meeting f' && (await message()) === '4 photos have the new caption.', await message());
await start(1, 2);
await page.click('#several-caption');
ok('the same caption is shown', !(await page.locator('#phrases-note').isVisible()) && (await page.inputValue('#phrases-text')) === 'Meeting');
await page.click('#phrases-close');
await page.click('#several-done');
await start(1);
await page.click('#several-caption');
ok('one photo has its number', (await page.textContent('#phrases-photo')) === 'Photo 2');
await page.fill('#phrases-text', 'b');
await page.click('#phrases-close');
await finished();
ok('undone', (await message()) === '1 photo has the new caption.' && (await page.click('#undo'), await rows()) === 'a Meeting Meeting Meeting Meeting f', await rows());
for (const [i, letter] of [...'abcdef'].entries()) await page.locator('#photos textarea').nth(i).fill(letter);

// ---- One heading ----
const heading = async (text) => { await page.click('#several-heading'); await page.fill('#under-text', text); await page.click('#under-form button'); };
await start(1, 3);
await heading('  Level   3 ');
ok('a new heading, at the end', (await rows()) === 'a c e f #Level 3 b d' && (await message()).includes('“Level 3”'), `${await rows()} | ${await message()}`);
await page.click('#undo');
ok('undone', (await rows()) === 'a b c d e f', await rows());
await start(1, 3);
await heading('Level 3');
await start(0, 5);
await page.click('#several-heading');
ok('the headings that are there', eq(await page.locator('#under-list button').allTextContents(), ['Level 3']));
await page.locator('#under-list button').click();
ok('below the photos that it has', (await rows()) === 'c e f #Level 3 b d a', await rows());
await page.click('#select');
await box(3).click();
ok('the box of a heading ticks its photos', (await ticked()) === '...xxxx' && (await status()) === '3 photos chosen', await ticked());
await tick(5);
ok('without one of them', (await ticked()) === '...-x.x', await ticked());
await tick(5);
await heading('Roof');
ok('a heading without photos goes', (await rows()) === 'c e f #Roof b d a', await rows());
await page.click('#undo');
ok('and comes back', (await rows()) === 'c e f #Level 3 b d a', await rows());
await page.locator('#photos .join').first().click(); // c and e are before and after
await start(1);
await heading('Pair');
ok('a pair stays together', (await rows()) === 'f #Level 3 b d a #Pair c e' && await page.evaluate(() => { const [c, e] = [...document.querySelectorAll('#photos > li')].slice(-2); return c.partner === e && e.partner === c; }), await rows());

// ---- Turned ----
const sizes = () => page.evaluate(() => Promise.all([...document.querySelectorAll('.thumb img')].map(async (img) => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; })));
const before = await sizes();
await page.evaluate(() => { document.querySelector('#photos > li').photo.marks = [{ tool: 'arrow', color: 'red', points: [100, 100, 300, 100] }]; });
await start(0, 2);
await page.click('#several-turn');
await page.waitForFunction(() => !document.querySelector('#form').inert && document.querySelector('#several-status').textContent === '2 photos chosen');
const after = await sizes();
ok('two are turned, and can be turned again', (await choosing()) && after.every(([w, h], i) => eq(i < 2 ? [h, w] : [w, h], before[i])), JSON.stringify([before, after]));
const [x1, y1, x2, y2] = await page.evaluate(() => document.querySelector('#photos > li').photo.marks[0].points);
ok('with what was drawn on them', Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) > 100, [x1, y1, x2, y2].join());

// ---- Removed ----
await page.click('#several-remove');
ok('two are gone', !(await choosing()) && (await rows()) === '#Level 3 d a #Pair c e' && (await message()) === '2 photos removed.', `${await rows()} | ${await message()}`);
await page.click('#undo');
ok('and back', (await rows()) === 'f #Level 3 b d a #Pair c e', await rows());
await start(0);
ok('the back button is there', await page.evaluate(() => window.backShown));
await page.evaluate(() => window.back_());
ok('and ends it', !(await choosing()) && !(await page.evaluate(() => window.backShown)) && (await page.locator('#submit').isVisible()));

// ---- Kept, and in the report ----
await page.fill('#title', 'Several');
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 6);
ok('the phone has kept it', (await rows()) === 'f #Level 3 b d a #Pair c e', await rows());
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
const pages = await readPdf(await pdfReader(browser), sent.findLast((m) => m.method === 'sendDocument').buf);
const words = pages.flat().map(({ text }) => text).filter((text) => /^([a-f]|Level 3|Pair)$/.test(text));
ok('the report has them in this order', words.join(' ') === 'f Level 3 b d a Pair c e', words.join(' '));
ok('no errors', !errors.length, errors.join());
await close();
summary();
