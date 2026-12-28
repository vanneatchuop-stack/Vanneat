import http from 'node:http';import {readFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
const P='./project/app/public',types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',ttf:'font/ttf'};
const srv=http.createServer((q,r)=>{const p=q.url==='/'?'/index.html':q.url;if(!existsSync(P+p)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[p.split('.').pop()]);r.end(readFileSync(P+p))}).listen(0);
const b=await chromium.launch({channel:'chrome'});const page=await(await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})).newPage();
await page.route('https://telegram.org/**',r=>r.fulfill({contentType:'text/javascript',body:"window.Telegram={WebApp:{initData:'x',onEvent(){},ready(){},expand(){}}}"}));
await page.goto(`http://localhost:${srv.address().port}/`);await page.waitForSelector('#form:visible');
await page.setInputFiles('#picker',Array(6).fill('wide.jpg'));await page.waitForFunction(()=>document.querySelectorAll('#photos li').length===6&&!document.querySelector('#submit').disabled);
await page.evaluate(()=>{window.log=[];for(const e of ['pointerdown','pointerup','pointercancel','lostpointercapture','gotpointercapture'])addEventListener(e,x=>log.push(e+'@'+Math.round(x.clientY)),true)});
console.log('screen updates per second:',await page.evaluate(()=>new Promise(r=>{let n=0;const t=performance.now();const f=()=>{n++;performance.now()-t<1000?requestAnimationFrame(f):r(n)};f()})));
const N=+process.argv[2]||20;let bad=0;
for(let n=0;n<N;n++){
 await page.evaluate(()=>{[...document.querySelectorAll('#photos textarea')].forEach((e,i)=>e.value='abcdef'[i]);scrollTo(0,0);document.querySelector('#photos').scrollIntoView();log.length=0});
 const settle=n%2?300:0;await page.waitForTimeout(settle);
 const a=await page.locator('.handle').nth(0).boundingBox(),c=await page.locator('.handle').nth(2).boundingBox();
 await page.mouse.move(a.x+20,a.y+50);await page.mouse.down();for(let i=1;i<=12;i++){await page.mouse.move(a.x+20,a.y+50+(c.y+20-a.y)*i/12);await page.waitForTimeout(20)}
 const y=await page.evaluate(()=>scrollY);await page.waitForTimeout(100);const y2=await page.evaluate(()=>scrollY);await page.mouse.up();await page.waitForTimeout(30);
 const o=await page.evaluate(()=>[...document.querySelectorAll('#photos textarea')].map(e=>e.value).join(''));
 if(o!=='bcadef'){bad++;console.log('run',n,'settle',settle,o,'handle',Math.round(a.y),'->',Math.round(c.y),'scroll',y,y2,(await page.evaluate(()=>log)).join(' '))}
}
console.log(`${N-bad}/${N} drags correct`);await b.close();srv.close();
