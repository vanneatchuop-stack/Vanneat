// Several unfinished reports on one phone: putting one aside, going on with it, and removing it.
import { env, hook, ok, sent, state, summary, tick, ticked } from './common.mjs';
import { drawn, openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const app = await openApp();
const { page, errors, close } = app;
state.members = { '-100': { 42: 'member' }, '-200': { 42: 'member' } };
for (const [id, title] of [[-100, 'Site team'], [-200, 'ក្រុមការងារ']]) await hook({ my_chat_member: { chat: { id, title, type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
await page.reload();
await page.waitForSelector('#groups label');

const text = (query) => page.textContent(query);
const count = async () => { await page.waitForTimeout(80); return text('#other-count'); }; // it is read from the phone's storage
const add = async (...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
};
const list = async () => {
  await page.click('#open-drafts');
  await page.waitForFunction(() => document.querySelector('#draft-list li') || document.querySelector('#drafts-status').textContent);
  await page.waitForTimeout(100);
  return page.locator('#draft-list li').evaluateAll((rows) => rows.map((row) => `${row.querySelector('.name').textContent}: ${row.querySelector('.about').textContent}${row.querySelector('.use').getAttribute('aria-pressed') === 'true' ? ' ✓' : ''}`));
};
const open = async (title) => { await page.locator('#draft-list .use', { hasText: title }).click(); await page.waitForSelector('#form:visible'); };
const state_ = () => page.evaluate(() => ({
  title: document.querySelector('#title').value, project: document.querySelector('#project').value, number: document.querySelector('#number').value,
  captions: [...document.querySelectorAll('#photos li:not(.head) textarea')].map((e) => e.value), headings: [...document.querySelectorAll('#photos .head textarea')].map((e) => e.value),
  pairs: document.querySelectorAll('.before + .after').length, marks: document.querySelectorAll('.thumb .marks .label').length, summary: document.querySelector('#summary').value,
  paper: document.querySelector('#paper :checked').value, perPage: document.querySelector('#per-page :checked').value, cover: document.querySelector('#cover').checked,
  sign: document.querySelector('#sign').checked, checker: document.querySelector('#checker').value, inks: document.querySelectorAll('#signatures .ink path').length,
  language: document.querySelector('#languages :checked').value, logos: document.querySelectorAll('#logos .logo').length,
}));

ok('nothing unfinished at first', await count() === '' && eq(await list(), []) && await text('#drafts-status') === 'Nothing unfinished.');
ok('the back button leaves the page', await page.evaluate(() => { const shown = window.backShown; window.back_(); return shown && !document.querySelector('#form').hidden; }));
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
ok('an empty report is not kept', await count() === '');

// The first one, with everything that a report can have
await page.fill('#title', 'Rebar on level 3');
await page.fill('#project', 'Riverside Tower');
await page.fill('#date', '2026-12-25');
await page.setInputFiles('#logo-file', 'logo.png');
await page.waitForFunction(() => document.querySelectorAll('#logos .logo').length === 1);
await add('dated.jpg', 'tall.jpg', 'wide.jpg', 'plain.jpg');
await page.locator('#photos textarea').nth(0).fill('Entrance');
await page.locator('.title').nth(1).click();
await page.keyboard.insertText('Level 3');
await page.locator('.join').nth(2).click();
await page.locator('.thumb').nth(1).click();
await page.click('#text-open');
await page.fill('#words-text', 'C4');
await page.click('#words-form button');
await page.click('#draw-done');
await page.click('#sheet-close');
await page.fill('#summary', 'All good');
await page.check('#sign');
await page.fill('#checker', 'Manager');
const sign = async (who, share) => {
  await page.click(`[data-signer=${who}]`);
  const { x, y, width, height } = await page.locator('#pad-ink').boundingBox();
  await page.mouse.move(x + width * share, y + height * 0.5);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + width * (share + 0.02 * i), y + height * (0.45 + 0.15 * Math.sin(i)));
  await page.mouse.up();
  await page.click('#pad-done');
};
await sign('author', 0.2);
await sign('checker', 0.4);
await page.locator('#paper label').nth(0).click();
await page.locator('#per-page label').nth(0).click();
await page.check('#cover');
await tick(page, 'Site team');
await page.waitForTimeout(600);
const first = await state_();
ok('the report on the screen comes first', eq(await list(), ['Rebar on level 3: Riverside Tower  |  25/12/2026  |  4 photos ✓']) && await page.locator('#draft-list .remove').isHidden() && await page.locator('#draft-list img').count() === 1, JSON.stringify(await page.locator('#draft-list li').allTextContents()));
await open('Rebar');
ok('and is just shown again', eq(await state_(), first));

// A second one
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
const second = await state_();
ok('a new report, for the same project and with the same logo', second.title === '' && second.captions.length === 0 && second.project === 'Riverside Tower' && second.logos === 1 && !second.summary && second.inks === 1 && await count() === '1', JSON.stringify(second));
await page.fill('#title', 'គ្រឹះអគារ');
await page.fill('#project', 'Market Street School');
await page.fill('#date', '2026-12-24');
await add('wide.jpg');
await tick(page, 'ក្រុមការងារ');
await page.check('[value=km]');
ok('both are in the list', eq(await list(), ['គ្រឹះអគារ: Market Street School  |  24/12/2026  |  រូបថត 1 ✓', 'Rebar on level 3: Riverside Tower  |  25/12/2026  |  រូបថត 4']), JSON.stringify(await page.locator('#draft-list li').allTextContents()));
await open('Rebar');
ok('the first one is back, with everything', eq(await state_(), first) && eq(await ticked(page), ['Site team']) && await count() === '1', JSON.stringify([first, await state_()]));
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
await page.waitForSelector('#groups label');
ok('also after the app was closed', eq(await state_(), first) && await count() === '1');
await list();
await open('គ្រឹះអគារ');
const back = await state_();
ok('and the second one, in its own language', back.title === 'គ្រឹះអគារ' && back.language === 'km' && back.captions.length === 1 && back.project === 'Market Street School' && eq(await ticked(page), ['ក្រុមការងារ']), JSON.stringify(back));
await page.check('[value=en]');

// Photos and a location that arrive late
await page.evaluate(() => {
  const decode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = async function () { await new Promise((go) => setTimeout(go, 400)); return decode.call(this); };
  Telegram.WebApp.LocationManager = { isInited: true, isLocationAvailable: true, getLocation(f) { setTimeout(f, 700, { latitude: 11.5, longitude: 104.9 }); } };
});
await page.setInputFiles('#picker', ['tall.jpg']);
ok('no other report while photos are being added', await page.isDisabled('#open-drafts') && await page.isDisabled('#open-history'));
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
ok('and then again', await page.isEnabled('#open-drafts') && await page.isEnabled('#open-history'));
await page.fill('#location', '');
await page.click('#locate');
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
await page.waitForFunction(() => !document.querySelector('#locate').disabled);
ok('a location does not go to another report', await page.inputValue('#location') === '', await page.inputValue('#location'));
await list();
await open('គ្រឹះអគារ');
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2);
await page.waitForSelector('#groups label');

// Sending one leaves the other
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
await page.fill('#number', 'Y-1');
await send();
await page.click('#again');
await page.waitForSelector('#form:visible');
ok('a sent report is not unfinished', await count() === '1' && eq((await list()).map((row) => row.split(':')[0]), ['Rebar on level 3']));
await open('Rebar');
await page.locator('#languages [value=en]').check();
await page.fill('#number', 'Y-2');
await send();
const pdfs = sent.map((m) => m.name).filter((name) => name?.endsWith('.pdf'));
ok('nor is the other one, once it is sent', eq(pdfs, ['2026-12-24 Market Street School Photo report Y-1.pdf', '2026-12-25 Riverside Tower Rebar on level 3 Y-2.pdf']), pdfs.join());

// Sent reports: opening one keeps what is on the screen
await page.click('#again');
await page.fill('#title', 'Half done');
await page.waitForTimeout(500);
const history = async () => { await page.click('#open-history'); await page.waitForFunction(() => document.querySelectorAll('#reports li').length > 1 && !document.querySelector('#history').inert); };
await history();
await page.locator('#reports summary').nth(1).click();
await page.locator('#reports .copy').nth(1).click();
await page.waitForSelector('#form:visible');
ok('a copy keeps the other report', await page.inputValue('#title') === 'គ្រឹះអគារ' && await count() === '1' && await text('#status') === 'Your other report is kept under Unfinished reports.', await text('#status'));
await history();
await page.locator('#reports summary').nth(0).click();
await page.locator('#reports .edit').nth(0).click();
await page.waitForSelector('#form:visible');
await page.fill('#summary', 'Corrected');
ok('so does a correction', await page.inputValue('#number') === 'Y-2' && await count() === '2');
await history();
await page.locator('#reports summary').nth(0).click();
await page.locator('#reports .edit').nth(0).click();
await page.waitForSelector('#form:visible');
ok('changes to a sent report are not lost', await page.inputValue('#summary') === 'Corrected' && await count() === '2');
await list();
await open('Half done');
await history();
await page.locator('#reports summary').nth(0).click();
await page.locator('#reports .edit').nth(0).click();
await page.waitForFunction(() => document.querySelector('#title').value === 'Rebar on level 3');
ok('not even when they were put aside', await page.inputValue('#summary') === 'Corrected' && await page.inputValue('#number') === 'Y-2' && await count() === '2', `${await page.inputValue('#summary')} ${await count()}`);

// Removing
const names = async () => (await list()).map((row) => row.split(':')[0]);
ok('three in the list', eq((await names()).sort(), ['Half done', 'Rebar on level 3', 'គ្រឹះអគារ']), JSON.stringify(await page.locator('#draft-list .name').allTextContents()));
await page.evaluate(() => { Telegram.WebApp.showConfirm = (message, answer) => { window.asked_ = message; answer(false); }; });
await page.locator('#draft-list li', { hasText: 'Half done' }).locator('.remove').click();
ok('asks first', await page.evaluate(() => window.asked_) === 'Remove “Half done” and its photos?' && await page.locator('#draft-list li').count() === 3);
await page.evaluate(() => { Telegram.WebApp.showConfirm = (message, answer) => answer(true); });
await page.locator('#draft-list li', { hasText: 'Half done' }).locator('.remove').click();
await page.waitForFunction(() => document.querySelectorAll('#draft-list li').length === 2);
ok('removed', await text('#drafts-status') === 'The report was removed.');
await page.click('#drafts-back');
ok('the button counts again', await count() === '1');
const kept = () => page.evaluate(() => new Promise((resolve) => {
  indexedDB.open('site-report').onsuccess = ({ target: { result: db } }) => {
    const store = db.transaction('draft').objectStore('draft');
    store.getAllKeys().onsuccess = ({ target: { result: keys } }) => { store.get('others').onsuccess = ({ target: { result } }) => { db.close(); resolve({ keys, others: result.map(({ id }) => `other:${id}`) }); }; };
  };
}));
const inStore = await kept();
ok('no photos are left behind', eq(inStore.keys.filter((key) => key.startsWith('other:')).sort(), inStore.others.sort()) && inStore.others.length === 1, JSON.stringify(inStore));

// A phone that keeps nothing more
await page.evaluate(() => {
  const { put } = IDBObjectStore.prototype;
  IDBObjectStore.prototype.put = function (value, key) { if (String(key).startsWith('other:')) throw new Error('no room'); return put.call(this, value, key); };
  Telegram.WebApp.showConfirm = (message, answer) => { window.asked_ = message; answer(false); };
});
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForFunction(() => window.asked_?.startsWith('Replace the report'));
ok('asks before it would be lost', await page.isVisible('#drafts') && await page.inputValue('#title') === 'Rebar on level 3');
await page.evaluate(() => { Telegram.WebApp.showConfirm = (message, answer) => answer(true); });
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
ok('or the user lets it go', await page.inputValue('#title') === '' && await count() === '1');

// Many of them
await page.reload();
await page.waitForSelector('#groups label');
for (let i = 1; i <= 12; i++) {
  await page.fill('#title', `Report ${i}`);
  await page.click('#open-drafts');
  await page.click('#new-draft');
  await page.waitForSelector('#form:visible');
}
ok('twelve more', await count() === '13' && eq((await names()).slice(0, 3), ['Report 12', 'Report 11', 'Report 10']), await count());
await page.locator('#draft-list .use').last().click();
await page.waitForSelector('#form:visible');
ok('the oldest one opens', await page.inputValue('#title') === 'គ្រឹះអគារ' && await count() === '12', await page.inputValue('#title'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
