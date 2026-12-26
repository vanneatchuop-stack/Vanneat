// Signing with a finger, what a signature stands for, and how it looks in the PDF.
import { ok, pdfReader, sent, summary } from './common.mjs';
import { compare, drawn, openApp, readPdf, shots } from './app.mjs';

const { page, browser, errors, close } = await openApp();
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (query) => page.textContent(query);
const at = (time) => page.clock.setFixedTime(new Date(`2026-12-25T${time}:00`));
await at('16:10');

// How many strokes the boxes show: [author, checker]
const signed = () => page.evaluate(() => [...document.querySelectorAll('#signatures .ink')].map((svg) => (svg.innerHTML.match(/M /g) ?? []).length));
const isSigned = async (name, expected) => { const now = await signed(); ok(name, eq(now, expected), now.join()); };
const open = async (signer) => { await page.click(`[data-signer=${signer}]`); await page.waitForSelector('#pad[open]'); };
const onPad = () => page.evaluate(() => (document.querySelector('#pad-ink').innerHTML.match(/M /g) ?? []).length);
// Writes with the mouse. Every stroke is a list of points, in shares of the pad.
const NAME = [[[0.2, 0.6], [0.3, 0.3], [0.35, 0.65], [0.5, 0.4]], [[0.55, 0.45], [0.7, 0.5], [0.8, 0.35]], [[0.6, 0.25]]];
const write = async (strokes = NAME) => {
  const { x, y, width, height } = await page.locator('#pad-ink').boundingBox();
  for (const [first, ...others] of strokes) {
    await page.mouse.move(x + width * first[0], y + height * first[1]);
    await page.mouse.down();
    for (const [across, down] of others) await page.mouse.move(x + width * across, y + height * down, { steps: 5 });
    await page.mouse.up();
  }
};
const done = async () => { await page.click('#pad-done'); ok('the pad closes', await page.evaluate(() => !document.querySelector('#pad').open)); };

await page.fill('#title', 'Signed');
await page.fill('#date', '2026-12-25');
await page.setInputFiles('#picker', ['dated.jpg', 'tall.jpg', 'wide.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 3 && !document.querySelector('#submit').disabled);
await page.locator('#photos textarea').nth(0).fill('Wall');

// ---- The pad ----
ok('nothing to sign without signature lines', await page.isHidden('#signatures'));
await page.check('#sign');
ok('a box for each person', await page.isVisible('#signatures') && eq(await page.locator('#signatures button').allInnerTexts(), ['Prepared by', 'Checked by']) && await page.isHidden('#sign-again'));
await open('author');
ok('says who signs', await text('#pad p') === 'Prepared byTest UserKept on this phone for your next reports', await text('#pad p'));
ok('nothing to clear yet', await page.isDisabled('#pad-clear') && await page.evaluate(() => window.backShown === true));
await write();
ok('every stroke is there, also a dot', await onPad() === 3 && await page.isEnabled('#pad-clear'), await onPad());
await done();
await isSigned('shown in the box', [3, 0]);
await open('author');
ok('opens with what is there', await onPad() === 3);
await write([[[0.1, 0.1], [0.9, 0.9]]]);
await page.evaluate(() => window.back_());
await isSigned('back leaves it as it was', [3, 0]);
await open('author');
await page.click('#pad-clear');
ok('Clear empties the pad', await onPad() === 0 && await page.isDisabled('#pad-clear'));
await page.keyboard.press('Escape');
await isSigned('and so does Escape', [3, 0]);
await open('author');
await page.click('#pad-clear');
await done();
await isSigned('Done keeps the empty pad', [0, 0]);

// With a real finger, which the browser follows more often than it draws
await open('author');
const touch = await page.context().newCDPSession(page);
const pad = await page.locator('#pad-ink').boundingBox();
const finger = (type, across, down) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: pad.x + pad.width * across, y: pad.y + pad.height * down }] });
for (const from of [0.2, 0.5]) {
  await finger('touchStart', from, 0.5);
  for (let i = 1; i <= 8; i++) await finger('touchMove', from + i * 0.03, 0.5 + 0.1 * Math.sin(i));
  await finger('touchEnd');
}
ok('a finger writes, and the page stays where it is', await onPad() === 2, await onPad());
await done();
await isSigned('two strokes', [2, 0]);

// ---- What a signature stands for ----
await page.fill('#checker', 'Dara');
await open('checker');
ok('the checker signs only this report', (await text('#pad-note')) === 'Only for this report, as it is now' && await text('#pad-name') === 'Dara' && await onPad() === 0);
await write();
await done();
await isSigned('both have signed', [2, 3]);
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 3);
await isSigned('kept after closing', [2, 3]);

// Each change takes the checker's signature away, and taking it back returns the signature.
const type = (query, before, after) => [() => page.fill(query, after), () => page.fill(query, before)];
const caption = '#photos li:first-child textarea';
const move = (key) => async () => { await page.locator('.handle').first().focus(); await page.keyboard.press(key); };
const changes = {
  title: type('#title', 'Signed', 'Signed!'), project: type('#project', '', 'Tower'), date: type('#date', '2026-12-25', '2026-12-24'), location: type('#location', '', 'Here'),
  summary: type('#summary', '', 'All good'), checker: type('#checker', 'Dara', 'Dara Sok'), caption: type(caption, 'Wall', 'Floor'),
  'date and place under photos': [() => page.uncheck('#stamp'), () => page.check('#stamp')],
  'order of the photos': [move('ArrowDown'), move('ArrowDown')],
  'before and after': [() => page.locator('.join').first().click(), () => page.locator('.join').first().click()],
  'a heading': [() => page.locator('.title').first().click(), () => page.locator('.drop').first().click()],
  'a missing photo': [async () => { await page.locator('.thumb').first().click(); await page.click('#remove'); }, () => page.click('#undo')],
};
await page.locator('details.panel summary').click();
for (const [name, [change, back]] of Object.entries(changes)) {
  await change();
  const without = await signed();
  const note = await page.isVisible('#sign-again');
  await back();
  ok(`${name}: signed again only as it was`, eq(without, [2, 0]) && note && eq(await signed(), [2, 3]) && await page.isHidden('#sign-again'), JSON.stringify([without, note, await signed()]));
}
await page.locator('.thumb').first().click();
await page.click('#draw-open');
const board = await page.locator('#draw-marks').boundingBox();
await page.mouse.move(board.x + 90, board.y + 90);
await page.mouse.down();
await page.mouse.move(board.x + 200, board.y + 200, { steps: 4 });
await page.mouse.up();
await page.click('#draw-done');
await isSigned('something drawn on a photo', [2, 0]);
await page.click('#draw-open');
await page.click('#draw-undo');
await page.click('#draw-done');
await page.click('#sheet-close');
await isSigned('and taken away again', [2, 3]);
await page.fill('#number', 'S-1');
await page.check('[value=portrait]');
await page.check('#per-page [value="4"]');
await isSigned('the number and the paper do not matter', [2, 3]);
await page.fill('#author', 'Someone Else');
await isSigned('under another name there is no signature', [0, 0]);
await page.fill('#author', 'Test User');
await isSigned('it belongs to the name', [2, 3]);

// ---- In the PDF ----
const bodies = [];
page.on('request', (request) => request.url().endsWith('/api/report') && bodies.push([Number(request.headers()['x-info-size']), request.postDataBuffer()]));
await page.locator('.title').first().click();
await page.keyboard.type('Level 1');
await page.locator('.join').first().click();
await open('checker');
await write();
await done();
await at('17:45');
const reader = await pdfReader(browser);
const send = async () => {
  await page.click('#submit');
  await drawn(page);
  const [images, note] = [await shots(page), await text('#check-status')];
  await page.click('#send');
  await page.waitForSelector('#done:visible');
  const pdf = sent.filter((x) => x.buf).at(-1).buf;
  const pages = await readPdf(reader, pdf);
  return { pdf, images, note, pages, words: (part) => pages.flat().filter((i) => i.text.includes(part)).map((i) => i.text) };
};
let report = await send();
ok('says when each one signed', eq(report.words('Signed 25').sort(), ['Signed 25/12/2026 16:10', 'Signed 25/12/2026 17:45']) && !report.words('Signature and date').length && report.note === '', JSON.stringify(report.words('Signed 25')));
const place = (words) => report.pages.at(-1).find((i) => i.text === words);
ok('the author when the PDF was made', place('Signed 25/12/2026 17:45').x === place('Prepared by').x && place('Signed 25/12/2026 16:10').x === place('Checked by').x && place('Dara').x === place('Checked by').x);
let same = await compare(reader, report.pdf, report.images, 'signed');
ok('the preview looks like the PDF', same.out.every((sheet) => sheet.same && sheet.far < 0.25), JSON.stringify(same.out));
const [size, body] = bodies[0];
const info = body.subarray(0, size).toString();
ok('signatures are only in the PDF', JSON.parse(info).details.sign === true && !/signature|strokes|words/i.test(info), info.slice(0, 160));

// ---- After a change, the next report, and Khmer ----
await page.click('#edit-report');
await isSigned('still signed after sending', [2, 3]);
await page.fill(caption.replace('li:', 'li:not(.head):').replace(':first-child', ':nth-child(2)'), 'Changed');
report = await send();
ok('a change after signing', report.note.includes('needs a new signature') && report.words('Signed 25').length === 1 && report.words('Signature and date').length === 1, report.note);
await page.click('#edit-report');
await page.uncheck('#sign');
report = await send();
ok('without signature lines', report.note === '' && !report.words('Signed 25').length && !report.words('Checked by').length);
await page.click('#edit-report');
await page.check('#sign');
await page.click('#restart');
await isSigned('the next report has the signature of its author', [2, 0]);
ok('and asks for nothing', await page.isHidden('#sign-again') && await page.inputValue('#checker') === 'Dara');
await page.fill('#title', 'បានចុះហត្ថលេខា');
await page.check('[value=km]');
await page.setInputFiles('#picker', ['wide.jpg', 'dated.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
await page.locator('.title').first().click();
await page.keyboard.insertText('ជាន់ទី ៣');
await page.locator('.join').first().click();
await open('checker');
ok('the pad in Khmer', await text('#pad p') === 'ពិនិត្យដោយDaraសម្រាប់តែរបាយការណ៍នេះ ដូចដែលវាមាននៅពេលនេះ' && await text('#pad-clear') === 'សម្អាត', await text('#pad p'));
await write();
await done();
report = await send();
same = await compare(reader, report.pdf, report.images, 'signed-km');
ok('and the PDF', same.out.every((sheet) => sheet.same && sheet.far < 0.25), JSON.stringify(same.out));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
