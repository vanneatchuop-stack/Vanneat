// A plan with the numbers of the photos: putting them there with a finger, and how the PDF shows it.
import { ok, pdfReader, sent, summary } from './common.mjs';
import { compare, drawn, largestOn, openApp, planPage, pointsIn, readPdf, shots } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, by = 0.004) => a?.length === b.length && a.every((value, i) => Math.abs(value - b[i]) < by);
const app = await openApp();
const { page, browser, errors, close } = app;
const text = (query) => page.textContent(query);
const wait = (ms) => page.waitForTimeout(ms);
const add = async (...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
};
const caption = (i, words) => page.locator('#photos li:not(.head) textarea').nth(i).fill(words);

// ---- The plan page ----
const isOpen = () => page.evaluate(() => document.querySelector('#plan').open);
const { plan, at, open, tap, points, kept } = planPage(page);
const back = () => page.evaluate(() => window.back_());
const current = () => text('#plan-photo .number');
const placed = () => page.locator('#plan-photos .placed').count();
const cdp = await page.context().newCDPSession(page);
const touch = async (type, ...places) => {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: places.map(([x, y], id) => ({ x: Math.round(x), y: Math.round(y), id })) });
  await wait(20);
};
// One or two fingers from some places to others, in ten steps
async function move(from, to) {
  await touch('touchStart', ...from.slice(0, 1));
  if (from.length > 1) await touch('touchStart', ...from);
  for (let i = 1; i <= 10; i++) await touch('touchMove', ...from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / 10, y + ((to[n][1] - y) * i) / 10]));
  await touch('touchEnd');
}

ok('without a plan there is only a line in the options', await text('#plan-note') === 'Choose or take a photo of the plan.' && await page.isHidden('#place-photos') && await page.isHidden('#open-plan'));
await page.fill('#title', 'Level 3');
await page.fill('#project', 'Tower');
await page.setInputFiles('#plan-file', 'plan.png');
await page.waitForSelector('#open-plan:visible');
ok('a plan before the photos', !(await isOpen()) && await page.isHidden('#place-photos') && await page.isHidden('#add-plan') && (await text('#plan-note')).startsWith('Add photos first'), await text('#plan-note'));
ok('the closed options name it', (await text('#more .line')).split('  |  ').includes('Plan'), await text('#more .line'));
await page.click('#open-plan');
await page.waitForSelector('#plan[open]');
await tap(0.5, 0.5);
ok('and there is nothing to put on it yet', await page.isVisible('#plan-empty') && await page.isHidden('#plan-photo') && eq(await points(), {}));
await page.click('#plan-done');
await add('wide.jpg', 'tall.jpg', 'plain.jpg', 'dated.jpg');
for (const [i, words] of ['Columns', 'Brickwork', 'Stairs', 'Windows'].entries()) await caption(i, words);
ok('a button beside the photos says how many are not on it', await text('#place-photos b') === '4' && await text('#plan-note') === '0 of 4 photos on the plan', await text('#plan-note'));

await open();
ok('starts with the first one', await current() === '1' && await text('#plan-photo .name') === 'Columns' && await text('#plan-photo small') === 'Tap the plan where you took it.' && await page.isHidden('#off-plan'));
const whole = await plan();
await tap(0.3, 0.6);
ok('a tap puts it there, and the next one comes', near((await points())['1'], [0.3, 0.6]) && await current() === '2' && await placed() === 1, JSON.stringify(await points()));
await page.touchscreen.tap(...(await at(0.3, 0.6)).map((value) => value + 9));
await wait(30);
ok('a tap on a number is the same place', eq(Object.keys(await points()), ['1–2']) && near((await points())['1–2'], [0.3, 0.6]) && await current() === '3', JSON.stringify(await points()));
await tap(0.7, 0.3);
await page.touchscreen.tap(whole.x + 20, whole.y - 40);
await wait(30);
ok('a tap beside the plan does nothing', await placed() === 3 && await current() === '4');
await tap(0.3, 0.6);
ok('numbers that do not follow each other', eq(Object.keys(await points()).sort(), ['1–2, 4', '3']) && await current() === '4' && await text('#plan-photo small') === 'Tap another place to move it.', Object.keys(await points()).join(' / '));
await page.locator('#plan-photos label').nth(1).click();
ok('the row below chooses a photo', await current() === '2' && await page.isVisible('#off-plan'));
await page.click('#off-plan');
ok('and it can be taken off', eq(Object.keys(await points()).sort(), ['1, 4', '3']) && await placed() === 3 && await page.isHidden('#off-plan'), Object.keys(await points()).join(' / '));
await tap(0.55, 0.75);
ok('to another place', near((await points())['2'], [0.55, 0.75]) && await placed() === 4);
await tap(0.7, 0.3);
ok('now a tap on a number chooses its photo', await current() === '3' && near((await points())['3'], [0.7, 0.3]));
await tap(0.3, 0.6);
const first = await current();
await tap(0.3, 0.6);
ok('one after the other, if there are several', first === '1' && await current() === '4', `${first} ${await current()}`);
await tap(0.15, 0.3);
ok('a tap somewhere else moves it', near((await points())['4'], [0.15, 0.3]) && near((await points())['1'], [0.3, 0.6]) && await current() === '4');

let before = (await kept()).spots;
const start = await at(0.7, 0.3);
await move([[start[0] + 6, start[1] - 4]], [[start[0] + 46, start[1] + 56]]);
let box = await plan();
ok('a number can be dragged', near((await points())['3'], [0.7 + 40 / box.width, 0.3 + 60 / box.height], 0.02) && await current() === '3', JSON.stringify((await points())['3']));
let now = (await kept()).spots;
ok('and only that one has moved', !eq(now[2], before[2]) && eq([now[0], now[1], now[3]], [before[0], before[1], before[3]]) && near(now[2], (await points())['3']), JSON.stringify(now));
await move([await at(0.95, 0.5)], [[380, 300]]);
ok('a finger beside the numbers changes nothing', eq((await kept()).spots, now) && eq(await plan(), whole));

// Two fingers make the plan larger, around the place between them
const middle = await at(0.4, 0.5);
await move([[middle[0] - 30, middle[1]], [middle[0] + 30, middle[1]]], [[middle[0] - 90, middle[1]], [middle[0] + 90, middle[1]]]);
box = await plan();
const under = [(middle[0] - box.x) / box.width, (middle[1] - box.y) / box.height];
ok('two fingers make it larger', Math.abs(box.width / whole.width - 3) < 0.1 && near(under, [0.4, 0.5], 0.03), `${(box.width / whole.width).toFixed(2)} ${under}`);
ok('without moving a photo', eq((await kept()).spots, now) && near((await points())['1'], now[0]));
await move([[200, 500]], [[260, 540]]);
const moved = await plan();
ok('one finger moves it', Math.abs(moved.x - box.x - 60) < 12 && Math.abs(moved.y - box.y - 40) < 12 && Math.abs(moved.width - box.width) < 0.5, `${moved.x - box.x} ${moved.y - box.y}`);
await page.locator('#plan-photos label').nth(1).click();
const exact = [(200 - moved.x) / moved.width, (450 - moved.y) / moved.height];
await page.touchscreen.tap(200, 450);
await wait(30);
ok('a tap is exact there, too', near((await points())['2'], exact, 0.002), `${(await points())['2']} ${exact}`);
await move([[60, 450], [330, 450]], [[190, 450], [200, 450]]);
ok('it never gets smaller than the page', near(Object.values(await plan()), Object.values(whole), 1), JSON.stringify(await plan()));
await page.mouse.move(...(await at(0.6, 0.6)));
await page.mouse.wheel(0, -400);
await page.waitForFunction((width) => document.querySelector('#plan-image').getBoundingClientRect().width > width * 1.3, whole.width);
await page.mouse.wheel(0, 4000);
await page.waitForFunction((width) => document.querySelector('#plan-image').getBoundingClientRect().width < width + 1, whole.width);
ok('a mouse has its wheel', near(Object.values(await plan()), Object.values(whole), 1), JSON.stringify(await plan()));
await page.locator('#plan-photos label').first().click();
await page.focus('#plan-board');
before = (await points())['1'];
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowUp');
ok('and a keyboard its arrows', near((await points())['1'], [before[0] + 0.02, before[1] - 0.01], 0.002));

await back();
ok('the back button closes it', !(await isOpen()) && await page.isVisible('#form') && await text('#place-photos b') === '' && await text('#plan-note') === '4 of 4 photos on the plan');
now = (await kept()).spots;
await page.reload();
await page.waitForSelector('#place-photos:visible');
ok('the phone keeps it', eq((await kept()).spots, now) && (await kept()).plan > 10000 && await text('#plan-note') === '4 of 4 photos on the plan');

// ---- What happens with a photo ----
await page.locator('.join').first().click();
await open();
ok('before and after are one place', near((await points())['1–2'], now[0]) && Object.keys(await points()).length === 3, Object.keys(await points()).join(' / '));
await page.locator('#plan-photos label').nth(1).click();
await tap(0.5, 0.25);
ok('and move together', near((await points())['1–2'], [0.5, 0.25]) && eq((await kept()).spots[0], (await kept()).spots[1]));
await page.click('#off-plan');
ok('also off the plan', await placed() === 2);
await tap(0.5, 0.25);
await page.click('#plan-done');
await page.locator('.join').first().click();
await page.locator('.thumb').nth(2).click();
await page.click('#remove');
ok('a removed photo takes its number along', (await kept()).spots.length === 3 && await text('#plan-note') === '3 of 3 photos on the plan');
await page.click('#undo');
ok('and brings it back', eq((await kept()).spots[2], now[2]));
await page.locator('.thumb').nth(2).click();
await page.setInputFiles('#replace', 'wide.jpg');
await page.waitForFunction(() => !document.querySelector('#sheet').open && !document.querySelector('#submit').disabled);
ok('another photo instead of it stays there', eq((await kept()).spots[2], now[2]));
await page.locator('.thumb').nth(2).click();
await page.click('#crop-open');
await page.click('#turn-right');
await page.click('#crop-done');
await page.waitForFunction(() => !document.querySelector('#crop').open);
await page.click('#sheet-close');
ok('a turned one as well', eq((await kept()).spots[2], now[2]));
now = (await kept()).spots;

// ---- The PDF ----
const reader = await pdfReader(browser);
const lastPdf = () => sent.findLast((m) => m.method === 'sendDocument').buf;
const make = async () => { await page.click('#submit'); await drawn(page); };
const send = async () => { await page.click('#send'); await page.waitForSelector('#done:visible'); return lastPdf(); };

await make();
let images = await shots(page);
let pdf = await send();
let pages = await readPdf(reader, pdf);
const words = pages[0].map((item) => item.text);
ok('the plan is on the first page, the photos follow', pages.length === 2 && words.includes('Where the photos were taken') && !words.includes('Columns') && pages[1].some((item) => item.text === 'Columns'), words.join(' | '));
let found = await pointsIn(reader, pdf);
const expected = [now[0], now[2], now[3]].sort((a, b) => a[0] - b[0]);
ok('each number where the finger was', found.length === 3 && found.every(({ spot }, i) => near(spot, expected[i], 0.003)), JSON.stringify(found.map(({ spot }) => spot)));
ok('the numbers are text', ['1–2', '3', '4'].every((label) => words.includes(label)) && !words.includes('2'), words.join(' | '));
const inside = pages[0].filter((item) => ['1–2', '3', '4'].includes(item.text)).every(({ x, y }) => found.some(({ rect }) => x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]));
ok('and stand inside their marks', inside);
const captionAt = (label) => pages[1].find((item) => item.text === label);
const linkOf = (spot) => found.find((link) => near(link.spot, spot, 0.003));
const above = [[now[0], 'Columns'], [now[2], 'Stairs'], [now[3], 'Windows']].map(([spot, label]) => linkOf(spot).top - captionAt(label).y); // the words begin beside the top of the photo
ok('a tap on one opens its photo', found.every(({ to }) => to === 2) && above.every((space) => space > 10 && space < 40), `${above} ${JSON.stringify(found)}`);
let result = await compare(reader, pdf, images, 'plan');
ok('the app shows the same pages', result.n === images.length && result.out.every(({ same, far }) => same && far < 0.4), JSON.stringify(result.out));

// On upright paper, with a cover and many words before the plan
await page.click('#edit-report');
await page.locator('#paper label').first().click();
await page.fill('#summary', 'All good');
await make();
pdf = await send();
pages = await readPdf(reader, pdf);
const place = await largestOn(reader, pdf);
ok('on upright paper there is room for photos below it', pages.length === 2 && pages[0].some((item) => item.text === 'Columns') && place.width > 530 && place.height > 350, `${pages.length} ${JSON.stringify(place)}`);
found = await pointsIn(reader, pdf);
ok('the links know the page', found.some(({ to }) => to === 1) && found.some(({ to }) => to === 2), JSON.stringify(found.map(({ to }) => to)));
await page.click('#edit-report');
await page.check('#cover');
await page.fill('#summary', Array.from({ length: 34 }, (_, i) => `Line ${i + 1}`).join('\n'));
await make();
images = await shots(page);
pdf = await send();
pages = await readPdf(reader, pdf);
ok('after a long summary it gets the next page', !pages[1].some((item) => item.text.startsWith('Where')) && pages[2].some((item) => item.text === 'Where the photos were taken') && pages[2].some((item) => item.text === '1–2'), pages.map((items) => items.length).join());
found = await pointsIn(reader, pdf);
ok('with links from there', found.length === 3 && found.every(({ page, to }) => page === 3 && to >= 3), JSON.stringify(found));
result = await compare(reader, pdf, images, 'plan-long');
ok('the app shows the same there', result.out.every(({ same, far }) => same && far < 0.4), JSON.stringify(result.out));

// In Khmer
await page.click('#edit-report');
await page.fill('#summary', '');
await page.uncheck('#cover');
await page.locator('#languages label').nth(1).click();
ok('the line follows the language', await text('#plan-note') === 'រូបថត 4/4 នៅលើប្លង់' && (await text('#more .line')).includes('ប្លង់'), `${await text('#plan-note')} ${await text('#more .line')}`);
await make();
images = await shots(page);
pdf = await send();
pages = await readPdf(reader, pdf);
const khmer = pages[0].map((item) => item.text).join(' ');
ok('Khmer numbers on the plan', khmer.includes('កន្លែងដែលបានថតរូប') && ['១–២', '៣', '៤'].every((label) => khmer.includes(label)), khmer.slice(0, 200));
result = await compare(reader, pdf, images, 'plan-km');
ok('the same in the app', result.out.every(({ same, far }) => same && far < 0.4), JSON.stringify(result.out));
await page.click('#edit-report');
await page.locator('#languages label').first().click();

// ---- Without numbers, without a plan ----
await open();
for (const i of [0, 2, 3]) {
  await page.locator('#plan-photos label').nth(i).click();
  if (await page.isVisible('#off-plan')) await page.click('#off-plan');
}
await page.locator('#plan-photos label').nth(1).click();
if (await page.isVisible('#off-plan')) await page.click('#off-plan');
await page.click('#plan-done');
ok('all are off again', await text('#place-photos b') === '4');
await make();
pdf = await send();
ok('a plan without a number is not in the PDF', !(await readPdf(reader, pdf)).flat().some((item) => item.text.startsWith('Where')) && !(await pointsIn(reader, pdf)).length);
await page.click('#edit-report');
await open();
await tap(0.5, 0.5);
await page.evaluate(() => { window.asked_ = []; window.Telegram.WebApp.showConfirm = (question, answer) => { window.asked_.push(question); answer(window.yes_ === true); }; });
await page.click('#plan-remove');
ok('the app asks before it removes the plan', await isOpen() && eq(await page.evaluate(() => window.asked_), ['Remove the plan and its numbers?']) && await placed() === 1);
await page.evaluate(() => { window.yes_ = true; });
await page.click('#plan-remove');
await page.waitForFunction(() => !document.querySelector('#plan').open);
ok('then it is gone', await page.isVisible('#add-plan') && await page.isHidden('#place-photos') && eq(await kept(), { plan: 0, spots: [null, null, null, null] }) && !(await text('#more .line')).includes('Plan'));

// ---- Other pictures ----
await page.evaluate(async () => { // like a photo of a paper plan, with very many small details
  const canvas = Object.assign(document.createElement('canvas'), { width: 3600, height: 2400 });
  const ctx = canvas.getContext('2d');
  const noise = ctx.createImageData(3600, 2400);
  for (let i = 0; i < noise.data.length; i += 65536) crypto.getRandomValues(new Uint8Array(noise.data.buffer, i, Math.min(65536, noise.data.length - i)));
  for (let i = 3; i < noise.data.length; i += 4) noise.data[i] = 255;
  ctx.putImageData(noise, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  const files = new DataTransfer();
  files.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
  const input = document.querySelector('#plan-file');
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
});
await page.waitForSelector('#plan[open]', { timeout: 15000 });
const size = await page.evaluate(() => [document.querySelector('#plan-image').naturalWidth, document.querySelector('#plan-image').naturalHeight]);
await tap(0.5, 0.5);
await page.click('#plan-done');
const { plan: bytes } = await kept();
ok('a very large picture gets smaller', eq(size, [2000, 1333]) && bytes > 300000, `${size} ${bytes}`);
ok('but the pencil-thin lines of a drawing stay sharp', bytes < 3e6, bytes);
await page.evaluate(() => { window.yes_ = true; });
await open();
await page.click('#plan-remove');
await page.waitForFunction(() => !document.querySelector('#plan').open);
await page.setInputFiles('#plan-file', 'bad.jpg');
await page.waitForFunction(() => document.querySelector('#status').textContent);
ok('what is no picture', (await text('#status')).includes('could not be opened') && await page.isVisible('#add-plan') && !(await isOpen()), await text('#status'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
