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
const page=await ctx.newPage();page.setDefaultTimeout(8000);const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto(url);await page.waitForSelector('#form:visible');
const last=()=>sent.filter(x=>x.buf).at(-1),ready=n=>page.waitForFunction(n=>document.querySelectorAll('#photos li').length===n&&!document.querySelector('#submit').disabled,n);
const send=async()=>{await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible')},chip=i=>page.locator('#photos .status').nth(i),all=()=>page.locator('#photos .status').allTextContents(),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const history=async()=>{await page.locator('#open-history:visible,#done-history:visible').click();await page.waitForFunction(()=>document.querySelectorAll('#reports li').length>0&&!document.querySelector('#history').inert);return page.locator('#reports li')};
const names=()=>page.locator('#logos .logo').count(),label=s=>page.getAttribute(s,'aria-label');

// ---- The PDF before it is sent ----
const pdfjs='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';const reader=await b.newPage();await reader.setContent(`<script src="${pdfjs}pdf.min.js"></script>`);
const shots=()=>page.evaluate(()=>Promise.all([...document.querySelectorAll('#sheets img')].map(async i=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/png')})));
// How much of each page differs from the real PDF, in 6-pixel blocks, so that softer edges do not count.
const compare=(buf,imgs,name)=>reader.evaluate(async([s,imgs,base])=>{pdfjsLib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.js';const d=await pdfjsLib.getDocument({data:Uint8Array.from(atob(s),c=>c.charCodeAt(0))}).promise,out=[];
 for(let n=1;n<=d.numPages;n++){const g=await d.getPage(n),v=g.getViewport({scale:2.5}),c=document.createElement('canvas');c.width=Math.round(v.width);c.height=Math.round(v.height);const x=c.getContext('2d');await g.render({canvasContext:x,viewport:v}).promise;
  const i=new Image();i.src=imgs[n-1];await i.decode();const c2=document.createElement('canvas');c2.width=c.width;c2.height=c.height;const y=c2.getContext('2d');y.drawImage(i,0,0);
  const small=t=>{const k=document.createElement('canvas');k.width=Math.round(c.width/6);k.height=Math.round(c.height/6);const z=k.getContext('2d');z.imageSmoothingQuality='high';z.drawImage(t,0,0,k.width,k.height);return z.getImageData(0,0,k.width,k.height).data};
  const a=small(c),b=small(c2);let far=0,max=0;for(let j=0;j<a.length;j+=4){const e=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]));max=Math.max(max,e);if(e>40)far++}
  out.push({same:i.naturalWidth===c.width&&i.naturalHeight===c.height,far:+(far/(a.length/4)*100).toFixed(3),max,png:n===1?c.toDataURL('image/png').split(',')[1]:0})}return{n:d.numPages,out}},[buf.toString('base64'),imgs,pdfjs]).then(r=>{writeFileSync(`prev-${name}-pdf.png`,Buffer.from(r.out[0].png,'base64'));writeFileSync(`prev-${name}-app.png`,Buffer.from(imgs[0].split(',')[1],'base64'));r.out.forEach(o=>delete o.png);return r});
const drawn=n=>page.waitForFunction(n=>{const i=[...document.querySelectorAll('#sheets img')];return i.length===n&&i.every(x=>x.src&&x.complete&&x.naturalWidth)},n);

import {PDFDocument} from './project/node_modules/pdf-lib/cjs/index.js';
// ---- Text and pictures on a photo ----
const S='#draw-marks',count=q=>page.locator(q).count(),box=()=>page.locator(S).evaluate(e=>{const m=e.getScreenCTM(),v=e.viewBox.baseVal;return{x:m.e,y:m.f,k:m.a,w:v.width,h:v.height}});
const frame=()=>page.locator(S+' .frame').evaluate(e=>['x','y','width','height'].map(a=>+e.getAttribute(a)));
const drag=async(from,to)=>{const b=await box(),p=([x,y])=>[b.x+x*b.k,b.y+y*b.k];await page.mouse.move(...p(from));await page.mouse.down();if(to)await page.mouse.move(...p(to),{steps:5});await page.mouse.up()},tap=p=>drag(p);
await page.fill('#title','On photos');await page.fill('#date','2026-12-25');await page.setInputFiles('#picker',['dated.jpg','tall.jpg']);await ready(2);
await page.locator('.thumb').nth(0).click();ok('three buttons beside each other',eq(await page.locator('.photo-tools button,.photo-tools input').evaluateAll(a=>a.map(e=>e.getAttribute('aria-label'))),['Add text','Add a picture','Draw']));await page.waitForTimeout(500);await page.screenshot({path:'20-sheet.png'});
await page.click('#text-open');await page.waitForSelector('#words[open]');ok('ready to type',await page.evaluate(()=>document.activeElement.id==='words-text'));await page.evaluate(()=>back_());ok('back closes only the words',await page.evaluate(()=>!document.querySelector('#words').open&&document.querySelector('#draw').open&&backShown===1));ok('nothing added',await count(S+' .label')===0);
await page.click('#draw-text');await page.fill('#words-text','Front door');await page.screenshot({path:'20-words.png'});await page.click('#words-form button');await page.waitForSelector(S+' .label');ok('text is on the photo',(await page.textContent(S+' .label'))==='Front door'&&await count(S+' .frame')===1);let f=await frame();{const b=await box();ok('in the middle',Math.abs(f[0]+f[2]/2-b.w/2)<2&&Math.abs(f[1]+f[3]/2-b.h/2)<2)}
ok('letters fit the label',await page.locator(S+' .label text').evaluate(t=>{const a=t.getBBox(),b=t.previousSibling.getBBox();return a.x>b.x&&a.x+a.width<b.x+b.width+1&&Math.abs((a.x-b.x)-(b.x+b.width-a.x-a.width))<4}));
await drag([f[0]+f[2]/2,f[1]+f[3]/2],[f[2]/2+40,f[3]/2+30]);let g=await frame();ok('moves',Math.abs(g[0]-40)<3&&Math.abs(g[1]-30)<3&&Math.abs(g[2]-f[2])<1,g.join());
await drag([g[0]+g[2],g[1]+g[3]],[g[0]+g[2]*1.6,g[1]+g[3]*1.6]);let h=await frame();ok('gets larger in the same shape',Math.abs(h[2]/g[2]-1.6)<.05&&Math.abs(h[2]/h[3]-g[2]/g[3])<.02,(h[2]/g[2]).toFixed(2));
await drag([h[0]+h[2]/2,h[1]+h[3]/2],[2000,2000]);{const b=await box();h=await frame();ok('stays inside the photo',Math.abs(h[0]+h[2]-b.w)<1&&Math.abs(h[1]+h[3]-b.h)<1)}
await drag([h[0]+h[2],h[1]+h[3]],[h[0]+1,h[1]+1]);h=await frame();ok('smaller, but never too small, from a handle at the very edge',Math.abs(Math.min(h[2],h[3])-50)<.5,h.join());await page.click('#draw-undo');await page.click('#draw-undo');ok('undo goes back a step',await count(S+' .label')===1&&await count(S+' .frame')===0);
// Change the words and the colour of a text that is already there
{const r=await page.locator(S+' .label rect').evaluate(e=>['x','y','width','height'].map(a=>+e.getAttribute(a)));const c=[r[0]+r[2]/2,r[1]+r[3]/2];await tap(c);ok('a tap selects it',await count(S+' .frame')===1&&await count(S+' path:not(.grip path)')===0);await tap(c);await page.waitForSelector('#words[open]');ok('a second tap opens the words',await page.inputValue('#words-text')==='Front door');await page.fill('#words-text','ទ្វារខាងមុខ\nFront door, 2 m');await page.click('#words-form button');await page.waitForFunction(()=>document.querySelectorAll('#draw-marks .label tspan').length===2);await page.check('#draw [value=yellow]');ok('colour changes',await page.locator(S+' .label rect').getAttribute('fill')==='#ffd60a')}
f=await frame();await drag([f[0]+f[2]/2,f[1]+f[3]/2],[f[2]/2+90,f[3]/2+70]);
// Draw over it, and a long text
await page.check('#draw [value=arrow]');await page.check('#draw [value=red]');await drag([700,600],[500,400]);ok('arrow, and the text is let go',await count(S+' .frame')===0&&await count(S+' path')===1);
await page.click('#draw-text');await page.fill('#words-text','A much longer text that has to be broken into several lines so that it stays on the photo');await page.click('#words-form button');await page.waitForFunction(()=>document.querySelectorAll('#draw-marks .label').length===2);h=await frame();{const b=await box();ok('long text is broken up',await count(S+' .label:nth-of-type(2) tspan, '+S+' .label:last-of-type tspan')>=2&&h[2]<=b.w*.93,h.join())}
// Take one away
await tap([h[0],h[1]]);ok('× removes it',await count(S+' .label')===1&&await count(S+' .frame')===0);await page.click('#draw-undo');ok('undo brings it back',await count(S+' .label')===2);await page.click('#draw-undo');
// Picture
await page.setInputFiles('#draw-picture','bad.jpg');await page.waitForTimeout(300);ok('a bad picture changes nothing',await count(S+' .picture')===0);
await page.setInputFiles('#draw-picture','logo.png');await page.waitForSelector(S+' .picture image');f=await frame();ok('picture added and selected',f[2]>200);await drag([f[0]+f[2]/2,f[1]+f[3]/2],[f[2]/2+20,620]);await page.waitForTimeout(200);await page.screenshot({path:'20-draw.png'});g=await frame();
await page.click('#draw-done');ok('shown on the large photo and the small one',await count('#preview-marks .label')===1&&await count('#preview-marks .picture')===1&&await count('#photos li:nth-child(1) .marks .picture')===1&&await count('#preview-marks .frame')===0);
await page.click('#next');await page.setInputFiles('#picture-open','wide.jpg');await page.waitForSelector(S+' .picture image');ok('picture button on the large photo',await page.evaluate(()=>document.querySelector('#draw').open));await page.click('#draw-text');await page.fill('#words-text','ជាន់ទី២');await page.click('#words-form button');await page.waitForSelector(S+' .label');f=await frame();await drag([f[0]+f[2]/2,f[1]+f[3]/2],[f[0]+f[2]/2,900]);await page.click('#draw-done');await page.click('#sheet-close');
// Kept, printed, and the same in the preview
await page.waitForTimeout(700);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#photos .picture').length===2&&document.querySelectorAll('#photos .label').length===2);ok('kept after closing',true);await page.evaluate(()=>scrollTo(0,99999));await page.waitForTimeout(200);await page.screenshot({path:'20-cards.png'});
await page.click('#submit');await page.waitForSelector('#check:visible');await drawn(1);const p1=await shots();await page.click('#send');await page.waitForSelector('#done:visible');const buf=last().buf;writeFileSync('marks.pdf',buf);let c=await compare(buf,p1,'marks');ok('preview is the PDF',c.out.every(o=>o.same&&o.far<.25),JSON.stringify(c.out));
const saved=JSON.parse((await env.dir.reports(42,[],Date.now()+1e4,1).then(r=>env.dir.report(r[0].id))).details);ok('pictures are kept in the PDF only',!JSON.stringify(saved).includes('jpeg')&&JSON.stringify(saved).length<5000,JSON.stringify(saved).length);
// Open it again from the list
const rows=await history();await rows.nth(0).locator('summary').click();await rows.nth(0).locator('.edit').click();await page.waitForSelector('#form:visible');await page.waitForFunction(()=>document.querySelectorAll('#photos .picture').length===2);
const back=await page.evaluate(async()=>{const o=[];for(const v of document.querySelectorAll('#photos .marks')){const x=new Image();x.src=v.querySelector('image').getAttribute('href');await x.decode();o.push([v.querySelectorAll('.label').length,v.querySelectorAll('path').length,x.naturalWidth/x.naturalHeight])}return o});const wideOk=Math.abs(back[1][2]-back[0][2])>.3;ok('comes back as it was, each picture on its own photo',back.length===2&&eq(back.map(x=>x.slice(0,2)),[[1,1],[1,0]])&&Math.abs(back[0][2]-3)<.05&&wideOk,JSON.stringify(back));
await page.click('#submit');await page.waitForSelector('#check:visible');await drawn(1);const p2=await shots();ok('and prints the same again',p1.length===p2.length);c=await compare(buf,p2,'marks2');ok('second PDF looks like the first',c.out.every(o=>o.far<1.5),JSON.stringify(c.out));
ok('no page errors',!errs.length,errs.join());summary();await b.close();srv.close();
