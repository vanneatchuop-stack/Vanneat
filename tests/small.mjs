// Photos that are printed small, six or more on a page, have fewer pixels in the PDF, so that it is sent faster.
import { PDFDocument, PDFName, PDFRawStream } from './project/node_modules/pdf-lib/cjs/index.js';
import { ok, pdfReader, sent, summary } from './common.mjs';
import { compare, drawn, openApp, shots } from './app.mjs';

const { page, browser, errors, close } = await openApp();
const reader = await pdfReader(browser);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The photos in a PDF, in their order
const photosIn = async (pdf) => {
  const value = (dict, key) => String(dict.get(PDFName.of(key)));
  return (await PDFDocument.load(pdf)).context.enumerateIndirectObjects()
    .filter(([, object]) => object instanceof PDFRawStream && value(object.dict, 'Filter') === '/DCTDecode')
    .sort(([a], [b]) => a.objectNumber - b.objectNumber)
    .map(([, { dict, contents }]) => ({ size: `${value(dict, 'Width')}x${value(dict, 'Height')}`, bytes: Buffer.from(contents).toString('base64') }));
};
const sizes = ({ photos }) => photos.map(({ size }) => size);
const bytes = ({ photos }) => photos.map(({ bytes }) => bytes);

// A photo of this size, with something to see all over it
const photo = async (width, height) => {
  const data = await page.evaluate(([width, height]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d');
    for (let y = 0; y < height; y += 50) {
      for (let x = 0; x < width; x += 50) {
        pen.fillStyle = `hsl(${(x * 7 + y * 13) % 360} 45% ${35 + ((x * 3 + y) / 50) % 30}%)`;
        pen.beginPath();
        pen.arc(x + 25, y + 25, 32, 0, 7);
        pen.fill();
      }
    }
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  }, [width, height]);
  return { name: `${width}x${height}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') };
};
const count = (n) => page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled && !document.querySelector('#form').inert, n);
const send = async () => {
  await page.click('#submit');
  await drawn(page);
  const pages = await shots(page);
  await page.click('#send');
  await page.waitForSelector('#done:visible');
  const pdf = sent.findLast((message) => message.buf).buf;
  return { pdf, pages, photos: await photosIn(pdf) };
};
const sendWith = async (perPage) => {
  await page.check(`#per-page [value="${perPage}"]`);
  const report = await send();
  await page.click('#edit-report');
  return report;
};

// ---- How many pixels ----
await page.fill('#title', 'Weekly progress');
await page.setInputFiles('#picker', await Promise.all([[1600, 1200], [1200, 1600], [1500, 1500]].map((size) => photo(...size))));
await count(3);
ok('three photos are printed large, also with twelve chosen', eq(sizes(await sendWith(12)), ['1280x960', '960x1280', '1280x1280']));
await page.setInputFiles('#picker', await Promise.all([[2000, 1000], [3000, 900], [1000, 750], [1600, 1200], [1200, 1600], [800, 600]].map((size) => photo(...size))));
await count(9);
const FULL = ['1280x960', '960x1280', '1280x1280', '1280x640', '1280x384', '1000x750', '1280x960', '960x1280', '800x600'];
// About 900 x 675. The very wide one can fill the width of a page, and the last ones hardly get smaller.
const SMALL = ['900x675', '675x900', '779x779', '1102x551', '1280x384', '1000x750', '900x675', '675x900', '800x600'];
const four = await sendWith(4);
ok('four on a page: every photo as it was', eq(sizes(four), FULL), sizes(four).join(' '));
for (const perPage of [6, 8, 12]) {
  const report = await sendWith(perPage);
  ok(`${perPage} on a page: only the pixels that they need`, eq(sizes(report), SMALL), sizes(report).join(' '));
  ok('and a smaller file', report.pdf.length < four.pdf.length * 0.8, `${four.pdf.length} -> ${report.pdf.length}`);
}
await page.check('[value=landscape]');
ok('on wide paper, too', eq(sizes(await sendWith(6)), SMALL));
await page.check('[value=portrait]');
await page.check('#cover');
await page.locator('#cover-photos label').nth(1).click();
const cover = await sendWith(12);
ok('the photo on the cover stays large', eq(sizes(cover), SMALL.with(1, FULL[1])), sizes(cover).join(' '));
await page.uncheck('#cover');
ok('back to four, they have all their pixels again', eq(bytes(await sendWith(4)), bytes(four)));

// ---- The page looks the same ----
const wholeAgain = async () => { // the app starts afresh, with the report that the phone has kept
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForSelector('#form:visible, #done:visible');
  if (await page.isVisible('#done')) await page.click('#edit-report');
  await count(9);
};
await page.evaluate(() => {
  const mark = (n, ...marks) => { document.querySelectorAll('#photos > li')[n].photo.marks = marks; };
  mark(0, { tool: 'arrow', color: 'red', points: [100, 700, 600, 200] }, { tool: 'text', color: 'yellow', text: 'C4', lines: ['C4'], points: [410, 612, 569, 741] });
  mark(1, { tool: 'rectangle', color: 'blue', points: [150, 300, 600, 900] });
  mark(3, { tool: 'circle', color: 'yellow', points: [300, 100, 800, 400] });
});
await page.locator('#photos textarea').nth(0).fill('Columns');
await page.check('#per-page [value="12"]');
await wholeAgain();
// A phone with little memory cannot make them smaller.
await page.evaluate(() => {
  const real = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (done, type, quality) { return quality === 0.78 ? done(null) : real.call(this, done, type, quality); };
});
const large = await sendWith(12);
ok('without memory for that, the report is made with the photos as they are', eq(sizes(large), FULL), sizes(large).join(' '));
await wholeAgain();
const small = await sendWith(12);
ok('with it, they are small', eq(sizes(small), SMALL), sizes(small).join(' '));
for (const [name, pages] of [['before it is sent', small.pages], ['with large photos', large.pages]]) {
  const { n, out } = await compare(reader, small.pdf, pages, 'small');
  ok(`the PDF looks like the page ${name}`, n === pages.length && out.every(({ same, far }) => same && far < 0.4), JSON.stringify(out));
}

// ---- A report that was sent, opened again ----
const again = async () => {
  await page.click('#open-history');
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
  await page.locator('#reports summary').first().click();
  await page.locator('#reports .edit').first().click();
  await page.waitForSelector('#form:visible');
  await count(9);
};
await again();
ok('sent again, its photos are the same, byte for byte', eq(bytes(await sendWith(12)), bytes(small)));
await again();
ok('also with two on a page', eq(bytes(await sendWith(2)), bytes(small)));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
