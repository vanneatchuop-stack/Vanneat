// A report with 80 photos: adding them, moving one over the whole list, and the PDF.
import { ok, pdfReader, sent, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

const { page, browser, errors, close } = await openApp();
const thumbs = () => page.locator('.thumb').count();
const ready = (n) => page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, n, { timeout: 30000 });
const sizes = () => page.evaluate(() => Promise.all([...document.querySelectorAll('.thumb img')].map(async (img) => (await (await fetch(img.src)).arrayBuffer()).byteLength)));

// A photo full of small details, such as gravel, takes much more room than others.
const gravel = await page.evaluate(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2560, height: 1920 });
  const c = canvas.getContext('2d');
  for (let x = 0; x < 2560; x += 6) for (let y = 0; y < 1920; y += 6) {
    c.fillStyle = `hsl(${30 + Math.random() * 30} 20% ${15 + Math.random() * 70}%)`;
    c.fillRect(x, y, 6, 6);
  }
  const small = Object.assign(document.createElement('canvas'), { width: 1280, height: 960 });
  small.getContext('2d').drawImage(canvas, 0, 0, 1280, 960);
  const bytes = (el, quality) => new Promise((resolve) => el.toBlob((blob) => resolve(blob.size), 'image/jpeg', quality));
  return { url: canvas.toDataURL('image/jpeg', 0.95), usual: await bytes(small, 0.82) };
});
await page.setInputFiles('#picker', { name: 'gravel.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(gravel.url.split(',')[1], 'base64') });
await ready(1);
const [size] = await sizes();
ok('a detailed photo is made smaller', gravel.usual > 400 * 1024 && size <= 400 * 1024, `${Math.round(gravel.usual / 1024)} KB, now ${Math.round(size / 1024)} KB`);

// ---- 80 photos ----
await page.fill('#title', 'Eighty');
const files = ['wide.jpg', 'tall.jpg', 'dated.jpg', 'plain.jpg'];
await page.setInputFiles('#picker', Array.from({ length: 81 }, (_, i) => files[i % 4]));
await ready(80);
ok('80 and no more', await page.textContent('#status') === 'A report holds up to 80 photos, so the rest were left out.' && await page.textContent('#count') === '80 / 80' && await page.isHidden('#add'), await page.textContent('#status'));
await page.evaluate(() => { for (const [i, box] of [...document.querySelectorAll('#photos textarea')].entries()) box.value = `p${i + 1}`; });
const captions = () => page.evaluate(() => [...document.querySelectorAll('#photos li:not(.head) textarea')].map((box) => box.value));

// Dragging the first one to the end, with the finger held near the bottom of the screen
await page.evaluate(() => document.querySelector('#photos').scrollIntoView());
const handle = await page.locator('.handle').first().boundingBox();
await page.mouse.move(handle.x + 20, handle.y + 50);
await page.mouse.down();
const started = Date.now();
await page.mouse.move(handle.x + 20, 740, { steps: 8 });
await page.waitForFunction(() => document.querySelector('.dragging') === document.querySelector('#photos').lastElementChild, undefined, { timeout: 15000 });
const took = Date.now() - started;
await page.mouse.up();
const order = await captions();
ok('one drag passes all of them in a few seconds', took > 1000 && took < 8000, `${took} ms`);
ok('and the others keep their order', order.length === 80 && order.at(-1) === 'p1' && order.slice(0, -1).every((words, i) => words === `p${i + 2}`), order.slice(-3).join());

// ---- With headings and signatures in the PDF ----
const heading = async (i, words) => { await page.locator('#photos li:not(.head) .title').nth(i).click(); await page.keyboard.type(words); };
await heading(0, 'Level 1');
await heading(15, 'Level 2');
await heading(62, 'Level 3');
await page.check('#sign');
await page.waitForTimeout(700);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 80);
ok('kept after closing', await page.locator('.head').count() === 3 && await thumbs() === 80 && (await captions()).join() === order.join());
await page.check('#per-page [value="8"]');
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
const pdf = sent.filter((x) => x.buf).at(-1).buf;
const pages = await readPdf(await pdfReader(browser), pdf);
const on = (words) => pages.flatMap((items, n) => (items.some((i) => i.text === words) ? [n] : []));
ok('all photos are in the PDF, in their order', order.every((words, i) => on(words).length === 1 && on(words)[0] === on(String(i + 1))[0]) && order.map((words) => on(words)[0]).every((n, i, all) => !i || n >= all[i - 1]), `${pages.length} pages`);
ok('on few pages', pages.length >= 10 && pages.length <= 13, pages.length);
ok('a group that goes on says so', pages.flat().some((i) => i.text === 'Level 1 (continued)') && on('Level 1').length === 1);
ok('signature lines only on the last page', on('Checked by').join() === String(pages.length - 1));
ok('small enough for Telegram', pdf.length < 20 * 1024 * 1024, `${(pdf.length / 1024 / 1024).toFixed(1)} MB`);

ok('no page errors', !errors.length, errors.join());
summary();
await close();
