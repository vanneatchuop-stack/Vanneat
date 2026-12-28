import http from 'node:http';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {pack,call,hook,login,sent,state,env,ok,summary,tick,ticked} from './common.mjs';
const P='./project',good=login(42),user=JSON.stringify({id:42,first_name:'Test',last_name:'User'});
state.members={'-100':{42:'member'},'-200':{42:'member'}};
await hook({message:{chat:{id:42,type:'private'},from:{id:42},text:'/start own-code1'}});
for(const [id,title] of [[-100,'Site team'],[-200,'ក្រុមការងារ']])await hook({my_chat_member:{chat:{id,title,type:'supergroup'},from:{id:42},new_chat_member:{status:'member'}}});
// Browser
const types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',ttf:'font/ttf'};
const srv=http.createServer(async(q,r)=>{const p=q.url==='/'?'/index.html':q.url;
 if(q.method==='GET'&&existsSync(P+'/app/public'+p)){r.setHeader('content-type',types[p.split('.').pop()]);return r.end(readFileSync(P+'/app/public'+p))}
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
await page.fill('#title','Site walk');await page.fill('#project','Riverside Tower');await page.setInputFiles('#picker',['dated.jpg','tall.jpg','wide.jpg']);await ready(3);
ok('no status on the photos',await page.locator('.status,[data-status]').count()===0&&!(await page.textContent('#photos')).includes('Status'));
await page.locator('.thumb').nth(0).click();await page.waitForTimeout(500);await page.screenshot({path:'15-sheet.png'});ok('nor on the large photo',await page.locator('#sheet [id*=status]').count()===0&&await page.isVisible('#draw-open'));await page.click('#sheet-close');
await tick(page,'Site team');await page.fill('#number','S-0');await send();writeFileSync('status-none.pdf',last().buf);ok('group message',sent.at(-1).caption==='Site walk\nRiverside Tower  |  S-0',JSON.stringify(sent.at(-1).caption));
// Sent and saved while there still was a status
await env.dir.saveReport({id:'old',userId:42,groups:[],number:'O-1',title:'Old one',date:'2026-12-01',author:'Test',fileId:'FILE1',details:JSON.stringify({location:'A',open:2,fixed:1,project:'P',summary:'2 open, 1 fixed',photos:[{caption:'c',status:'open'},{caption:'d',status:'open'},{caption:'e',status:'fixed'}]})});
let rows=await history();ok('old report shows none',!/open|fixed/i.test(await rows.nth(0).textContent()),await rows.nth(0).textContent());await rows.nth(0).locator('summary').click();const n=sent.length;await rows.nth(0).locator('.send').click();await page.waitForFunction(()=>!document.querySelector('#history').inert);ok('sent again without',sent.length===n+1&&sent.at(-1).caption==='Old one\nP  |  O-1',sent.at(-1).caption);
await rows.nth(0).locator('.copy').click();await page.waitForSelector('#form:visible');ok('old report opens',(await page.locator('#photos textarea').evaluateAll(a=>a.map(e=>e.value).join()))==='c,d,e');ok('its old kind of summary is left out',await page.inputValue('#summary')==='');await send();const d=JSON.parse((await env.dir.reports(42,[],Date.now()+1e4,1).then(r=>env.dir.report(r[0].id))).details);ok('and is sent without',!JSON.stringify(d).includes('status')&&!('open' in d),JSON.stringify(d).slice(0,200));
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
