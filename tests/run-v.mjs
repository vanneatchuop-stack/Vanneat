// The cover page, its links, and finding Khmer words in the PDF.
import { env, ok, pdfReader, sent, summary } from './common.mjs';
import { compare, drawn, openApp, readPdf, shots } from './app.mjs';

const { page, browser, errors, close } = await openApp();
const reader = await pdfReader(browser);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const boxes = page.locator('#cover-photos input');
const chosen = () => page.evaluate(() => [...document.querySelectorAll('#cover-photos input')].findIndex((input) => input.checked));
const add = async (files, total) => {
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, total);
};
const move = async (i, key) => { await page.locator('#photos li:not(.head) .handle').nth(i).focus(); await page.keyboard.press(key); };
const links = (pdf) => reader.evaluate(async (data) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const found = [];
  for (const link of await (await doc.getPage(1)).getAnnotations()) {
    found.push({ rect: link.rect.map(Math.round), page: link.dest && (await doc.getPageIndex(link.dest[0])) + 1, top: link.dest && Math.round(link.dest[3]) });
  }
  return found;
}, pdf.toString('base64'));
const send = async () => {
  await page.click('#submit');
  await drawn(page);
  const images = await shots(page);
  await page.click('#send');
  await page.waitForSelector('#done:visible');
  const pdf = sent.filter((x) => x.buf).at(-1).buf;
  await page.click('#edit-report');
  const pages = await readPdf(reader, pdf);
  const words = pages.map((items) => items.map((i) => i.text).join(' ').replace(/\s+/g, ' '));
  return { pdf, images, pages, words, links: await links(pdf) };
};
const looksRight = async (name, { pdf, images }) => {
  const { out } = await compare(reader, pdf, images, name);
  ok(`${name}: the preview looks like the PDF`, out.every((sheet) => sheet.same && sheet.far < 0.3), JSON.stringify(out));
};

// ---- Choosing the photo ----
await page.fill('#title', 'Weekly site report');
await page.fill('#date', '2026-12-25');
await page.fill('#project', 'Riverside Tower');
await page.fill('#location', 'Phnom Penh');
await page.fill('#number', 'C-7');
ok('no cover at first', !(await page.isChecked('#cover')) && await page.isHidden('#cover-photos'));
await page.check('#cover');
ok('nothing to choose without photos', await page.isHidden('#cover-photos'));
await add(['wide.jpg', 'tall.jpg', 'dated.jpg', 'plain.jpg', 'dated.jpg', 'tall.jpg', 'wide.jpg'], 7);
ok('the first photo, unless another is chosen', await boxes.count() === 7 && await chosen() === 0);
const sources = () => page.evaluate(() => ['#cover-photos img', '#photos img'].map((q) => [...document.querySelectorAll(q)].map((img) => img.src).join()));
ok('the same photos in the same order', eq(...await sources()));
ok('each has a name', await boxes.nth(2).getAttribute('aria-label') === 'Photo 3' && await page.getAttribute('#cover-photos', 'aria-label') === 'Photo on the cover');
await page.evaluate(() => { document.querySelector('#cover-photos').scrollLeft = 150; });
await page.locator('#cover-photos label').nth(4).click();
ok('another one, without jumping back', await chosen() === 4 && await page.evaluate(() => document.querySelector('#cover-photos').scrollLeft) > 100);
await move(4, 'ArrowUp');
ok('it is still that photo after moving it', await chosen() === 3 && eq(...await sources()), await chosen());
await page.locator('.thumb').nth(3).click();
await page.click('#remove');
ok('removed: the first one again', await chosen() === 0 && await boxes.count() === 6);
await page.click('#undo');
ok('and back with Undo', await chosen() === 3 && await boxes.count() === 7);
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 7);
ok('kept after closing', await page.isChecked('#cover') && await chosen() === 3, await chosen());

// ---- In the PDF ----
const caption = (i, text) => page.locator('#photos li:not(.head) textarea').nth(i).fill(text);
await caption(1, 'Entrance');
await caption(0, 'ដែកសសរនៅជាន់ទីពីរ'); // below a wide photo, where it has one line
const heading = async (i, text) => { await page.locator('#photos .title:visible').nth(i).click(); await page.keyboard.insertText(text); };
await heading(0, 'Ground floor');
await heading(3, 'ជាន់ទីពីរ');
let report = await send();
await looksRight('cover', report);
const [front, second] = report.words;
ok('a page before the others', report.pages.length === 3 && front.startsWith('Weekly site report Project: Riverside Tower No. C-7 | Phnom Penh | 25 December 2026 | Prepared by Test User Contents'), front);
ok('the date is not at the top of the other pages, only at the bottom', second.startsWith('Weekly site report Project: Riverside Tower | No. C-7 | Phnom Penh | Prepared by Test User ') && second.split('25 December 2026').length === 2 && second.endsWith('25 December 2026'), second);
ok('the headings with their pages', /Ground floor 2/.test(front) && /ជាន់ទីពីរ [23]/.test(front.replaceAll('\u200b', '')), front);
ok('counted, but without a number of its own', !/Page/.test(front) && /Page 2 of 3/.test(second), second.slice(-60));
const at = report.pages.flatMap((items, n) => items.filter((i) => ['Ground floor', 'ជាន់ទីពីរ'].includes(i.text.trim())).map((i) => ({ page: n + 1, y: i.y, text: i.text })));
ok('a tap on a heading opens its page', report.links.length === 2 && report.links.every((link, i) => {
  const target = at.filter((words) => words.page > 1)[i];
  return target && link.page === target.page && link.top > target.y && link.top - target.y < 45;
}), JSON.stringify([report.links, at]));
const listed = at.filter((words) => words.page === 1);
ok('and stands on the words', report.links.every(({ rect: [left, bottom, right, top] }, i) => listed[i].y > bottom && listed[i].y < top && right - left > 100), JSON.stringify([report.links, listed]));

await page.check('[value=portrait]');
await page.fill('#title', 'របាយការណ៍ប្រចាំសប្តាហ៍ អគារនៅមាត់ទន្លេ');
await page.check('#sign');
await page.fill('#checker', 'សុខ ចាន់ថា');
await page.locator('.join').nth(4).click();
await page.check('[value=km]');
await page.setInputFiles('#logo-file', ['logo.png', 'logo-tall.png']);
await page.waitForFunction(() => document.querySelectorAll('#logos .logo').length === 2);
report = await send();
await looksRight('cover-km', report);
const plain = report.words.map((words) => words.replaceAll('\u200b', ''));
ok('Khmer cover on upright paper', /របាយការណ៍ប្រចាំសប្តាហ៍/.test(plain[0]) && /មាតិកា/.test(plain[0]) && !/រៀបចំដោយ/.test(plain[0]), plain[0]);
ok('the author stands at the end instead', /រៀបចំដោយ/.test(plain.at(-1)) && /ពិនិត្យដោយ/.test(plain.at(-1)));

// ---- Finding Khmer words ----
const all = plain.join('\n');
for (const word of ['ដែកសសរនៅជាន់ទីពីរ', 'សសរ', 'ជាន់ទីពីរ', 'សប្តាហ៍', 'អគារ', 'មាត់ទន្លេ', 'ពិនិត្យដោយ', 'សុខ ចាន់ថា', 'មុន', 'ក្រោយ', 'ខែធ្នូ', 'ទំព័រទី', 'Entrance']) ok(`finds ${word}`, all.includes(word));
const picture = await reader.evaluate(async (data) => { // where the words are found, and whether something is drawn there
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const sheet = await doc.getPage(2);
  const viewport = sheet.getViewport({ scale: 2 });
  const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
  const c = canvas.getContext('2d');
  await sheet.render({ canvasContext: c, viewport }).promise;
  const { items } = await sheet.getTextContent();
  return items.filter((i) => /[\u1780-\u17ff]/.test(i.str)).map((i) => {
    const [x, y] = viewport.convertToViewportPoint(i.transform[4], i.transform[5]);
    const box = [Math.max(0, x - 2), y - i.height * 2, i.width * 2 + 4, i.height * 2 + 4].map(Math.round);
    const { data: p } = c.getImageData(...box);
    let ink = 0;
    for (let k = 0; k < p.length; k += 4) if (p[k] + p[k + 1] + p[k + 2] < 380) ink++;
    return { text: i.str, share: Math.round((ink / (p.length / 4)) * 100) };
  });
}, report.pdf.toString('base64'));
ok('exactly where they stand', picture.length > 5 && picture.every(({ share }) => share >= 4), JSON.stringify(picture.filter(({ share }) => share < 4)));

// ---- Sent reports, and reports without a cover ----
await page.click('#open-history');
await page.waitForSelector('#reports li');
await page.locator('#reports summary').first().click();
await page.locator('#reports .copy').first().click();
await page.waitForSelector('#form:visible');
ok('a copy has the same cover', await page.isChecked('#cover') && await chosen() === 3 && await boxes.count() === 7, await chosen());
await page.check('[value=en]');
for (const query of ['#title', '#checker', '#photos li:not(.head) textarea >> nth=0', '.head textarea >> nth=1']) await page.locator(query).fill('Plain');
await page.fill('#number', 'C-8');
const withCover = await send();
await page.uncheck('#cover');
ok('without a cover', await page.isHidden('#cover-photos'));
report = await send();
ok('only that page is missing', report.pages.length === withCover.pages.length - 1 && /Contents/.test(withCover.words[0]) && !/Contents/.test(report.words[0]) && !report.links.some((link) => link.page), report.pages.length);
const numbers = (words) => words.replace(/Page \d+ of \d+/, '');
ok('the others are the same', eq(report.words.map(numbers), withCover.words.slice(1).map(numbers)));
ok('no hidden words in an English report', !(await reader.evaluate(async (data) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const found = [];
  for (let n = 1; n <= doc.numPages; n++) found.push(...(await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str));
  return found.join('');
}, report.pdf.toString('base64'))).match(/[\u1780-\u17ff]/));
const { details } = await env.dir.report((await env.dir.reports(42, [], Date.now() + 1, 1))[0].id);
ok('nothing kept about a cover', !('cover' in JSON.parse(details)));
await page.click('#restart');
await page.check('#cover');
ok('the next report starts with its own first photo', await page.isHidden('#cover-photos') && (await add(['tall.jpg', 'wide.jpg'], 2), await chosen()) === 0);

ok('no page errors', !errors.length, errors.join());
summary();
await close();
