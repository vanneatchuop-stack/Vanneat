import http from 'node:http';import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {pack,call,hook,login,sent,state,env,ok,summary} from './common.mjs';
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
const stamp=async i=>{await page.locator('.thumb').nth(i).click();const x=await page.textContent('#sheet-stamp');if(i===0){await page.waitForTimeout(300);await page.screenshot({path:'6-stamp.png'})}await page.click('#sheet-close');return x};
const loc=()=>page.inputValue('#location'),status=()=>page.textContent('#status'),idle=()=>page.waitForFunction(()=>!document.querySelector('#locate').disabled);
await page.click('#locate');await page.waitForFunction(()=>document.querySelector('#location').value);ok('fills the real place',(await loc())==='Street 12, Sangkat Chraoy Chongvar Ti Muoy, Khan Chraoy Chongvar, Phnom Penh');ok('credits the map',(await status()).includes('OpenStreetMap'));ok('whole place is visible',await page.evaluate(()=>{const e=document.querySelector('#location');return e.scrollHeight<=e.clientHeight+1&&e.clientHeight>40}));
await page.screenshot({path:'10-place.png'});
await page.waitForTimeout(600);await page.reload();await page.waitForSelector('#form:visible');ok('place is saved',(await loc()).startsWith('Street 12'));
await page.check('[value=km]');await page.click('#locate');await idle();ok('khmer place',(await loc()).startsWith('ភូមិព្រៃទា, សង្កាត់'),await loc());await page.screenshot({path:'10-place-km.png'});await page.check('[value=en]');
state.map='down';await page.click('#locate');await idle();ok('falls back to the position',(await loc())==='11.56210, 104.91600'&&(await status()).includes('exact position'));state.map='sea';await page.fill('#location','');await page.click('#locate');await idle();ok('nameless place gives the position',(await loc())==='11.56210, 104.91600');state.map=null;
await page.evaluate(()=>{window.deny=true});await page.fill('#location','Typed');await page.click('#locate');await idle();ok('refused: explained, text kept',(await loc())==='Typed'&&await page.locator('#status.error').count()===1);await page.screenshot({path:'10-denied.png'});
await page.evaluate(()=>{window.deny=false;Telegram.WebApp.LocationManager.getLocation=f=>{window.answer=()=>f({latitude:11.5,longitude:104.9})}});
await page.click('#locate');await page.waitForFunction(()=>window.answer);ok('busy while looking',await page.isDisabled('#locate')&&(await status()).includes('Finding'));await page.fill('#location','Block 7');await page.evaluate(()=>answer());await idle();ok('typed text is never overwritten',(await loc())==='Block 7');
await page.evaluate(()=>{window.answer=null});await page.fill('#title','Where');await page.setInputFiles('#picker','plain.jpg');await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===1&&!document.querySelector('#submit').disabled);await page.click('#locate');await page.waitForFunction(()=>window.answer);
await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');await page.evaluate(()=>answer());await idle();ok('sent report stays as sent',(await loc())==='Block 7'&&await page.isVisible('#done'));
await page.click('#edit-report');await page.fill('#location','');await page.evaluate(()=>{Telegram.WebApp.isVersionAtLeast=()=>false});await page.click('#locate');await idle();ok('old Telegram is explained',(await loc())===''&&await page.locator('#status.error').count()===1);
for(const [f,v] of [['en','Street 12, Sangkat Chraoy Chongvar Ti Muoy, Khan Chraoy Chongvar, Phnom Penh'],['km','ផ្លូវ១២, សង្កាត់ជ្រោយចង្វារទី ១, ខណ្ឌជ្រោយចង្វារ, រាជធានីភ្នំពេញ']]){await page.check('[value='+f+']');await page.fill('#author','Construction Supervisor Test User');await page.fill('#location',v);await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');writeFileSync('place-'+f+'.pdf',sent.filter(x=>x.buf).at(-1).buf);await page.click('#edit-report')}
await page.setViewportSize({width:320,height:720});await page.evaluate(()=>{const b=document.querySelector('#locate').getBoundingClientRect(),i=document.querySelector('#location').getBoundingClientRect();window.fit=b.right<=innerWidth&&b.width>=44&&b.height>=44&&document.documentElement.scrollWidth<=innerWidth});ok('fits a small phone',await page.evaluate(()=>fit));
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
