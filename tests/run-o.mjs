import http from 'node:http';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {pack,call,hook,login,sent,state,env,ok,summary} from './common.mjs';
const P='./project',good=login(42),user=JSON.stringify({id:42,first_name:'Test',last_name:'User'});
state.members={'-100':{42:'member'},'-200':{42:'member'}};
await hook({message:{chat:{id:42,type:'private'},from:{id:42},text:'/start own-code1'}});
for(const [id,title] of [[-100,'Site team'],[-200,'ក្រុមការងារ']])await hook({my_chat_member:{chat:{id,title,type:'supergroup'},from:{id:42},new_chat_member:{status:'member'}}});
// Browser
const types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',ttf:'font/ttf'};
const srv=http.createServer(async(q,r)=>{const p=q.url==='/'?'/index.html':q.url;
 if(q.method==='GET'&&existsSync(P+'/public'+p)){r.setHeader('content-type',types[p.split('.').pop()]);return r.end(readFileSync(P+'/public'+p))}
 const b=[];for await(const c of q)b.push(c);
 const res=await call(q.url,q.headers,b.length?Buffer.concat(b):undefined);r.statusCode=res.status;r.end(Buffer.from(await res.arrayBuffer()))}).listen(0);
const url=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
let init=good;const dark={'bg-color':'#17212b','secondary-bg-color':'#0e1621','section-bg-color':'#17212b','text-color':'#f5f5f5','subtitle-text-color':'#8a9aa9','link-color':'#6ab3f3','button-color':'#2f7fc1','button-text-color':'#ffffff','destructive-text-color':'#ec3942'};
await ctx.route('https://telegram.org/**',r=>r.fulfill({contentType:'text/javascript',body:`window.Telegram={WebApp:{initData:${JSON.stringify(init)},initDataUnsafe:{user:${user}},colorScheme:sessionStorage.dark?'dark':'light',onEvent(){},disableVerticalSwipes(){},setHeaderColor(){},setBackgroundColor(){},BackButton:{onClick(f){window.back_=f},show(){window.backShown=1},hide(){window.backShown=0}},ready(){},expand(){},close(){window.closed_=1},showConfirm(m,f){f(true)},isVersionAtLeast(){return true},openTelegramLink(u){window.opened=u},LocationManager:{isInited:false,isLocationAvailable:true,init(f){this.isInited=true;setTimeout(f,10)},getLocation(f){window.asked=(window.asked||0)+1;setTimeout(()=>f(window.deny?null:{latitude:11.5621,longitude:104.916}),10)}}}}`}));
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(url);
await page.waitForSelector('#form:visible');
const last = () => sent.filter((x) => x.buf).at(-1);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ready = (n) => page.waitForFunction((n) => document.querySelectorAll('#photos li').length === n && !document.querySelector('#submit').disabled, n);
const value = (id) => page.inputValue(`#${id}`);
const chosen = (id) => page.locator(`#${id} :checked`).getAttribute('value');
const count = (query) => page.locator(query).count();
const kept = async () => [await value('summary'), await page.isChecked('#sign'), await value('checker'), await chosen('size')];
const check = async () => {
  await page.click('#submit');
  await page.waitForSelector('#check:visible');
  await page.waitForFunction(() => { const all = [...document.querySelectorAll('#sheets img')]; return all.length && all.every((i) => i.naturalWidth); });
};
const send = async () => { await page.click('#send'); await page.waitForSelector('#done:visible'); };
const history = async () => {
  await page.locator('#open-history:visible,#done-history:visible').click();
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length > 0 && !document.querySelector('#history').inert);
};
const details = async () => JSON.parse((await env.dir.report((await env.dir.reports(42, [], Date.now() + 1e4, 1))[0].id)).details);

// Every text in a PDF, with its page and place on it
const pdfjs = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const reader = await b.newPage();
await reader.setContent(`<script src="${pdfjs}pdf.min.js"></script>`);
const read = (buf) => reader.evaluate(async ([s, base]) => {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.js`;
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    out.push(items.filter((i) => i.str.trim()).map((i) => ({ text: i.str, x: Math.round(i.transform[4]), y: Math.round(i.transform[5]) })));
  }
  return out;
}, [buf.toString('base64'), pdfjs]);
const find = (pages, text) => pages.flatMap((items, n) => items.filter((i) => i.text === text).map((i) => ({ ...i, n })))[0];

// ---- Summary, signatures and photo size ----
ok('small photos and nothing extra at first', eq(await kept(), ['', false, '', 'small']) && await page.isHidden('#checked-by'));
await page.click('#summary');
await page.keyboard.type('Line one');
ok('a summary alone can be cleared', await page.isVisible('#restart'));
await page.keyboard.press('Enter');
await page.keyboard.type('Line two');
ok('Enter starts a new line in the summary', await value('summary') === 'Line one\nLine two');
await page.fill('#title', 'Weekly walk');
await page.press('#title', 'Enter');
ok('but not in the title', await value('title') === 'Weekly walk' && await page.evaluate(() => document.activeElement === document.body));
await page.check('[value=portrait]');
await page.fill('#date', '2026-12-25');
await page.setInputFiles('#picker', ['dated.jpg', 'tall.jpg', 'tall.jpg', 'tall.jpg', 'dated.jpg', 'west.jpg', 'now.jpg']);
await ready(7);
await check();
await send();
let pages = await read(last().buf);
ok('seven photos on one page', pages.length === 1, pages.length);
ok('summary above the photos', find(pages, 'Summary').y > find(pages, 'Line one').y && find(pages, 'Line one').y > find(pages, 'Line two').y && find(pages, 'Line two').y > find(pages, '1').y);
ok('no signatures, the author stands under the title', !find(pages, 'Checked by') && pages[0].some((i) => i.text.includes('Prepared by Test User')));
ok('photos have numbers', ['1', '2', '3', '4', '5', '6', '7'].every((n) => find(pages, n)));

await page.click('#edit-report');
await page.check('#sign');
ok('asks who checks it', await page.isVisible('#checked-by'));
await page.fill('#checker', 'Dara');
await check();
await send();
pages = await read(last().buf);
const [prepared, checked] = [find(pages, 'Prepared by'), find(pages, 'Checked by')];
ok('still one page', pages.length === 1, pages.length);
ok('signatures side by side below the photos', prepared.y === checked.y && prepared.x === 30 && checked.x > 300 && prepared.y < find(pages, '7').y, JSON.stringify([prepared, checked, find(pages, '7')]));
ok('with names and a line for each', find(pages, 'Test User').x === 30 && find(pages, 'Dara').x === checked.x && pages[0].filter((i) => i.text === 'Signature and date').length === 2);
ok('the author is not there twice', !pages[0].some((i) => i.text.includes('Prepared by Test User')));
let saved = await details();
ok('saved with the report', eq([saved.overview, saved.sign, saved.checker, saved.size], ['Line one\nLine two', true, 'Dara', 'small']) && !('summary' in saved), JSON.stringify(saved).slice(0, 200));

await page.click('#edit-report');
await page.locator('#size label').nth(1).click();
await check();
ok('large photos take more pages', await count('#sheets button') === 3, await count('#sheets button'));
await page.click('#sheets button');
await send();
pages = await read(last().buf);
ok('signatures only on the last page', pages.length === 3 && find(pages, 'Checked by').n === 2 && find(pages, 'Summary').n === 0);

// ---- The last screen shows the report ----
const tick = () => page.evaluate(() => getComputedStyle(document.querySelector('.tick')).width);
const first = () => page.evaluate(() => { const [a, b] = ['#first-page img', '#sheets img'].map((q) => document.querySelector(q)); return Boolean(a?.naturalWidth) && a.src === b.src; });
ok('first page beside the tick', await first() && await tick() === '56px');
await page.waitForTimeout(700);
await page.screenshot({ path: '21-done.png' });
const before = sent.length;
await page.click('#first-page button');
await page.waitForSelector('#check:visible');
ok('a tap shows all pages', await count('#sheets button') === 3 && await page.evaluate(() => !document.querySelector('#sheets').classList.contains('large')));
ok('only to look at', await page.isHidden('#send') && await page.textContent('#check-title') === 'Your report' && await page.evaluate(() => window.backShown === 1));
await page.evaluate(() => window.back_());
ok('back to the last screen', await page.isVisible('#done') && await first() && sent.length === before);
await page.click('#done-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 1 && !document.querySelector('#history').inert);
await page.click('#history-back');
ok('still there after the list', await page.isVisible('#done') && await first());
await page.waitForTimeout(300);
await page.reload();
await page.waitForSelector('#done:visible');
ok('only the tick after closing', await count('#first-page img') === 0 && await tick() === '104px');
await page.click('#edit-report');
ok('kept after closing', eq(await kept(), ['Line one\nLine two', true, 'Dara', 'large']) && await page.isVisible('#checked-by'));
await check();
ok('the title is back', await page.textContent('#check-title') === 'Check the PDF' && await page.isVisible('#send'));
await page.click('#check-back');
ok('no old picture stays', await count('#first-page img') === 0 && await count('#sheets img') === 0);

// Sent before the pages are drawn, and when they cannot be drawn
await page.evaluate(() => {
  const real = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (done, ...args) {
    if (this.width < 1200) return real.call(this, done, ...args);
    if (window.broken) return done(null);
    return setTimeout(() => real.call(this, done, ...args), 1500);
  };
});
await page.click('#submit');
await page.click('#send');
await page.waitForSelector('#done:visible');
ok('the tick waits alone', await count('#first-page img') === 0);
await page.waitForSelector('#first-page img');
ok('then the page comes', await first());
await page.evaluate(() => { window.broken = true; });
await page.click('#edit-report');
await page.click('#submit');
await page.waitForFunction(() => document.querySelector('#check-status').textContent.includes('still send'));
await send();
ok('without pages there is only the tick', await count('#first-page img') === 0 && await page.isVisible('.tick'));

// ---- The next report, a copy and an older one ----
await page.click('#again');
await page.waitForSelector('#form:visible');
ok('a new report has no summary, the rest stays', eq(await kept(), ['', true, 'Dara', 'large']) && await page.isHidden('#restart'));
await page.uncheck('#sign');
await page.fill('#checker', '').catch(() => {});
await page.check('[value=small]');
await history();
await page.locator('#reports summary').first().click();
await page.locator('#reports .copy').first().click();
await page.waitForSelector('#form:visible');
ok('a copy has all of it', eq(await kept(), ['Line one\nLine two', true, 'Dara', 'large']) && await page.isVisible('#checked-by'));
await page.waitForTimeout(700);
await page.evaluate(() => new Promise((resolve) => {
  indexedDB.open('site-report').onsuccess = ({ target: { result: db } }) => {
    const store = db.transaction('draft', 'readwrite').objectStore('draft');
    store.get('current').onsuccess = ({ target: { result: draft } }) => {
      for (const key of ['summary', 'sign', 'checker', 'size']) delete draft[key];
      store.put(draft, 'current').onsuccess = resolve;
    };
  };
}));
await page.reload();
await page.waitForSelector('#form:visible');
ok('an unfinished report of the version before opens', eq(await kept(), ['', false, '', 'small']) && await count('#photos li') === 7 && await page.isHidden('#checked-by'));

// ---- Rectangle ----
await page.locator('.thumb').nth(0).click();
await page.click('#draw-open');
await page.check('#draw [value=rectangle]');
await page.check('#draw [value=blue]');
const board = await page.locator('#draw-marks').boundingBox();
const at = (x, y) => [board.x + board.width * x, board.y + board.height * y];
await page.mouse.click(...at(0.5, 0.5));
ok('a tap draws no rectangle', await count('#draw-marks path') === 0);
await page.mouse.move(...at(0.8, 0.6));
await page.mouse.down();
await page.mouse.move(...at(0.3, 0.4), { steps: 4 });
await page.mouse.up();
const path = await page.locator('#draw-marks path').getAttribute('d');
ok('drawn from corner to corner, in any direction', /^M (\d+) (\d+) H (\d+) V (\d+) H \1 Z$/.test(path), path);
await page.waitForTimeout(200);
await page.screenshot({ path: '21-draw.png' });
await page.click('#draw-undo');
ok('undo', await count('#draw-marks path') === 0);
await page.mouse.move(...at(0.2, 0.4));
await page.mouse.down();
await page.mouse.move(...at(0.7, 0.6), { steps: 4 });
await page.mouse.up();
await page.click('#draw-done');
const shape = await page.locator('#preview-marks path').getAttribute('d');
ok('on the large photo and the small one', await page.locator('#photos li:first-child .marks path').getAttribute('d') === shape);
await page.click('#sheet-close');
await page.waitForTimeout(700);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('#photos .marks path').length === 1);
ok('kept after closing', await page.locator('#photos .marks path').getAttribute('d') === shape);
await check();
await send();
saved = await details();
ok('sent', eq(saved.photos[0].marks.map(({ tool, color }) => [tool, color]), [['rectangle', 'blue']]));
await history();
await page.locator('#reports summary').first().click();
await page.locator('#reports .edit').first().click();
await page.waitForFunction(() => document.querySelectorAll('#photos .marks path').length === 1);
ok('comes back from the list', await page.locator('#photos .marks path').getAttribute('d') === shape);

// ---- Khmer ----
await page.check('[value=km]');
await page.fill('#summary', 'សសរជាន់ទី 3 រួចរាល់ហើយ។');
await page.check('#sign');
ok('Khmer labels', await page.getAttribute('[value=large]', 'aria-label') === 'រូបថតធំ' && (await page.textContent('#checked-by span')) === 'ពិនិត្យដោយ');
await check();
await send();
ok('Khmer report', (await page.getAttribute('#first-page button', 'aria-label')) === 'បង្ហាញរបាយការណ៍' && (await read(last().buf)).length >= 1);
ok('no page errors', !errs.length, errs.join());
summary();
await b.close();
srv.close();
