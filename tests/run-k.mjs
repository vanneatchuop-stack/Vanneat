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
const last=()=>sent.filter(x=>x.buf).at(-1),ready=n=>page.waitForFunction(n=>document.querySelectorAll('#photos li').length===n&&!document.querySelector('#submit').disabled,n);
const send=async()=>{await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible')},chip=i=>page.locator('#photos .status').nth(i),all=()=>page.locator('#photos .status').allTextContents(),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const history=async()=>{await page.locator('#open-history:visible,#done-history:visible').click();await page.waitForFunction(()=>document.querySelectorAll('#reports li').length>0&&!document.querySelector('#history').inert);return page.locator('#reports li')};
const names=()=>page.locator('#logos .logo').count(),label=s=>page.getAttribute(s,'aria-label');
// Icons without words still have a name
ok('title',await page.title()==='Photo Report'&&await page.textContent('h1')==='Photo report');
ok('icons only',(await page.evaluate(()=>['.pages','.add','#paper'].map(s=>document.querySelector(s).textContent.trim()).join('')))==='');
ok('icons have names',eq([await label('#logo-file'),await label('#open-history'),await label('#open-members'),await label('#camera'),await label('#picker'),await label('[value=portrait]')],['Add a logo','Sent reports','Members','Take photo','Choose photos','Portrait']));
ok('photos per page',await label('#per-page')==='Photos per page'&&eq(await page.locator('#per-page label:visible').allTextContents(),['2','4','6','8','12']));
// Logos
await page.setInputFiles('#logo-file','logo.png');await page.waitForFunction(()=>document.querySelectorAll('#logos .logo').length===1);await page.setInputFiles('#logo-file',['logo-tall.png','logo.png','logo-tall.png']);await page.waitForFunction(()=>document.querySelectorAll('#logos .logo').length===3);ok('three at most',await page.isHidden('#add-logo')&&(await page.textContent('#status')).includes('3 logos'),await page.textContent('#status'));
await page.waitForTimeout(400);await page.screenshot({path:'17-top.png'});
await page.fill('#title','Weekly progress on the new school building');await page.fill('#project','Market Street School');await page.fill('#number','L-1');await page.fill('#date','2026-01-05');await page.setInputFiles('#picker',['dated.jpg']);await ready(1);
await page.check('[value=portrait]');await send();writeFileSync('logos-p.pdf',last().buf);
await page.click('#edit-report');await page.check('[value=landscape]');await send();writeFileSync('logos-l.pdf',last().buf);
await page.reload();await page.waitForSelector('#done:visible');await page.click('#again');await page.waitForSelector('#form:visible');ok('logos kept',await names()===3);
await page.locator('#logos .logo').nth(1).click();ok('one removed',await names()===2&&await page.isVisible('#add-logo'));
await page.waitForTimeout(600);
const old=()=>page.evaluate(()=>new Promise(r=>{const q=indexedDB.open('site-report',1);q.onsuccess=()=>{const s=q.result.transaction('draft','readwrite').objectStore('draft'),g=s.get('current');g.onsuccess=()=>{const {logos,...d}=g.result;s.put({...d,logo:logos[0]},'current').onsuccess=()=>{q.result.close();r()}}}}));
await old();await page.reload();await page.waitForSelector('#form:visible');ok('the one logo from before is kept',await names()===1);
await page.setInputFiles('#logo-file','bad.jpg');await page.waitForFunction(()=>document.querySelector('#status').textContent);ok('bad logo',await names()===1&&(await page.textContent('#status')).includes('could not be opened'));
// Search
const add=async(id,o)=>{await new Promise(r=>setTimeout(r,2));return env.dir.saveReport({userId:42,groups:[],number:'',title:'',date:'',author:'',fileId:'f',id,...o,details:JSON.stringify({photos:[],...o.details})})};
for(let i=0;i<35;i++)await add('f'+i,{number:'F-'+String(i).padStart(3,'0'),title:'Filler',date:'2025-03-0'+(i%9+1),author:'Dara'});
await add('k1',{number:'RST-7',title:'វឌ្ឍនភាពការងារប្រចាំ\u200bសប្តាហ៍នៅជាន់ទីពីរនៃអគារសាលារៀនថ្មី',date:'2026-12-25',author:'សុខា',details:{project:'គម្រោងសាលារៀន',location:'Phnom Penh'}});await add('x1',{userId:77,number:'SECRET-1',title:'Weekly progress someone else',date:'2026-01-05'});await add('p1',{number:'50%_a',title:"It's 100% done \\ ok",date:'2024-02-29'});
await page.click('#open-history');await page.waitForSelector('#search-box:visible');const n=()=>page.locator('#reports li').count();ok('first page',await n()===30&&await page.isVisible('#older'));
const find=async(q,want)=>{const answered=page.waitForResponse('**/api/history');await page.fill('#search',q);await(await answered).finished();await page.waitForTimeout(60);const got=await page.locator('#reports .name').allTextContents();ok('search '+JSON.stringify(q),want(got),got.length+' '+(got[0]??''))};
const only=t=>g=>g.length===1&&g[0].startsWith(t);
await find('school',only('Weekly progress on'));await find('MARKET street',only('Weekly progress on'));await find('l-1',only('Weekly progress on'));await find('5/1/2026',only('Weekly progress on'));await find('05/01/2026',only('Weekly progress on'));await find('2026-01-05',only('Weekly progress on'));await find('weekly 05/01',only('Weekly progress on'));await find('weekly 06/01',g=>!g.length);
ok('says that nothing matches',(await page.textContent('#history-status')).includes('No report matches “weekly 06/01”'),await page.textContent('#history-status'));await page.screenshot({path:'17-nomatch.png'});
await find('សប្តាហ៍នៅជាន់ទីពីរនៃអគារសាលារៀន',only('វឌ្ឍនភាព'));await find('គម្រោងសាលារៀន 25/12',only('វឌ្ឍនភាព'));await find('SECRET',g=>!g.length);await find('100%',only("It's"));await find('%',only("It's"));await find('_',only("It's"));await find("'",only("It's"));await find('\\',only("It's"));
await find('filler',g=>g.length===30);await page.click('#older');await page.waitForFunction(()=>document.querySelectorAll('#reports li').length===35);ok('older ones that match',await page.isHidden('#older'));await find('F-034 dara',only('Filler'));
await page.fill('#search','');await page.locator('#search').pressSequentially('school',{delay:60});ok('keeps the keyboard while typing',await page.evaluate(()=>document.activeElement.id)==='search'&&await page.inputValue('#search')==='school');await page.waitForTimeout(500);ok('typed letter by letter',await n()===1);await page.waitForTimeout(200);await page.screenshot({path:'17-search.png'});await page.press('#search','Enter');ok('Enter closes the keyboard',await page.evaluate(()=>document.activeElement.id)!=='search');
await page.click('#search-clear');await page.waitForFunction(()=>document.querySelectorAll('#reports li').length===30);ok('cleared',await page.isHidden('#search-clear')&&await page.inputValue('#search')==='');
// A slow answer for the first letters must not replace the newer one
let hold;await page.route('**/api/history',async r=>{if(r.request().postDataJSON().search==='fil'){await new Promise(f=>hold=f)}await r.continue()});await page.fill('#search','fil');await page.waitForTimeout(450);await page.fill('#search','school');await page.waitForTimeout(600);hold();await page.waitForTimeout(300);ok('late answer is ignored',await n()===1&&!await page.evaluate(()=>document.querySelector('#history').inert));await page.unroute('**/api/history');
await page.route('**/api/history',r=>r.abort());await page.fill('#search','abc');await page.waitForTimeout(500);ok('no internet',(await page.textContent('#history-status')).includes('did not work'));await page.unroute('**/api/history');
await find('school',only('Weekly progress on'));await page.locator('#reports summary').first().click();await page.locator('#reports .copy').first().click();await page.waitForSelector('#form:visible');ok('found report opens',await page.inputValue('#project')==='Market Street School');
await page.click('#open-history');await page.waitForFunction(()=>document.querySelectorAll('#reports li').length===30);ok('starts empty next time',await page.inputValue('#search')==='');
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
