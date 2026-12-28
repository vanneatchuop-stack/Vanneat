// Opens the app in a browser, and compares the pages that it shows with the finished PDF.
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { call, hook, login } from './common.mjs';

const PUBLIC = './project/app/public';
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', ttf: 'font/ttf' };

// Telegram, as far as the app needs it. window.back_() is its back button, and window.backShown says whether it is there.
// Its window can fill the screen, and window.events_ has what the app does when something happens.
const telegram = (id, name, version) => `window.Telegram = { WebApp: {
  initData: ${JSON.stringify(login(id, name))}, initDataUnsafe: { user: { id: ${id}, first_name: '${name}', last_name: 'User' } }, colorScheme: 'light',
  BackButton: { onClick(f) { window.back_ = f; }, show() { window.backShown = true; }, hide() { window.backShown = false; } },
  isFullscreen: false, requestFullscreen() { this.isFullscreen = true; events_.fullscreenChanged(); }, exitFullscreen() { this.isFullscreen = false; events_.fullscreenChanged(); },
  onEvent(name, action) { (window.events_ ??= {})[name] = action; }, ready() {}, expand() {}, close() { window.closed_ = true; }, showConfirm(message, answer) { answer(true); }, isVersionAtLeast(wanted) { return ${version} >= parseFloat(wanted); },
} };`;

// The app on a phone, on a computer with a mouse, or in a window on a larger screen, used by the owner of the bot (42) or
// by someone else, in this version of Telegram:
// { page, browser, errors, close() }
export async function openApp({ width = 390, height = 844, id = 42, name = 'Test', address = '/', ready = '#form', zone, mouse = false, screen, version = 9 } = {}) {
  await hook({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/start own-code1' } });
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = PUBLIC + (pathname === '/' ? '/index.html' : pathname);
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
  const context = await browser.newContext({ viewport: { width, height }, screen, deviceScaleFactor: 2, hasTouch: !mouse, isMobile: !mouse, reducedMotion: 'reduce', timezoneId: zone });
  await context.route('https://telegram.org/**', (route) => route.fulfill({ contentType: 'text/javascript', body: telegram(id, name, version) }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://localhost:${server.address().port}${address}`);
  await page.waitForSelector(`${ready}:visible`);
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

// Waits for the pages that the app shows before a report is sent, or signed
export async function drawn(page, n, screen = '#check') {
  await page.waitForSelector(`${screen}:visible`); // until then the pages of an earlier report can be there
  await page.waitForFunction(([n, screen]) => {
    const all = [...document.querySelectorAll(`${screen} .sheets img`)];
    return all.length && (!n || all.length === n) && all.every((img) => img.src && img.complete && img.naturalWidth);
  }, [n, screen]);
}
export const shots = (page, screen = '#check') => page.evaluate((screen) => Promise.all([...document.querySelectorAll(`${screen} .sheets img`)].map(async (img) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
  canvas.getContext('2d').drawImage(img, 0, 0);
  return canvas.toDataURL('image/png');
})), screen);

// The page with the plan: taps at shares of its width and height, and what the numbers there say and where they are
export function planPage(page) {
  const plan = () => page.locator('#plan-image').boundingBox();
  const at = async (x, y) => { const box = await plan(); return [box.x + box.width * x, box.y + box.height * y]; };
  return {
    plan, at,
    open: async () => { await page.click('#place-photos'); await page.waitForSelector('#plan[open]'); },
    tap: async (x, y) => { await page.touchscreen.tap(...(await at(x, y))); await page.waitForTimeout(30); },
    points: () => page.evaluate(() => {
      const plan = document.querySelector('#plan-image').getBoundingClientRect();
      return Object.fromEntries([...document.querySelectorAll('.point')].map((point) => {
        const { x, y, width, height } = point.querySelector('rect').getBoundingClientRect();
        return [point.textContent, [(x + width / 2 - plan.x) / plan.width, (y + height / 2 - plan.y) / plan.height]];
      }));
    }),
    // What the phone keeps: { plan: how many bytes, spots }
    kept: async () => {
      await page.waitForTimeout(550);
      return page.evaluate(() => new Promise((resolve) => {
        const request = indexedDB.open('site-report');
        request.onsuccess = () => {
          const get = request.result.transaction('draft').objectStore('draft').get('current');
          get.onsuccess = () => { request.result.close(); resolve({ plan: get.result.plan?.byteLength ?? 0, spots: get.result.photos.map(({ spot }) => spot ?? null) }); };
        };
      }));
    },
  };
}

// The largest picture on a page, where a plan is larger than any photo: { x, y, width, height }
export const largestOn = (reader, pdf, n = 1) => reader.evaluate(async ([data, n]) => {
  const page = await (await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise).getPage(n);
  const { fnArray, argsArray } = await page.getOperatorList();
  const found = [];
  const stack = [];
  let now = [1, 0, 0, 1, 0, 0];
  for (const [i, name] of fnArray.entries()) {
    if (name === pdfjsLib.OPS.save) stack.push(now);
    if (name === pdfjsLib.OPS.restore) now = stack.pop();
    if (name === pdfjsLib.OPS.transform) now = pdfjsLib.Util.transform(now, argsArray[i]);
    if ([pdfjsLib.OPS.paintImageXObject, pdfjsLib.OPS.paintJpegXObject].includes(name)) found.push({ x: now[4], y: now[5], width: now[0], height: now[3] });
  }
  return found.sort((a, b) => b.width * b.height - a.width * a.height)[0];
}, [pdf.toString('base64'), n]);

// The numbers on the plan in a PDF without a list of contents, from left to right. Each is a link to its photo:
// [{ page, rect, spot, to: page, top }], where spot is its place in shares of the plan.
export async function pointsIn(reader, pdf) {
  const links = await reader.evaluate(async (data) => {
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
    const all = [];
    for (let page = 1; page <= doc.numPages; page++) {
      for (const { rect, dest } of await (await doc.getPage(page)).getAnnotations()) if (dest) all.push({ page, rect, to: (await doc.getPageIndex(dest[0])) + 1, top: dest[3] });
    }
    return all;
  }, pdf.toString('base64'));
  if (!links.length) return [];
  const { x, y, width, height } = await largestOn(reader, pdf, links[0].page);
  return links.map((link) => {
    const [left, bottom, right, top] = link.rect;
    return { ...link, spot: [((left + right) / 2 - x) / width, 1 - ((bottom + top) / 2 - y) / height] };
  }).sort((a, b) => a.spot[0] - b.spot[0]);
}

// How much two of these pictures differ: the greatest difference of a pixel, up to 255. On a busy computer the same
// page can come out one shade lighter or darker.
export const difference = (page, first, second) => page.evaluate(async (urls) => {
  const [a, b] = await Promise.all(urls.map(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, img.width, img.height).data;
  }));
  return a.length === b.length ? a.reduce((most, value, i) => Math.max(most, Math.abs(value - b[i])), 0) : 255;
}, [first, second]);

// How much of each page differs from the real PDF, in 6-pixel blocks, so that softer edges do not count:
// { n: pages, out: [{ same: the size, and white up to the edges, far: percent of the blocks, max }] }. Keeps a picture
// of both first pages.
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
      const c = shown.getContext('2d');
      c.drawImage(img, 0, 0);
      const [a, b] = [blocks(real), blocks(shown)];
      // After blocks: Chrome makes a picture smaller in another way once its pixels were read.
      const edges = [[0, real.height - 1, real.width, 1], [real.width - 1, 0, 1, real.height]].flatMap((edge) => [...c.getImageData(...edge).data]);
      let [far, max] = [0, 0];
      for (let i = 0; i < a.length; i += 4) {
        const by = Math.max(...[0, 1, 2].map((color) => Math.abs(a[i + color] - b[i + color])));
        max = Math.max(max, by);
        if (by > 40) far++;
      }
      out.push({
        same: img.naturalWidth === real.width && img.naturalHeight === real.height && edges.every((value) => value > 250),
        far: Number(((far / (a.length / 4)) * 100).toFixed(3)), max,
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

