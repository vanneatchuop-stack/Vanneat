// Where a report goes: several groups, and a person or group picked in Telegram's own list.
import http from 'node:http';import {readFileSync,existsSync} from 'node:fs';import {chromium} from 'playwright-core';
import {call,hook,login,sent,state,env,ok,summary,tick,ticked} from './common.mjs';
const P='./project',good=login(42),user=JSON.stringify({id:42,first_name:'Test',last_name:'User'});
state.members={'-100':{42:'member'},'-200':{42:'member'},'-300':{42:'member'}};
await hook({message:{chat:{id:42,type:'private'},from:{id:42},text:'/start own-code1'}});
for(const [id,title] of [[-100,'Site team'],[-200,'ក្រុមការងារ'],[-300,'Alpha']])await hook({my_chat_member:{chat:{id,title,type:'supergroup'},from:{id:42},new_chat_member:{status:'member'}}});
const types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',ttf:'font/ttf'};
const srv=http.createServer(async(q,r)=>{const p=q.url==='/'?'/index.html':q.url;
 if(q.method==='GET'&&existsSync(P+'/app/public'+p)){r.setHeader('content-type',types[p.split('.').pop()]);return r.end(readFileSync(P+'/app/public'+p))}
 const b=[];for await(const c of q)b.push(c);
 const res=await call(q.url,q.headers,b.length?Buffer.concat(b):undefined);r.statusCode=res.status;r.end(Buffer.from(await res.arrayBuffer()))}).listen(0);
const url=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
// Telegram: window.shared holds what was opened in its list of chats, window.on what the app listens to.
await ctx.route('https://telegram.org/**',(r)=>r.fulfill({contentType:'text/javascript',body:`window.on={};window.shared=[];window.Telegram={WebApp:{initData:${JSON.stringify(good)},initDataUnsafe:{user:${user}},colorScheme:'light',onEvent(name,f){on[name]=f},disableVerticalSwipes(){},setHeaderColor(){},setBackgroundColor(){},BackButton:{onClick(f){window.back_=f},show(){},hide(){}},ready(){},expand(){},close(){},showConfirm(m,f){f(true)},showAlert(m){window.alerted=m},isVersionAtLeast(v){return parseFloat(v)<=(+localStorage.version||9)},openTelegramLink(){},shareMessage(id){shared.push(id)}}}`}));
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const number = () => page.inputValue('#number');
const text = (query) => page.textContent(query);
const shared = () => page.evaluate(() => window.shared.length);
const open = async () => {
  await page.waitForSelector('#form:visible, #done:visible');
  await page.waitForFunction(() => document.querySelectorAll('#groups label').length === 3);
};
const photo = async () => {
  await page.setInputFiles('#picker', 'dated.jpg');
  await page.waitForFunction(() => document.querySelectorAll('#photos li').length === 1 && !document.querySelector('#submit').disabled);
};
const send = async () => {
  await page.click('#submit');
  await page.click('#send');
  await page.waitForSelector('#done:visible');
};
const history = async () => {
  await page.locator('#open-history:visible,#done-history:visible').click();
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
  await page.locator('#reports summary').first().click();
};
const draft = (change) => page.evaluate((code) => new Promise((resolve) => {
  indexedDB.open('site-report').onsuccess = ({ target: { result: db } }) => {
    const store = db.transaction('draft', 'readwrite').objectStore('draft');
    store.get('current').onsuccess = ({ target: { result } }) => {
      // eslint-disable-next-line no-new-func
      new Function('draft', code)(result);
      store.put(result, 'current').onsuccess = () => { db.close(); resolve(); };
    };
  };
}), change);
await page.goto(url);
await open();

// ---- Ticking groups ----
ok('all groups are there, none is ticked', eq(await page.locator('#groups label').allTextContents(), ['Alpha', 'Site team', 'ក្រុមការងារ']) && !(await ticked(page)).length);
ok('the own chat cannot be left out', await page.locator('#send-to .row').first().textContent() === 'My chat' && await page.locator('#send-to .row').first().locator('input').count() === 0);
ok('nothing to say yet', await page.isHidden('#form .goes-to'));
await env.dir.claim('group:-100', 'ST-004', 'x');
await env.dir.claim('group:-300', 'AL-1', 'y');
await page.reload();
await open();
await tick(page, 'Site team', 'Alpha');
ok('the group ticked first gives the number', await number() === 'ST-005', await number());
ok('says where it goes', await text('#form .goes-to') === 'Will also be sent to Site team, Alpha', await text('#form .goes-to'));
await page.locator('#groups label', { hasText: 'Site team' }).click();
ok('without it, the next one does', await number() === 'AL-2' && eq(await ticked(page), ['Alpha']), await number());
await page.locator('#groups label', { hasText: 'Alpha' }).click();
ok('without any, the own number is back', await number() === '001' && await page.isHidden('#form .goes-to'), await number());

// ---- Sending ----
await tick(page, 'ក្រុមការងារ', 'Site team');
await page.check('#other');
ok('also names the one to pick later', await text('#form .goes-to') === 'Will also be sent to ក្រុមការងារ, Site team, another person or group', await text('#form .goes-to'));
await page.fill('#title', 'Several');
await photo();
await page.waitForTimeout(600);
await page.reload();
await open();
ok('kept after closing', eq(await ticked(page), ['Site team', 'ក្រុមការងារ']) && await page.isChecked('#other') && await number() === '001');
let before = sent.length;
await send();
const posts = sent.slice(before);
ok('sent to the own chat and both groups', posts[0].chat === '42' && eq(posts.slice(1, 3).map((x) => x.chat_id).sort(), ['-100', '-200']) && posts[1].document === posts[2].document, JSON.stringify(posts.map((x) => x.method)));
ok('the last screen names them', await text('#sent-note') === 'The PDF is in your chat and in ក្រុមការងារ, Site team.', await text('#sent-note'));
await page.waitForFunction(() => window.shared.length === 1);
ok("Telegram's list opens by itself", await page.evaluate(() => window.shared[0].startsWith('ready')) && sent.at(-1).method === 'savePreparedInlineMessage' && sent.at(-1).result.document_file_id === posts[1].document);
await page.waitForTimeout(400);
await page.screenshot({ path: '22-done.png' });
await page.evaluate(() => window.on.shareMessageFailed({ error: 'USER_DECLINED' }));
ok('closing the list is fine', await page.evaluate(() => window.alerted === undefined));
await page.click('#share');
await page.waitForFunction(() => window.shared.length === 2);
await page.evaluate(() => window.on.shareMessageFailed({ error: 'UNSUPPORTED' }));
ok('a phone that cannot do it says so', (await page.evaluate(() => window.alerted)).includes('forward the PDF'));
state.fail = (x) => x.method === 'savePreparedInlineMessage';
await page.evaluate(() => { window.alerted = undefined; });
await page.click('#share');
await page.waitForFunction(() => window.alerted);
state.fail = null;
ok('and so does a problem at Telegram', await shared() === 2 && await page.isEnabled('#share'));

// One of two does not work
await page.click('#edit-report');
await page.uncheck('#other');
state.fail = (x) => x.chat_id === '-200';
await send();
state.fail = null;
ok('says who did not get it', await text('#sent-note') === 'The PDF is in your chat and in Site team. It replaces the earlier one. It could not be posted in ក្រុមការងារ. Check that the bot may send files there.', await text('#sent-note'));
ok('nothing opens without the tick', await shared() === 2);
await page.click('#edit-report');
state.fail = (x) => Number(x.chat_id) < 0;
await send();
state.fail = null;
ok('nobody but you', (await text('#sent-note')).startsWith('The PDF is in your chat with the bot. It replaces the earlier one. It could not be posted in ក្រុមការងារ, Site team.'), await text('#sent-note'));
await page.click('#edit-report');
await send();

// ---- The next report, Sent reports and saved projects ----
await page.click('#again');
ok('ticks stay for the next report', eq(await ticked(page), ['Site team', 'ក្រុមការងារ']) && await number() === '002', await number());
await tick(page);
await history();
ok('listed with both groups', (await text('#reports .about')).endsWith('ក្រុមការងារ  |  Site team'), await text('#reports .about'));
await page.waitForTimeout(300);
await page.screenshot({ path: '22-history.png' });
await page.locator('#reports .share').first().click();
await page.waitForFunction(() => window.shared.length === 3 && !document.querySelector('#history').inert);
ok('can be sent to others from there', await text('#history-status') === '');
state.fail = (x) => x.method === 'savePreparedInlineMessage';
await page.locator('#reports .share').first().click();
await page.waitForFunction(() => document.querySelector('#history-status.error')?.textContent);
state.fail = null;
ok('a problem is explained there too', (await text('#history-status')).includes('did not work'));
await page.locator('#reports .edit').first().click();
await page.waitForSelector('#form:visible');
ok('opening it ticks its groups', eq(await ticked(page), ['Site team', 'ក្រុមការងារ']) && (await text('#form .goes-to')).startsWith('Will also be sent to ក្រុមការងារ, Site team'), await text('#form .goes-to'));
await page.fill('#project', 'Two teams');
const calm = () => page.waitForFunction(() => !document.querySelector('#projects').inert);
await page.click('#open-projects');
await calm();
await page.click('#save-project');
await page.waitForFunction(() => document.querySelectorAll('#project-list li').length === 1);
await calm();
ok('a project keeps both groups', await text('#project-list .about') === 'ក្រុមការងារ  |  Site team', await text('#project-list .about'));
await page.click('#projects-back');
await tick(page, 'Alpha');
await page.click('#open-projects');
await calm();
await page.click('#project-list .use');
await page.waitForSelector('#form:visible');
ok('and ticks them', eq(await ticked(page), ['Site team', 'ក្រុមការងារ']));

// ---- A group that is gone, an older version of the app, an older Telegram ----
await photo().catch(() => {});
state.members['-200'][42] = 'left';
before = sent.length;
await page.click('#submit');
await page.click('#send');
await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Not available'));
ok('leaving a group while writing', sent.length === before && (await text('#status')).includes('ក្រុមការងារ') && eq(await ticked(page), ['Site team']) && await page.locator('#groups label').count() === 2, await text('#status'));
state.members['-200'][42] = 'member';
await page.waitForTimeout(600);
await draft('draft.group = { id: "-100", title: "Site team" }; delete draft.groups; delete draft.other;');
await page.reload();
await open();
ok('the one group of an older version is ticked', eq(await ticked(page), ['Site team']) && !await page.isChecked('#other'));
await page.check('#other');
await page.waitForTimeout(600);
await page.evaluate(() => { localStorage.version = 7.7; });
await page.reload();
await open();
ok('older Telegram: nothing to tick for others', await page.isHidden('#other-chat') && await text('#form .goes-to') === 'Will also be sent to Site team', await text('#form .goes-to'));
await send();
ok('and no button', await page.isHidden('#share') && await shared() === 0 && await page.isVisible('#again'));
await history();
ok('nor in the list', await page.locator('#reports .share').first().isHidden() && await page.locator('#reports .send').first().isVisible());
await page.click('#history-back');
await page.evaluate(() => { delete localStorage.version; });

// ---- Khmer ----
await page.reload();
await open();
await page.click('#again');
await page.check('[value=km]');
ok('Khmer', await page.getAttribute('#send-to', 'aria-label') === 'ផ្ញើទៅ' && await text('#form .goes-to') === 'នឹងផ្ញើទៅ Site team, អ្នកផ្សេង ឬក្រុមផ្សេង ផងដែរ', await text('#form .goes-to'));
await page.evaluate(() => document.querySelector('#send-to').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(300);
await page.screenshot({ path: '22-km.png' });
ok('no page errors', !errs.length, errs.join());
summary();
await b.close();
srv.close();
