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
// Dark theme, small phone
await page.addInitScript(v=>addEventListener('DOMContentLoaded',()=>{for(const k in v)document.documentElement.style.setProperty('--tg-theme-'+k,v[k])}),dark);
await page.evaluate(()=>sessionStorage.dark=1);await page.setViewportSize({width:320,height:720});await page.reload();await page.waitForSelector('#form:visible');
await page.setInputFiles('#picker',['wide.jpg','tall.jpg']);await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===2);
await page.screenshot({path:'5-dark.png',fullPage:true});
{const p=await ctx.newPage();init=login(99);await p.goto(url);await p.waitForSelector('#private:visible');ok('stranger sees the private screen',await p.isHidden('#form'));await p.screenshot({path:'7-private.png'});
ok('shows their ID',(await p.textContent('#my-id'))==='ID 42');state.members['-200'][99]='member';await env.dir.addMember(99,null);init=login(99);await p.reload();await p.waitForSelector('#form:visible');await p.waitForFunction(()=>document.querySelectorAll('#groups label').length===1);ok('member cannot add groups or people',await p.isHidden('#add-group')&&await p.isHidden('#open-members'));
await env.dir.removeMember((await env.dir.members()).find(m=>m.userId===99).id);await p.fill('#title','Late');await p.setInputFiles('#picker','plain.jpg');await p.waitForFunction(()=>!document.querySelector('#submit').disabled&&document.querySelectorAll('#photos li').length>0);await p.click('#submit');await p.click('#send');await p.waitForSelector('#private:visible');ok('access lost before sending',true);await p.close()}
init='';await page.reload();ok('outside Telegram',await page.isVisible('#outside')&&await page.isHidden('#form'));
ok('no page errors',!errs.length,errs.join());
await b.close();srv.close();summary();
