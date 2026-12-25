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

import {PDFDocument} from './project/node_modules/pdf-lib/cjs/index.js';
// The report date at the bottom left of every page
const reader=await b.newPage();await reader.setContent('<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>');
const read=buf=>reader.evaluate(async s=>{pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const d=await pdfjsLib.getDocument({data:Uint8Array.from(atob(s),c=>c.charCodeAt(0))}).promise;const out=[];for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i),v=p.getViewport({scale:1}),c=await p.getTextContent();const low=c.items.filter(t=>t.transform[5]<50&&t.str.trim());const cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;const x=cv.getContext('2d');await p.render({canvasContext:x,viewport:v}).promise;const ink=x.getImageData(28,v.height-40,v.width/3,24).data;let n=0;for(let j=0;j<ink.length;j+=4)if(ink[j]<150)n++;out.push({low:low.map(t=>[t.str,Math.round(t.transform[4]),Math.round(t.transform[4]+t.width)]),n,w:Math.round(v.width)})}return out},buf.toString('base64'));
await page.fill('#title','Opening day');await page.fill('#date','2026-12-25');await page.setInputFiles('#picker',Array(7).fill('dated.jpg'));await ready(7);
const save=async n=>{const d=await PDFDocument.load(last().buf);writeFileSync(n+'.pdf',last().buf);for(let i=0;i<d.getPageCount();i++){const o=await PDFDocument.create();o.addPage((await o.copyPages(d,[i]))[0]);writeFileSync(n+'-'+(i+1)+'.pdf',await o.save())}};
for(const paper of ['portrait','landscape']){await page.check(`[value=${paper}]`);await send();const r=await read(last().buf);ok(paper+' date left, page right, on both pages',r.length===2&&r.every((p,i)=>p.low.length===2&&p.low.some(([s,x])=>s==='25 December 2026'&&x===30)&&p.low.some(([s,,e])=>s===`Page ${i+1} of 2`&&e===p.w-30)),JSON.stringify(r));await save('foot-'+paper);await page.click('#edit-report')}
await page.check('[value=km]');await send();{const r=await read(last().buf);ok('Khmer date',r.length===2&&r.every(p=>p.n>60),JSON.stringify(r));await save('foot-km')}await page.click('#edit-report');
await page.check('[value=en]');await page.fill('#date','');await send();{const r=await read(last().buf);ok('no date, nothing shown',r.every(p=>p.low.length===1&&p.n===0),JSON.stringify(r))}
ok('no errors',!errs.length,errs.join());summary();await b.close();srv.close();
