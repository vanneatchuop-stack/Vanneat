import http from 'node:http';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {pack,call,hook,login,sent,state,env,ok,summary,pdfReader} from './common.mjs';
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
const page=await ctx.newPage();page.setDefaultTimeout(8000);const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto(url);await page.waitForSelector('#form:visible');
const last=()=>sent.filter(x=>x.buf).at(-1),ready=n=>page.waitForFunction(n=>document.querySelectorAll('#photos li').length===n&&!document.querySelector('#submit').disabled,n);
const send=async()=>{await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible')},chip=i=>page.locator('#photos .status').nth(i),all=()=>page.locator('#photos .status').allTextContents(),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const history=async()=>{await page.locator('#open-history:visible,#done-history:visible').click();await page.waitForFunction(()=>document.querySelectorAll('#reports li').length>0&&!document.querySelector('#history').inert);return page.locator('#reports li')};
const names=()=>page.locator('#logos .logo').count(),label=s=>page.getAttribute(s,'aria-label');

import { PDFDocument, PDFName } from './project/node_modules/pdf-lib/cjs/index.js';
// At the bottom of every page: the name of the file, the page number in the middle, and the date
const reader = await pdfReader(b);
const read = (pdf) => reader.evaluate(async (data) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const sheet = await doc.getPage(n);
    const { width } = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({ scale: 3 });
    const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
    const c = canvas.getContext('2d');
    await sheet.render({ canvasContext: c, viewport }).promise;
    const words = (await sheet.getTextContent()).items.filter((i) => i.transform[5] < 45 && i.str.trim())
      .map((i) => ({ text: i.str.replaceAll('\u200b', ''), left: i.transform[4], right: i.transform[4] + i.width, y: i.transform[5], size: Math.hypot(i.transform[2], i.transform[3]) }))
      .sort((one, other) => one.left - other.left || other.y - one.y);
    // Where something is drawn there: the first and the last point, from the left, in each of these parts
    const drawn = [];
    const { data: dots } = c.getImageData(0, canvas.height - 45 * 3, canvas.width, 45 * 3);
    for (let x = 0; x < canvas.width; x++) {
      let dark = false;
      for (let y = 0; y < 45 * 3 && !dark; y++) dark = dots[(y * canvas.width + x) * 4] < 170;
      if (!dark) continue;
      const last = drawn.at(-1);
      if (last && x / 3 - last[1] < 12) last[1] = x / 3;
      else drawn.push([x / 3, x / 3]);
    }
    pages.push({ words, width, drawn });
  }
  return pages;
}, pdf.toString('base64'));
const near = (one, other, most = 1) => Math.abs(one - other) <= most;
const texts = ({ words }) => words.map(({ text }) => text);
// The three parts stand on one line, at the left edge, in the middle and at the right edge.
const inPlace = ({ words: [name, number, date], width }) => near(name.left, 30) && near(number.left + number.right, width, 2) && (!date || near(date.right, width - 30))
  && [number, date].every((part) => !part || near(part.y, name.y));
const send3 = async () => { await send(); const pages = await read(last().buf); await page.click('#edit-report'); return pages; };
await page.fill('#title', 'Opening day');
await page.fill('#date', '2026-12-25');
await page.setInputFiles('#picker', Array(7).fill('dated.jpg'));
await ready(7);
for (const paper of ['portrait', 'landscape']) {
  await page.check(`[value=${paper}]`);
  const pages = await send3();
  ok(`${paper}: name, page and date on both pages`, pages.length === 2 && pages.every((sheet, i) => eq(texts(sheet), ['2026-12-25 Opening day 001', `Page ${i + 1} of 2`, '25 December 2026']) && inPlace(sheet)), JSON.stringify(pages));
  ok(`${paper}: the name of the file that was sent`, last().name === `${texts(pages[0])[0]}.pdf`, last().name);
}
await page.fill('#date', '');
let pages = await send3();
ok('without a date', pages.every((sheet, i) => eq(texts(sheet), ['Opening day 001', `Page ${i + 1} of 2`]) && inPlace(sheet)), JSON.stringify(pages));

// Khmer, where the words are pictures
await page.fill('#date', '2026-12-25');
await page.check('[value=km]');
await page.fill('#project', 'អគារមាត់ទន្លេ');
pages = await send3();
ok('Khmer', pages.length === 2 && pages.every((sheet) => sheet.words.length === 3 && sheet.words.every(({ y }) => near(y, sheet.words[0].y)) && /^2026-12-25 អគារមាត់ទន្លេ Opening day 001$/.test(texts(sheet)[0]) && /ធ្នូ/.test(texts(sheet)[2])), JSON.stringify(pages.map(texts)));
ok('drawn in the same places', pages.every(({ drawn, width }) => drawn.length === 3 && near(drawn[0][0], 30, 2) && near(drawn[1][0] + drawn[1][1], width, 4) && near(drawn[2][1], width - 30, 3)), JSON.stringify(pages.map(({ drawn }) => drawn)));
const pictures = (await PDFDocument.load(last().buf)).getPages()
  .map(({ node }) => node.Resources().lookup(PDFName.of('XObject')).entries().map(([, ref]) => String(ref)));
ok('the same picture of the name and the date on every page', pictures[0].filter((ref) => pictures[1].includes(ref)).length === 2, JSON.stringify(pictures));

// Long names: two lines, smaller letters, and at last without some letters in the middle
await page.check('[value=en]');
await page.check('[value=portrait]');
await page.click('details.panel summary');
const long = async (project, title, number, suffix) => {
  for (const [field, value] of Object.entries({ project, title, number, suffix })) await page.fill(`#${field}`, value);
  const [{ words, drawn }] = await send3();
  const at = words.findIndex(({ text }) => /^(Page|ទំព័រ)/.test(text));
  const name = words.filter((_, i) => i < at);
  return { name, text: name.map(({ text }) => text).join(' '), fits: name.every(({ right, y }) => right < words[at].left - 10 && y > 14 && y < 42), size: Math.round(name[0].size * 10) / 10, drawn };
};
const two = await long('Riverside Tower, building B and the car park', 'Weekly progress of the drainage', '012', '_CVN');
ok('two lines', two.name.length === 2 && two.size === 8 && two.fits && `${two.text}.pdf` === last().name, JSON.stringify(two));
const small = await long('Riverside Tower, building B and the car park on the east side', 'Weekly progress of the drainage and the roof', '012', '_CVN');
ok('smaller letters', small.name.length === 2 && small.size === 7 && small.fits && `${small.text}.pdf` === last().name, JSON.stringify(small));
const short = await long('Riverside Tower, building B and the car park on the east side', 'Weekly progress of the structural works, the drainage and the electrical installations of the second phase', 'RT-B-2026-0012', '_CVN');
ok('shortened in the middle', short.name.length === 2 && short.size === 6 && short.fits && /^2026-12-25 Riverside Tower.*… .*RT-B-2026-0012_CVN$/.test(short.text), JSON.stringify(short));
await page.check('[value=km]');
const khmer = await long('អគាររីវើសាយ', 'ការត្រួតពិនិត្យគុណភាពការងារសាងសង់អគារពាណិជ្ជកម្ម', '012', '_CVN');
ok('a long name in Khmer', khmer.name.length === 2 && khmer.fits && khmer.drawn.length === 3 && khmer.drawn[0][1] < khmer.drawn[1][0] - 10, JSON.stringify(khmer.drawn));

// The symbols for the two kinds of paper show the places of the photos.
const places = () => page.evaluate(() => [...document.querySelectorAll('#paper .places')].map((path) => {
  const boxes = path.getAttribute('d').split('z').filter(Boolean).map((box) => box.match(/M([\d.]+) ([\d.]+)/).slice(1).map(Number));
  const { x, y, width, height } = path.getBBox();
  const sheet = path.previousElementSibling.getBBox();
  const inside = x > sheet.x && y > sheet.y && x + width < sheet.x + sheet.width && y + height < sheet.y + sheet.height;
  return [new Set(boxes.map(([left]) => left)).size, new Set(boxes.map(([, top]) => top)).size, inside].join('x');
}));
const shown = {};
for (const n of [2, 3, 4, 6, 8]) {
  await page.check(`#per-page [value="${n}"]`);
  shown[n] = await places();
}
ok('the paper shows its places', eq(shown, { 2: ['1x2xtrue', '2x1xtrue'], 3: ['1x3xtrue', '3x1xtrue'], 4: ['2x2xtrue', '2x2xtrue'], 6: ['2x3xtrue', '3x2xtrue'], 8: ['2x4xtrue', '4x2xtrue'] }), JSON.stringify(shown));
ok('no errors',!errs.length,errs.join());summary();await b.close();srv.close();
