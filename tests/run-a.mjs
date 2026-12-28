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
const stamp=async i=>{await page.locator('.thumb').nth(i).click();const x=await page.textContent('#sheet-stamp');if(i===0){await page.waitForTimeout(300);await page.screenshot({path:'6-stamp.png'})}await page.click('#sheet-close');return x};
await page.screenshot({path:'1-empty.png'});
await page.click('#submit');ok('needs title',(await page.textContent('#status')).includes('title')&&await page.locator('.field.invalid #title').count()===1);await page.screenshot({path:'1b-error.png'});
await page.fill('#title','Warehouse B foundation inspection');ok('error mark clears',await page.locator('.invalid').count()===0);
await page.click('#submit');ok('needs photo',(await page.textContent('#status')).includes('photo'));
await page.fill('#location','Phnom Penh');
ok('starts in English',await page.isChecked('[value=en]')&&(await page.textContent('h1'))==='Photo report');ok('no EN+KH',await page.locator('#languages label').count()===2);
await page.setInputFiles('#picker',['wide.jpg','tall.jpg','bad.jpg','wide.jpg','tall.jpg','wide.jpg','wide.jpg']);
await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===6&&!document.querySelector('#submit').disabled);
ok('bad photo reported',(await page.textContent('#status')).includes('could not be opened'));
const caps=['North footing, rebar in place','ការត្រួតពិនិត្យគ្រឹះអគារនៅផ្នែកខាងជើង និងការដាក់ដែកគ្រោងសម្រាប់សសរទាំងអស់','A long caption that explains the rebar found beside column C4 and what the crew has to do about it before the next pour on Monday morning','Drainage trench\nប្រឡាយបង្ហូរទឹក','','Ground slab'];
for(let i=0;i<6;i++)await page.locator('#photos textarea').nth(i).fill(caps[i]);
ok('old error clears',(await page.textContent('#status'))==='');await page.screenshot({path:'2-filled.png',fullPage:true});
await page.evaluate(()=>scrollTo(0,200));ok('bar covers badges',await page.evaluate(()=>{const r=document.querySelector('.bar').getBoundingClientRect();for(let y=r.top+2;y<Math.min(r.bottom,innerHeight)-1;y+=4)if(!document.elementFromPoint(60,y)?.closest('.bar'))return false;return true}));await page.screenshot({path:'2b-scrolled.png'});
await page.locator('.thumb').nth(0).click();await page.waitForTimeout(300);await page.screenshot({path:'3-sheet.png'});
ok('first has no previous',await page.isDisabled('#previous'));
await page.click('#next');ok('next photo',(await page.inputValue('#sheet-caption'))===caps[1]);
await page.click('#previous');await page.fill('#sheet-caption','edited');ok('caption synced',(await page.locator('#photos textarea').nth(0).inputValue())==='edited');await page.fill('#sheet-caption',caps[0]);
ok('back button closes sheet',await page.evaluate(()=>{const was=backShown;back_();return was===1&&!document.querySelector('#sheet').open}));
const order=()=>page.evaluate(()=>[...document.querySelectorAll('#photos textarea')].map(e=>e.value));
await page.evaluate(()=>document.querySelector('#photos').scrollIntoView());
const box=await page.locator('.handle').nth(0).boundingBox(),third=await page.locator('.handle').nth(2).boundingBox();
await page.mouse.move(box.x+20,box.y+50);await page.mouse.down();for(let i=1;i<=12;i++){await page.mouse.move(box.x+20,box.y+50+(third.y+20-box.y)*i/12);await page.waitForTimeout(20)}
await page.screenshot({path:'3b-drag.png'});await page.mouse.up();
ok('drag 1st to 3rd',JSON.stringify(await order())===JSON.stringify([caps[1],caps[2],caps[0],caps[3],caps[4],caps[5]]));
await page.locator('.handle').nth(2).focus();await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');
ok('arrow keys move back',JSON.stringify(await order())===JSON.stringify(caps));
await page.waitForFunction(()=>!document.getAnimations().length);await page.locator('.handle').nth(0).hover();{const h=await page.locator('.handle').nth(0).boundingBox();await page.mouse.move(h.x+20,h.y+20);await page.mouse.down();await page.mouse.move(h.x+20,835);await page.waitForTimeout(1500);await page.mouse.up()}
ok('drag scrolls to the end',(await order())[5]===caps[0],JSON.stringify((await order()).map(c=>caps.indexOf(c))));
ok('page did not grow',await page.evaluate(()=>{const f=document.querySelector('#form');return document.documentElement.scrollHeight<=Math.ceil(f.getBoundingClientRect().height)+1}));
await page.locator('.handle').nth(5).focus();for(let i=0;i<5;i++)await page.keyboard.press('ArrowUp');
await page.locator('.thumb').nth(1).click();await page.click('#remove');ok('removed',await page.locator('#photos li').count()===5);await page.screenshot({path:'3c-undo.png'});
await page.click('#undo');ok('undo',JSON.stringify(await order())===JSON.stringify(caps));
{const n=sent.length;await page.focus('#title');await page.keyboard.press('Enter');await page.waitForTimeout(200);ok('Enter does not send',sent.length===n&&await page.isVisible('#form'))}
await page.waitForTimeout(700);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===6);
ok('draft restored',(await page.inputValue('#title')).startsWith('Warehouse')&&(await page.locator('#photos textarea').nth(1).inputValue())===caps[1]);
ok('no sideways scroll',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
state.fail=()=>true;await page.click('#submit');await page.click('#send');await page.waitForSelector('#check-status.error:not(:empty)');
ok('send failure keeps the PDF ready to send',(await page.textContent('#check-status')).includes('/start')&&await page.isVisible('#check')&&await page.isEnabled('#send')&&(await page.textContent('#send'))==='Send');state.fail=null;await page.click('#check-back');ok('and the form',await page.isVisible('#form')&&await page.locator('#photos li').count()===6);
for(const l of ['en','km']){await page.check(`[value=${l}]`);
 const txt=await page.evaluate(()=>[...document.querySelectorAll('#form [data-t],#form [data-placeholder]')].map(e=>e.textContent+(e.placeholder??'')).join(' '));
 ok('only '+l,l==='en'?!/[\u1780-\u17ff]/.test(txt):!/[A-Za-z]/.test(txt.replace(/PDF|bot|Telegram|AI/g,'')));
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`lang-${l}.png`});
 if(l==='km'){await page.waitForTimeout(700);await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===6);ok('language remembered',await page.isChecked('[value=km]'))}
 // Send without clearing the draft, by failing after the PDF is captured
 state.fail=x=>{globalThis.lastBuf=x.buf;return true};await page.click('#submit');await page.click('#send');await page.waitForSelector('#check-status.error:not(:empty)');state.fail=null;await page.click('#check-back');writeFileSync(`lang-${l}.pdf`,lastBuf)}
await page.check('[value=en]');
await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');await page.screenshot({path:'4-done.png'});
ok('pdf sent',sent.at(-1).name?.includes(' Warehouse B')&&sent.at(-1).name.endsWith(' 001.pdf'),`${sent.at(-1).name} ${sent.at(-1).buf?.length}`);writeFileSync('six.pdf',sent.at(-1).buf);
await page.click('#edit-report');ok('sent report can be edited',await page.isVisible('#form')&&await page.locator('#photos li').count()===6);
await page.fill('#title','Warehouse B, corrected');await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');ok('corrected report sent',sent.at(-1).name.endsWith(' Warehouse B, corrected 001.pdf'));
await page.reload();await page.waitForSelector('#done:visible');ok('reopening after sending',await page.isHidden('#close')&&await page.isVisible('#again'));await page.screenshot({path:'4b-reopen.png'});
await page.click('#again');ok('next number',(await page.inputValue('#number'))==='002',await page.inputValue('#number'));ok('form cleared, location kept',await page.locator('#photos li').count()===0&&(await page.inputValue('#location'))==='Phnom Penh');
// Khmer title, 80-photo cap, replace, remove, long captions
await page.fill('#title','របាយការណ៍ការដ្ឋាន');
await page.setInputFiles('#picker',Array(82).fill('wide.jpg'));
await page.waitForFunction(()=>!document.querySelector('#submit').disabled&&document.querySelectorAll('#photos li').length===80);
ok('cap at 80',await page.isHidden('#add')&&(await page.textContent('#status')).includes('up to 80 photos')&&(await page.textContent('#count'))==='80 / 80');
await page.locator('.thumb').nth(0).click();await page.setInputFiles('#replace','tall.jpg');await page.waitForFunction(()=>!document.querySelector('#submit').disabled);
ok('replace',await page.evaluate(()=>{const i=document.querySelector('#photos img');return i.naturalHeight>i.naturalWidth}));
await page.locator('.thumb').nth(79).click();await page.click('#remove');ok('remove',await page.locator('#photos li').count()===79);
for(const i of [0,3])await page.locator('#photos textarea').nth(i).fill('word '.repeat(100).slice(0,500));
const t=Date.now();await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');console.log('79 photos took',Date.now()-t,'ms');
writeFileSync('many.pdf',sent.at(-1).buf);
await page.click('#again');await page.fill('#title','x');await page.click('#restart');ok('start over',(await page.inputValue('#title'))==='');
// Date, place, logo, group, number
await page.waitForFunction(()=>document.querySelectorAll('#groups label').length===2);
await page.fill('#title','Column C4 rebar');
await page.setInputFiles('#picker',['dated.jpg','west.jpg','dateonly.jpg','now.jpg','plain.jpg']);await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===5&&!document.querySelector('#submit').disabled);
ok('date and place read',(await stamp(0))==='09/03/2025 07:05   11.55640, 104.92820',await stamp(0));ok('south and west',(await stamp(1))==='02/01/2024 23:59   -33.90000, -70.60000');
ok('date only',(await stamp(2))==='01/06/2025 12:00');ok('gallery photo never gets current place',!(await stamp(3)).includes('11.5')&&!(await page.evaluate(()=>window.asked)));
ok('nothing saved in photo',(await stamp(4)).includes('no date or place'));
const cam=async f=>{const n=await page.locator('#photos li').count();await page.setInputFiles('#camera',f);await page.waitForFunction(n=>document.querySelectorAll('#photos li').length===n+1&&!document.querySelector('#submit').disabled,n);return stamp(n)};
const fresh=()=>({name:'c.jpg',mimeType:'image/jpeg',buffer:readFileSync('plain.jpg')});
ok('camera photo gets time and place',/^\d\d\/\d\d\/\d{4} \d\d:\d\d {3}11\.56210, 104\.91600$/.test(await cam(fresh())));
ok('old photo through camera button',(await cam('dateonly.jpg'))==='01/06/2025 12:00');
await page.evaluate(()=>window.deny=true);ok('location refused',/^\S+ \d\d:\d\d$/.test(await cam(fresh())));
await page.evaluate(()=>{window.asked=0;window.deny=false});await page.uncheck('#stamp');await cam(fresh());ok('switched off: does not ask',await page.evaluate(()=>window.asked)===0);await page.check('#stamp');
await page.setInputFiles('#logo-file','logo.png');await page.waitForSelector('#logos .logo');
ok('own number first',(await page.inputValue('#number'))==='003',await page.inputValue('#number'));
await tick(page,'Site team');ok('group counts from 001',(await page.inputValue('#number'))==='001');
await page.fill('#number','A12-009');await page.locator('#send-to').scrollIntoViewIfNeeded();await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await page.screenshot({path:'6-group.png'});
await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');await page.screenshot({path:'6-sent.png'});
ok('posted in group',sent.at(-1).chat_id==='-100'&&sent.at(-1).caption==='Column C4 rebar\nA12-009'&&(await page.textContent('#sent-note')).includes('Site team'));writeFileSync('stamped.pdf',sent.at(-2).buf);
await page.click('#edit-report');await page.fill('#location','Block 7');await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');ok('correction keeps number, and says that it is new',sent.at(-1).caption.startsWith('Column C4 rebar\nA12-009\n\nNew version of this report')&&(await page.textContent('#sent-note'))==='The PDF is in your chat and in Site team. It replaces the earlier one.',await page.textContent('#sent-note'));
await page.click('#again');ok('number follows group',(await page.inputValue('#number'))==='A12-010');
{const[h,b]=pack({id:'other',number:'A12-010',title:'x',groups:['-100']});await call('/api/report',{'x-init-data':good,...h},b)}
await page.fill('#title','Clash');await page.setInputFiles('#picker','dated.jpg');await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===1&&!document.querySelector('#submit').disabled);
let before=sent.length;await page.click('#submit');await page.click('#send');await page.waitForSelector('#status.error:not(:empty)');ok('taken number moves on',(await page.inputValue('#number'))==='A12-011'&&sent.length===before,await page.textContent('#status'));
state.fail=x=>x.chat_id==='-100';await page.click('#submit');await page.click('#send');await page.waitForSelector('#done:visible');state.fail=null;ok('group refusal is explained',(await page.textContent('#sent-note')).includes('could not be posted'));
await page.reload();await page.waitForSelector('#done:visible');await page.click('#edit-report');ok('settings remembered',await page.evaluate(()=>document.querySelectorAll('#logos .logo').length===1&&document.querySelector('#stamp').checked)&&(await ticked(page)).join()==='Site team'&&(await page.inputValue('#number'))==='A12-011');
await page.waitForFunction(()=>!document.querySelector('#add-group').hidden);await page.click('#add-group');ok('add to group link',(await page.evaluate(()=>opened))==='https://t.me/Test_bot?startgroup=true');
state.members['-100'][42]='left';await page.waitForTimeout(500);await page.reload();await page.waitForSelector('#done:visible');await page.click('#edit-report');await page.waitForFunction(()=>document.querySelectorAll('#groups label').length===1);ok('left group is dropped',!(await ticked(page)).length&&(await page.textContent('#status')).startsWith('Not available any more: Site team.'));
await page.click('#logos .logo');ok('logo removed',await page.locator('#logos .logo').count()===0);await page.waitForTimeout(600);
await page.route('**/api/setup',r=>r.abort());await page.reload();await page.waitForSelector('#form:visible, #done:visible');ok('works without group list',await page.locator('#groups label').count()===0&&await page.isHidden('#add-group'));await page.unroute('**/api/setup');if(await page.isVisible('#done'))await page.click('#again');await page.waitForSelector('#form:visible');await page.waitForTimeout(600);
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
