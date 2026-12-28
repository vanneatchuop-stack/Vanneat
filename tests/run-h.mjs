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
const box=s=>page.locator(s).boundingBox(),send=async()=>{await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible')};
const history=async()=>{await page.click('#open-history');await page.waitForFunction(()=>document.querySelectorAll('#reports li').length>0&&!document.querySelector('#history').inert);return page.locator('#reports li')};
{const p=await box('#project'),n=await box('#number'),t=await box('#title');ok('sits right above the report number',p.y>t.y&&n.y>p.y&&n.y-p.y<180,[t.y,p.y,n.y].join())}
ok('labels',await page.locator('label:has(#project) span').textContent()==='Project name'&&await page.getAttribute('#project','placeholder')==='Optional');
// Without a project nothing changes
await page.fill('#title','No project');await page.fill('#number','N-1');await page.setInputFiles('#picker',['dated.jpg']);await ready(1);await tick(page,'Site team');await page.fill('#number','N-1');await send();writeFileSync('proj-none.pdf',last().buf);ok('group message without a project',sent.at(-1).caption==='No project\nN-1',JSON.stringify(sent.at(-1).caption));
await page.click('#again');
// With one
await page.fill('#title','Rebar at C4');await page.fill('#project','Riverside Tower\nPhase 2');ok('pasted line break becomes a space',await page.inputValue('#project')==='Riverside Tower Phase 2');await page.fill('#number','R-7');await page.setInputFiles('#picker',['dated.jpg']);await ready(1);await page.screenshot({path:'14-project.png'});
await send();writeFileSync('proj-en.pdf',last().buf);ok('group message',sent.at(-1).caption==='Rebar at C4\nRiverside Tower Phase 2  |  R-7',JSON.stringify(sent.at(-1).caption));
await page.click('#again');await page.waitForSelector('#form:visible');ok('kept for the next report',await page.inputValue('#project')==='Riverside Tower Phase 2'&&await page.inputValue('#title')==='');
await page.reload();await page.waitForSelector('#form:visible');ok('kept after closing',await page.inputValue('#project')==='Riverside Tower Phase 2');
// Sent reports
let rows=await history();ok('list shows it',(await rows.nth(0).locator('.about').textContent()).startsWith('Riverside Tower Phase 2  |  ')&&!/null|undefined|^\s*\|/.test(await rows.nth(1).locator('.about').textContent()),await rows.nth(1).locator('.about').textContent());await page.waitForTimeout(300);await page.screenshot({path:'14-history.png'});
await rows.nth(0).locator('summary').click();let n=sent.length;await rows.nth(0).locator('.send').click();await page.waitForFunction(()=>!document.querySelector('#history').inert);ok('sent again with it',sent.length===n+1&&sent.at(-1).caption==='Rebar at C4\nRiverside Tower Phase 2  |  R-7');
await rows.nth(1).locator('summary').click();await rows.nth(1).locator('.edit').click();await page.waitForSelector('#form:visible');ok('opening a report without one',await page.inputValue('#project')==='');
rows=await history();await rows.nth(0).locator('summary').click();await rows.nth(0).locator('.edit').click();await page.waitForSelector('#form:visible');ok('opening a report with one',await page.inputValue('#project')==='Riverside Tower Phase 2'&&await page.inputValue('#number')==='R-7');
// Sent before this existed
await env.dir.saveReport({id:'old',userId:42,groups:[],number:'O-1',title:'Old one',date:'2026-12-01',author:'Test',fileId:'FILE1',details:JSON.stringify({location:'A',photos:[{caption:'c'}]})});rows=await history();ok('old report in the list',await rows.nth(0).locator('.about').textContent()==='01/12/2026  |  Test',await rows.nth(0).locator('.about').textContent());await rows.nth(0).locator('summary').click();await rows.nth(0).locator('.send').click();await page.waitForFunction(()=>!document.querySelector('#history').inert);ok('old report sent again',sent.at(-1).caption==='Old one\nO-1',sent.at(-1).caption);await rows.nth(0).locator('.copy').click();await page.waitForSelector('#form:visible');ok('old report opens',await page.inputValue('#title')==='Old one'&&await page.inputValue('#project')==='');
// Khmer, longest name
await page.check('[value=km]');ok('khmer label',await page.locator('label:has(#project) span').textContent()==='ឈ្មោះគម្រោង');await page.fill('#project','គម្រោងសាងសង់អគារ ជ្រោយចង្វារ');await page.fill('#number','K-1');await send();writeFileSync('proj-km.pdf',last().buf);ok('khmer sent',sent.at(-1).caption.includes('គម្រោងសាងសង់អគារ ជ្រោយចង្វារ  |  K-1'));
await page.click('#edit-report');await page.check('[value=en]');await page.locator('#project').evaluate(e=>{e.value=''});await page.locator('#project').pressSequentially('Chraoy Chongvar Riverside Residence and Office Tower Construction Project Phase Two Block B and Basement Works');ok('at most 100 letters',(await page.inputValue('#project')).length===100);ok('long name is all visible',await page.locator('#project').evaluate(e=>e.scrollHeight<=e.clientHeight+1));await send();writeFileSync('proj-long.pdf',last().buf);
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
