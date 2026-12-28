// Turning and cropping a photo: the picture, what is drawn on it, the PDF, and taking it back.
import http from 'node:http';import {readFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {call,hook,login,sent,env,ok,summary,pdfReader} from './common.mjs';
const P='./project',good=login(42),user=JSON.stringify({id:42,first_name:'Test',last_name:'User'});
await hook({message:{chat:{id:42,type:'private'},from:{id:42},text:'/start own-code1'}});
const types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',ttf:'font/ttf'};
const srv=http.createServer(async(q,r)=>{const p=q.url==='/'?'/index.html':q.url;
 if(q.method==='GET'&&existsSync(P+'/app/public'+p)){r.setHeader('content-type',types[p.split('.').pop()]);return r.end(readFileSync(P+'/app/public'+p))}
 const b=[];for await(const c of q)b.push(c);
 const res=await call(q.url,q.headers,b.length?Buffer.concat(b):undefined);r.statusCode=res.status;r.end(Buffer.from(await res.arrayBuffer()))}).listen(0);
const url=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
await ctx.route('https://telegram.org/**',(r)=>r.fulfill({contentType:'text/javascript',body:`window.Telegram={WebApp:{initData:${JSON.stringify(good)},initDataUnsafe:{user:${user}},colorScheme:'light',onEvent(){},disableVerticalSwipes(){},setHeaderColor(){},setBackgroundColor(){},BackButton:{onClick(f){window.back_=f},show(){window.backShown=1},hide(){window.backShown=0}},ready(){},expand(){},close(){},showConfirm(m,f){f(true)},showAlert(m){window.alerted=m},isVersionAtLeast(){return true},openTelegramLink(){}}}`}));
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, by = 0.012) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= by);
const show = (list) => JSON.stringify(list?.map?.((v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)) ?? list);

// A photo with a coloured square in the middle of each quarter
const SPOTS = { red: [0.25, 0.25], green: [0.75, 0.25], blue: [0.25, 0.75], yellow: [0.75, 0.75] };
const makePhoto = (width, height) => page.evaluate(([w, h, spots]) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = canvas.getContext('2d');
  c.fillStyle = '#888';
  c.fillRect(0, 0, w, h);
  for (const [color, [x, y]] of Object.entries(spots)) {
    c.fillStyle = { red: '#f00', green: '#0c0', blue: '#00f', yellow: '#ff0' }[color];
    c.fillRect(x * w - h / 16, y * h - h / 16, h / 8, h / 8);
  }
  return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
}, [width, height, SPOTS]).then((s) => ({ name: `${width}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(s, 'base64') }));

// The photo in an <img>: its size and where each coloured square is, in shares of its sides
const photo = (query = '#preview') => page.evaluate(async (query) => {
  const img = document.querySelector(query);
  await img.decode();
  const [width, height] = [img.naturalWidth, img.naturalHeight];
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const c = canvas.getContext('2d');
  c.drawImage(img, 0, 0);
  const { data } = c.getImageData(0, 0, width, height);
  const sums = {};
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i] > 170, data[i + 1] > 170, data[i + 2] > 170];
    const dark = Math.min(data[i], data[i + 1], data[i + 2]) < 70;
    const color = dark && (r && g ? 'yellow' : r ? 'red' : g ? 'green' : b ? 'blue' : null);
    if (!color) continue;
    const s = (sums[color] ??= [0, 0, 0]);
    s[0] += (i / 4) % width; s[1] += Math.floor(i / 4 / width); s[2]++;
  }
  const spots = Object.fromEntries(Object.entries(sums).filter(([, s]) => s[2] > 50).map(([k, [x, y, n]]) => [k, [x / n / width, y / n / height]]));
  return { width, height, spots, src: img.src };
}, query);
const bytes = () => page.evaluate(async () => {
  const data = await (await fetch(document.querySelector('#preview').src)).arrayBuffer();
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].join();
});

const settled = () => page.waitForFunction(() => { const i = document.querySelector('#preview'); return i.complete && i.naturalWidth; });
const open = async () => { await page.click('#crop-open'); await page.waitForSelector('#crop[open]'); };
const done = async () => { await page.click('#crop-done'); await page.waitForFunction(() => !document.querySelector('#crop').open); await settled(); };
const isOpen = (id) => page.evaluate((id) => document.querySelector(id).open, id);
// The photo on the crop screen, and the frame on it in shares of its sides
const stage = () => page.evaluate(() => {
  const svg = document.querySelector('#crop-frame');
  const { a, e, f } = svg.getScreenCTM();
  const { width, height } = svg.viewBox.baseVal;
  return { x: e, y: f, width: width * a, height: height * a };
});
const frame = async () => {
  const s = await stage();
  const r = await page.evaluate(() => { const { left, top, right, bottom } = document.querySelector('#crop-frame .edge').getBoundingClientRect(); return [left, top, right, bottom]; });
  return r.map((v, i) => (i % 2 ? (v - s.y) / s.height : (v - s.x) / s.width));
};
const whole = async () => near(await frame(), [0, 0, 1, 1], 0.003) && page.isDisabled('#crop-reset');
// Drags from one place to another, both in shares of the photo on the crop screen
const drag = async ([x1, y1], [x2, y2]) => {
  const s = await stage();
  await page.mouse.move(s.x + s.width * x1, s.y + s.height * y1);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width * x2, s.y + s.height * y2, { steps: 5 });
  await page.mouse.up();
};
const add = async (...files) => {
  const before = await page.locator('#photos li').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('#photos li').length === n && !document.querySelector('#submit').disabled, before + files.length);
};
const card = (i) => page.locator('.thumb').nth(i).click().then(settled);

await page.goto(url);
await page.waitForSelector('#form:visible');
await page.fill('#title', 'Turned');
await add(await makePhoto(2400, 1600));
await card(0);
const first = await photo();
const original = await bytes();
ok('the whole photo first', eq([first.width, first.height], [1280, 853]) && near(first.spots.red, SPOTS.red) && Object.keys(first.spots).length === 4, show(Object.values(first.spots)));

// ---- Opening and leaving ----
ok('its button has a name', await page.getAttribute('#crop-open', 'aria-label') === 'Turn and crop' && await page.getAttribute('#crop', 'aria-label') === 'Turn and crop');
await open();
ok('starts with the whole photo', await whole());
await page.waitForTimeout(100);
await page.screenshot({ path: '23-crop.png' });
const s0 = await stage();
ok('with room for fingers beside it', s0.x >= 34 && 390 - s0.x - s0.width >= 34, show([s0.x, s0.width]));
await page.click('#crop-done');
await page.waitForFunction(() => !document.querySelector('#crop').open);
ok('Done without a change leaves it alone', (await photo()).src === first.src);
await open();
await drag([0, 0], [0.5, 0.5]);
await page.evaluate(() => window.back_());
ok('the back button leaves it alone', !(await isOpen('#crop')) && await isOpen('#sheet') && (await photo()).src === first.src && await page.evaluate(() => window.backShown === 1));
await open();
await page.click('#turn-left');
await page.keyboard.press('Escape');
await page.waitForFunction(() => !document.querySelector('#crop').open);
ok('and so does Escape', await isOpen('#sheet') && (await photo()).src === first.src);

// ---- Moving the frame ----
await open();
await drag([0, 0], [0.4, 0.3]);
ok('a corner moves two sides', near(await frame(), [0.4, 0.3, 1, 1]), show(await frame()));
await drag([1, 0.7], [0.8, 0.2]);
ok('a side moves alone', near(await frame(), [0.4, 0.3, 0.8, 1]), show(await frame()));
await drag([0.6, 0.65], [0.3, 0.55]);
ok('the middle moves the whole frame', near(await frame(), [0.1, 0.2, 0.5, 0.9]), show(await frame()));
await drag([0.3, 0.55], [-0.4, 2]);
ok('but not off the photo', near(await frame(), [0, 0.3, 0.4, 1]), show(await frame()));
await drag([0.4, 0.3], [-1, 3]);
const least = await frame();
ok('it does not get too small', near([least[0], least[3]], [0, 1]) && near([least[2], (1 - least[1]) / 1.5], [0.15, 0.15]), show(least));
await drag([0, 1], [-0.2, 1.3]);
await drag([0.15, 0.775], [1.5, -1]);
ok('and can be made large again', await whole(), show(await frame()));
await drag([0.5, -0.15], [0.5, 0.4]);
ok('far from the frame there is nothing to take', await whole());

// ---- Cropping ----
await drag([0, 0], [0.5, 0.5]);
await done();
let now = await photo();
ok('only that part is left', eq(Object.keys(now.spots), ['yellow']) && near(now.spots.yellow, [0.5, 0.5], 0.02), show(Object.values(now.spots)));
ok('cut from the file, so it stays sharp', Math.abs(now.width - 1200) < 25 && Math.abs(now.height - 800) < 25, show([now.width, now.height]));
ok('the small photo changes too', eq((await photo('#photos li:first-child img')).src, now.src));
await open();
ok('opens with the same frame on the whole photo', near(await frame(), [0.5, 0.5, 1, 1]) && await page.isEnabled('#crop-reset'), show(await frame()));
await drag([0.5, 0.5], [0.2, 0.4]);
await done();
now = await photo();
ok('the frame can be made larger later', eq(Object.keys(now.spots).sort(), ['blue', 'yellow']) && Math.abs(now.width / now.height - (1.5 * 0.8) / 0.6) < 0.03, show([now.width, now.height]));
await open();
await page.click('#crop-reset');
ok('Original shows the whole photo', await whole());
await done();
ok('and brings back the very same one', await bytes() === original);

// ---- Turning ----
const right = ([x, y]) => [1 - y, x];
const turned = (times) => Object.fromEntries(Object.entries(SPOTS).map(([k, at]) => { for (let i = 0; i < times; i++) at = right(at); return [k, at]; }));
const same = (spots, expected) => Object.keys(expected).every((k) => spots[k] && near(spots[k], expected[k], 0.02));
await open();
await page.click('#turn-right');
ok('the frame turns along', near(await frame(), [0, 0, 1, 1], 0.003) && await page.isEnabled('#crop-reset'));
const upright = await stage();
ok('and fits on the screen', upright.width < upright.height && upright.y > 60 && upright.y + upright.height < 780, show(Object.values(upright)));
await done();
now = await photo();
ok('to the right', eq([now.width, now.height], [853, 1280]) && same(now.spots, turned(1)), show(now.spots.red));
await open();
await page.click('#turn-left');
await page.click('#turn-left');
await done();
now = await photo();
ok('to the left', eq([now.width, now.height], [853, 1280]) && same(now.spots, turned(3)), show(now.spots.red));
await open();
await page.click('#turn-left');
await done();
now = await photo();
ok('upside down', eq([now.width, now.height], [1280, 853]) && same(now.spots, turned(2)), show(now.spots.red));
await open();
await page.click('#turn-right');
await page.click('#turn-right');
ok('all the way round is the original', await page.isDisabled('#crop-reset'));
await done();
ok('the very same one again', await bytes() === original);
await open();
await drag([1, 1], [0.6, 0.5]);
await page.click('#turn-right');
ok('a frame stays on what it shows', near(await frame(), [0.5, 0, 1, 0.6]), show(await frame()));
await done();
now = await photo();
ok('turned and cropped', eq(Object.keys(now.spots), ['red']) && near(now.spots.red, [0.5, 0.25 / 0.6], 0.02) && Math.abs(now.height / now.width - (0.6 * 1.5) / 0.5) < 0.02, show(now.spots.red));
await open();
await page.click('#crop-reset');
await done();

// ---- What is drawn on it ----
const draw = async (tool, color, from, to) => {
  await page.check(`#draw [value=${tool}]`);
  await page.check(`#draw [value=${color}]`);
  const r = await page.evaluate(() => { const svg = document.querySelector('#draw-marks'); const { a, e, f } = svg.getScreenCTM(); const { width, height } = svg.viewBox.baseVal; return { x: e, y: f, width: width * a, height: height * a }; });
  await page.mouse.move(r.x + r.width * from[0], r.y + r.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * to[0], r.y + r.height * to[1], { steps: 6 });
  await page.mouse.up();
};
// Every mark on the photo in shares of its sides, and each text with its size
const marks = (query = '#preview-marks') => page.evaluate((query) => {
  const svg = document.querySelector(query);
  const clip = svg.querySelector('clipPath rect');
  const [w, h] = [Number(clip.getAttribute('width')), Number(clip.getAttribute('height'))];
  return [...svg.querySelectorAll('g[clip-path] > *')].map((el) => {
    if (el.matches('.label')) {
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((k) => Number(el.querySelector('rect').getAttribute(k)));
      return { text: el.textContent, at: [(x + width / 2) / w, (y + height / 2) / h], size: Math.round(height), inside: x > -0.1 && y > -0.1 && x + width < w + 0.1 && y + height < h + 0.1 };
    }
    const d = el.getAttribute('d');
    const p = d.match(/-?[\d.]+/g).map(Number);
    if (d.includes('H')) return { rectangle: [p[0] / w, p[1] / h, p[2] / w, p[3] / h] };
    if (d.includes('A')) return { circle: [(p[0] + p[7]) / 2 / w, p[1] / h, p[2] / w, p[3] / h] };
    if (d.includes('Q')) return { pen: [p[0] / w, p[1] / h, p.at(-2) / w, p.at(-1) / h] };
    return { arrow: [p[0] / w, p[1] / h, p[2] / w, p[3] / h] };
  });
}, query);
const find = (list, name) => list.find((mark) => name in mark)?.[name];
const kinds = (list) => list.map((mark) => Object.keys(mark)[0]);
const places = (list) => list.map((mark) => mark.at ?? Object.values(mark)[0]);
const alike = (a, b) => eq(kinds(a), kinds(b)) && places(a).every((place, i) => near(place, places(b)[i], 0.002)) && a.every((mark, i) => mark.size === b[i].size);
await page.click('#draw-open');
await draw('arrow', 'red', [0.1, 0.5], SPOTS.red);
await draw('circle', 'blue', [0.65, 0.65], [0.85, 0.85]);
await draw('rectangle', 'yellow', [0.15, 0.6], [0.35, 0.9]);
await draw('pen', 'blue', [0.6, 0.1], [0.9, 0.12]);
await page.click('#draw-text');
await page.fill('#words-text', 'Door');
await page.click('#words-form button');
await page.waitForSelector('#draw-marks .frame');
await draw('pen', 'red', [0.5, 0.5], [0.75, 0.25]); // moves the text over the green square
await page.click('#draw-done');
const all = await marks();
ok('five marks on the photo', all.length === 5 && near(find(all, 'arrow').slice(2), SPOTS.red) && near(all.at(-1).at, SPOTS.green), show(all.at(-1).at));

await open();
ok('they show on the crop screen as well', alike(await marks('#crop-marks'), all));
await page.click('#turn-right');
let live = await marks('#crop-marks');
await done();
let after = await marks();
ok('what is shown there is what comes out', eq(after, live));
ok('the arrow still points at red', near(find(after, 'arrow').slice(2), turned(1).red), show(find(after, 'arrow')));
ok('the circle is still around yellow', near(find(after, 'circle').slice(0, 2), turned(1).yellow) && Math.abs(find(after, 'circle')[2] - 0.1) < 0.012, show(find(after, 'circle')));
ok('the rectangle is still around blue', near(((p) => [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2])(find(after, 'rectangle')), turned(1).blue), show(find(after, 'rectangle')));
ok('the pen turned along', near(find(after, 'pen'), [...right([0.6, 0.1]), ...right([0.9, 0.12])]), show(find(after, 'pen')));
ok('the text is upright, as large as before and still at green', after.at(-1).size === all.at(-1).size && near(after.at(-1).at, turned(1).green, 0.03) && after.at(-1).inside, show(after.at(-1).at));
await page.waitForTimeout(150);
await page.screenshot({ path: '23-marks.png' });
await open();
await page.click('#turn-left');
await done();
ok('back again, nothing has moved', alike(await marks(), all));

// Only the top right quarter: the arrow, circle and rectangle are not on it
await open();
await drag([0, 1], [0.45, 0.5]);
live = await marks('#crop-marks');
await done();
after = await marks();
ok('marks outside are gone', eq(kinds(after), ['pen', 'text']), show(kinds(after)));
ok('the others are on the same thing', near(after[1].at, [(0.75 - 0.45) / 0.55, 0.5], 0.03) && near(find(after, 'pen').slice(0, 2), [(0.6 - 0.45) / 0.55, 0.2]), show(after[1].at));
ok('a text keeps its size', after[1].size === all.at(-1).size, `${after[1].size} ${all.at(-1).size}`);
await open();
await drag([0.45, 0.25], [0.74, 0.25]); // up to the middle of the text
live = await marks('#crop-marks');
const pushed = live.find((m) => m.text);
ok('the edge of the frame pushes a text along', pushed.inside && pushed.at[0] > 0.1 && pushed.size === all.at(-1).size, show(pushed.at));
await drag([0.74, 0.25], [0.77, 0.25]);
ok('until its middle is outside', !(await marks('#crop-marks')).some((m) => m.text));
await page.evaluate(() => window.back_());
await page.click('#draw-open');
await draw('arrow', 'yellow', [0.2, 0.9], [0.3, 0.6]);
await page.click('#draw-done');
await open();
await page.click('#crop-reset');
await done();
after = await marks();
ok('with the original they are back, none on top of another', alike(after.slice(0, 5), all), show(kinds(after)));
ok('and the new one is where it was drawn', after.length === 6 && near(after[5].arrow, [0.45 + 0.2 * 0.55, 0.45, 0.45 + 0.3 * 0.55, 0.3], 0.02), show(after[5]?.arrow));

// ---- With a finger ----
await open();
const touch = await ctx.newCDPSession(page);
const s1 = await stage();
const finger = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await finger('touchStart', s1.x + 6, s1.y - 8);
for (let i = 1; i <= 6; i++) await finger('touchMove', s1.x + 6 + (s1.width * 0.2 * i) / 6, s1.y - 8 + (s1.height * 0.3 * i) / 6);
await finger('touchEnd');
ok('a finger moves a corner, also from just outside', near(await frame(), [0.2, 0.3, 1, 1], 0.02), show(await frame()));
await done();

// ---- Closing the app ----
const cropped = await photo();
await page.click('#sheet-close');
await page.waitForTimeout(700);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('#photos li').length === 1);
await card(0);
ok('kept after closing', eq([(await photo()).width, (await photo()).height], [cropped.width, cropped.height]), show([cropped.width, cropped.height]));
await open();
ok('with its frame', near(await frame(), [0.2, 0.3, 1, 1], 0.02), show(await frame()));
await drag([0.2, 0.3], [0.5, 0.5]);
await done();
now = await photo();
ok('without the file, the photo itself is cut', Math.abs(now.width - 640) < 15 && eq(Object.keys(now.spots), ['yellow']), show([now.width, now.height]));
await open();
await page.click('#crop-reset');
await done();
ok('and the original is still there', await bytes() === original);

// ---- In the PDF ----
await open();
await drag([0, 0], [0.2, 0.4]);
await page.click('#turn-left');
await done();
now = await photo();
after = await marks();
ok('an arrow and a rectangle now end at the edge', find(after, 'arrow') && find(after, 'rectangle'), show(kinds(after)));
await page.click('#sheet-close');
await page.check('#per-page [value="2"]');
await page.click('#submit');
await page.waitForFunction(() => { const all = [...document.querySelectorAll('#sheets img')]; return all.length && all.every((i) => i.naturalWidth); });
// The pixels on a page: how many are strongly coloured outside the photo, and how many on it
const spill = `(data, width, height, box) => { let out = 0, on = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (Math.max(r, g, b) - Math.min(r, g, b) < 90) continue;
    const x = (i / 4) % width, y = Math.floor(i / 4 / width);
    if (x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) on++; else out++;
  }
  return [out, on]; }`;
const shape = now.width / now.height;
const shown = await page.evaluate(async ([spill, shape]) => {
  const img = document.querySelector('#sheets img');
  const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
  const c = canvas.getContext('2d');
  c.drawImage(img, 0, 0);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  // The photo is the grey part of the page, #888
  const [across, down] = [new Array(canvas.width).fill(0), new Array(canvas.height).fill(0)];
  for (let i = 0; i < data.length; i += 4) {
    if ([0, 1, 2].some((n) => Math.abs(data[i + n] - 136) > 3)) continue;
    across[(i / 4) % canvas.width]++;
    down[Math.floor(i / 4 / canvas.width)]++;
  }
  const [left, right] = [across.findIndex((n) => n > 200), across.findLastIndex((n) => n > 200)];
  const [top, bottom] = [down.findIndex((n) => n > 100), down.findLastIndex((n) => n > 100)];
  const box = [left - 1, top - 1, right + 1, bottom + 1]; // with the edge itself, where colours blend
  return { box, shape: (right - left + 1) / (bottom - top + 1), count: eval(spill)(data, canvas.width, canvas.height, box) };
}, [spill, shape]);
ok('the page shows the turned part', Math.abs(shown.shape - shape) < 0.03, show([shown.shape, shape]));
ok('nothing is drawn beside the photo', shown.count[0] === 0 && shown.count[1] > 1000, show(shown.count));
await page.screenshot({ path: '23-check.png' });
await page.click('#send');
await page.waitForSelector('#done:visible');
const pdf = sent.filter((x) => x.buf).at(-1).buf;
const reader = await pdfReader(b);
const printed = await reader.evaluate(async ([s, box, spill]) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) }).promise;
  const sheet = await doc.getPage(1);
  const viewport = sheet.getViewport({ scale: 2.5 });
  const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
  const c = canvas.getContext('2d');
  await sheet.render({ canvasContext: c, viewport }).promise;
  return eval(spill)(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, box);
}, [pdf.toString('base64'), shown.box, spill]);
ok('nor in the PDF', printed[0] === 0 && Math.abs(printed[1] / shown.count[1] - 1) < 0.1, show(printed));

// ---- From the list of sent reports ----
const details = JSON.parse((await env.dir.report((await env.dir.reports(42, [], Date.now() + 1e4, 1))[0].id)).details);
ok('the server gets the marks and nothing about cropping', eq(Object.keys(details.photos[0]).sort(), ['caption', 'marks', 'pair', 'place', 'taken']) && details.photos[0].marks.length === after.length);
await page.click('#done-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
await page.locator('#reports summary').first().click();
await page.locator('#reports .edit').first().click();
await page.waitForSelector('#form:visible');
await page.waitForFunction(() => document.querySelectorAll('#photos .marks g > *').length);
await card(0);
const again = await photo();
ok('a sent report opens with the cropped photo', eq([again.width, again.height], [now.width, now.height]) && eq(await marks(), after), show([again.width, again.height]));
await open();
ok('which is now the whole photo', await whole());
await drag([1, 1], [0.8, 0.8]);
await done();
ok('and can be cropped again', Math.abs((await photo()).width / now.width - 0.8) < 0.02);
await page.click('#sheet-close');

// ---- Another photo in its place, and Khmer ----
await card(0);
await page.setInputFiles('#replace', 'tall.jpg');
await page.waitForFunction(() => !document.querySelector('#submit').disabled && !document.querySelector('#sheet').open);
await card(0);
ok('a new photo starts whole', (await photo()).width !== again.width && (await marks()).length === 0);
await open();
ok('nothing to take back', await whole());
await page.evaluate(() => window.back_());
await page.click('#sheet-close');
await page.check('[value=km]');
await card(0);
await open();
ok('Khmer', eq(await page.locator('#crop button').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label') ?? e.textContent)), ['រូបថតដើម', 'រួចរាល់', 'បង្វិលឆ្វេង', 'បង្វិលស្តាំ']) && await page.getAttribute('#crop-open', 'aria-label') === 'បង្វិល និងច្រឹប');
ok('no page errors', !errs.length && !(await page.evaluate(() => window.alerted)), errs.join());
summary();
await b.close();
srv.close();
