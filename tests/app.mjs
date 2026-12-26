// Opens the app in a browser, and compares the pages that it shows with the finished PDF.
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { call, hook, login } from './common.mjs';

const PUBLIC = './project/public';
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', ttf: 'font/ttf' };

// Telegram, as far as the app needs it. window.back_() is its back button, and window.backShown says whether it is there.
const telegram = `window.Telegram = { WebApp: {
  initData: ${JSON.stringify(login(42))}, initDataUnsafe: { user: { id: 42, first_name: 'Test', last_name: 'User' } }, colorScheme: 'light',
  BackButton: { onClick(f) { window.back_ = f; }, show() { window.backShown = true; }, hide() { window.backShown = false; } },
  onEvent() {}, ready() {}, expand() {}, close() {}, showConfirm(message, answer) { answer(true); }, isVersionAtLeast() { return true; },
} };`;

// The app on a phone, used by the owner of the bot: { page, browser, errors, close() }
export async function openApp({ width = 390, height = 844 } = {}) {
  await hook({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/start own-code1' } });
  const server = http.createServer(async (req, res) => {
    const file = PUBLIC + (req.url === '/' ? '/index.html' : req.url);
    if (req.method === 'GET' && existsSync(file)) {
      res.setHeader('content-type', TYPES[file.split('.').pop()]);
      return res.end(readFileSync(file));
    }
    const parts = [];
    for await (const part of req) parts.push(part);
    const answer = await call(req.url, req.headers, parts.length ? Buffer.concat(parts) : undefined);
    res.statusCode = answer.status;
    return res.end(Buffer.from(await answer.arrayBuffer()));
  }).listen(0);
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await context.route('https://telegram.org/**', (route) => route.fulfill({ contentType: 'text/javascript', body: telegram }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForSelector('#form:visible');
  return { page, browser, errors, close: async () => { await browser.close(); server.close(); } };
}

// Every text in a PDF, a list for each page: [[{ text, x, y }]]
export const readPdf = (reader, pdf) => reader.evaluate(async (data) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    pages.push(items.filter((i) => i.str.trim()).map((i) => ({ text: i.str, x: Math.round(i.transform[4]), y: Math.round(i.transform[5]) })));
  }
  return pages;
}, pdf.toString('base64'));

// Waits for the pages that the app shows before a report is sent
export async function drawn(page, n) {
  await page.waitForSelector('#check:visible'); // until then the pages of an earlier report can be there
  await page.waitForFunction((n) => {
    const all = [...document.querySelectorAll('#sheets img')];
    return all.length && (!n || all.length === n) && all.every((img) => img.src && img.complete && img.naturalWidth);
  }, n);
}
export const shots = (page) => page.evaluate(() => Promise.all([...document.querySelectorAll('#sheets img')].map(async (img) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
  canvas.getContext('2d').drawImage(img, 0, 0);
  return canvas.toDataURL('image/png');
})));

// How much of each page differs from the real PDF, in 6-pixel blocks, so that softer edges do not count:
// { n: pages, out: [{ same: size, far: percent of the blocks, max }] }. Keeps a picture of both first pages.
export async function compare(reader, pdf, images, name) {
  const result = await reader.evaluate(async ([data, images]) => {
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
    const blocks = (source) => {
      const small = Object.assign(document.createElement('canvas'), { width: Math.round(source.width / 6), height: Math.round(source.height / 6) });
      const c = small.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(source, 0, 0, small.width, small.height);
      return c.getImageData(0, 0, small.width, small.height).data;
    };
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const sheet = await doc.getPage(n);
      const viewport = sheet.getViewport({ scale: 2.5 });
      const real = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
      await sheet.render({ canvasContext: real.getContext('2d'), viewport }).promise;
      const img = new Image();
      img.src = images[n - 1];
      await img.decode();
      const shown = Object.assign(document.createElement('canvas'), { width: real.width, height: real.height });
      shown.getContext('2d').drawImage(img, 0, 0);
      const [a, b] = [blocks(real), blocks(shown)];
      let [far, max] = [0, 0];
      for (let i = 0; i < a.length; i += 4) {
        const by = Math.max(...[0, 1, 2].map((color) => Math.abs(a[i + color] - b[i + color])));
        max = Math.max(max, by);
        if (by > 40) far++;
      }
      out.push({
        same: img.naturalWidth === real.width && img.naturalHeight === real.height, far: Number(((far / (a.length / 4)) * 100).toFixed(3)), max,
        picture: n === 1 && real.toDataURL('image/png'),
      });
    }
    return { n: doc.numPages, out };
  }, [pdf.toString('base64'), images]);
  const keep = (file, url) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  keep(`prev-${name}-pdf.png`, result.out[0].picture);
  keep(`prev-${name}-app.png`, images[0]);
  for (const sheet of result.out) delete sheet.picture;
  return result;
}

