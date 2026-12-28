// The app is closed while a report waits for a connection, or something else keeps it from going out.
import { env, ok, sent, state, summary, tick } from './common.mjs';
import { drawn, openApp } from './app.mjs';

const app = await openApp(); // also makes 42 the owner
const { page, errors, close } = app;
const DARA = 7000000001;
state.members = { '-100': { 42: 'member', [DARA]: 'member' }, '-200': { 42: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.setGroup('-200', 'Client');
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');

let n;
const documents = () => sent.filter((m) => m.method === 'sendDocument').length;
const text = (query, on = page) => on.textContent(query);
const reopen = async (ready = '#form') => { await page.reload(); await page.waitForSelector(`${ready}:visible`); };
const change = async (title) => { await page.click('#edit-report'); await page.fill('#title', title); await page.click('#submit'); await drawn(page); };
const online = (is) => page.context().setOffline(!is);
const waits = (on = page) => on.waitForFunction(() => /Try again/.test([...document.querySelectorAll('#send, #request-next')].map((el) => el.offsetParent && el.textContent).join()));
const isSent = () => page.waitForSelector('#done:visible');
const reports = async () => (await env.dir.reports(42, [], Date.now() + 1e4, 99)).map(({ title }) => title);
const kept = () => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open('site-report');
  open.onsuccess = () => { const get = open.result.transaction('draft').objectStore('draft').get('current'); get.onsuccess = () => { open.result.close(); resolve(get.result?.waiting ?? null); }; };
}));
await reopen();
await page.waitForSelector('#groups label');
await page.fill('#title', 'Ground floor');
await page.setInputFiles('#picker', ['wide.jpg', 'tall.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
await tick(page, 'Site team');
await page.waitForTimeout(100);

// A report to start with
await page.click('#submit');
await drawn(page);
await page.click('#send');
await isSent();

// The app is closed meanwhile
await change('Third floor');
n = documents();
await online(false);
await page.click('#send');
await waits();
await online(true).then(() => page.reload()); // before the next try
await isSent();
ok('it goes out when the app is opened again', documents() === n + 2 && (await reports())[0] === 'Third floor' && await kept() === null, await text('#done h1'));
await change('Third floor, sent');
n = documents();
await page.route('**/api/report', async (route) => { await route.fetch(); return route.abort(); });
await page.click('#send');
await waits();
await page.unroute('**/api/report');
await page.reload();
await isSent();
ok('or it had arrived before', documents() === n + 2 && (await reports())[0] === 'Third floor, sent');

// Something goes wrong each time: the app does not try for ever
await change('Fifth floor');
await online(false);
await page.click('#send');
await waits();
await online(true);
await page.context().route('**/api/report', (route) => route.abort());
for (const time of [1, 2, 3]) {
  await page.reload();
  await waits();
  if (time === 3) ok('it is counted', (await kept()).opened === 3, JSON.stringify(await kept()));
}
await reopen();
await page.waitForFunction(() => document.querySelector('#status').textContent);
ok('after three times the user has to look', await text('#status') === 'The report has not been sent.' && await kept() === null, await text('#status'));
await page.context().unroute('**/api/report');

// A login that is too old by then
await page.click('#submit');
await drawn(page);
await page.route('**/api/report', (route) => route.fulfill({ status: 401, body: 'expired' }));
await page.click('#send');
await page.waitForSelector('#check-status.error');
ok('an old login: it goes out after the next opening', (await text('#check-status')).startsWith('Your session has expired') && Boolean(await kept()));
await page.unroute('**/api/report');
n = documents();
await page.reload();
await isSent();
ok('and so it does', documents() === n + 2 && (await reports())[0] === 'Fifth floor');

// Opened from a button in the chat while a report waits
await page.click('#edit-report');
await page.fill('#title', 'Fifth floor, east');
await page.click('#submit');
await drawn(page);
await online(false);
await page.click('#send');
await waits();
await online(true);
state.files.PHOTO = await import('node:fs').then((fs) => fs.readFileSync('wide.jpg'));
await env.dir.addPhoto({ userId: 42, messageId: 9001, fileId: 'PHOTO', caption: 'Stairs', origin: 'https://bot.example' });
n = documents();
await page.goto(`${new URL(page.url()).origin}/?photos=1`);
await page.waitForFunction(() => document.querySelector('#photos textarea')?.value === 'Stairs');
ok('first the report that waits, then the new one', documents() === n + 2 && (await reports())[0] === 'Fifth floor, east' && await page.locator('.thumb').count() === 1 && await page.isVisible('#form'));

// A phone that does not notice that the connection is gone
await page.goto(`${new URL(page.url()).origin}/`);
await page.waitForSelector('#form:visible');
await page.clock.install();
await page.fill('#title', 'Roof');
await page.click('#submit');
await drawn(page);
let hangs = true;
await page.route('**/api/report', (route) => (hangs ? undefined : route.continue()));
await page.click('#send');
await page.waitForTimeout(300);
await page.clock.runFor(50000);
ok('a slow upload is left alone', await text('#send') !== 'Try again', await text('#send'));
await page.clock.runFor(75000);
await waits();
hangs = false;
n = documents();
await page.click('#send');
await page.clock.runFor(1000);
await isSent();
ok('without any progress it is tried again', documents() === n + 2, documents() - n);
await page.unroute('**/api/report');

// ---- The person who signs ----
await page.click('#again');
await page.clock.runFor(500);
await page.fill('#title', 'To sign');
await page.setInputFiles('#picker', ['plain.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 1 && !document.querySelector('#submit').disabled);
await page.check('#sign');
await page.click('#ask-checker');
await page.click('#team-list li:nth-child(2) button');
await page.click('#submit');
await drawn(page);
await page.click('#send');
await isSent();
const { pathname, search } = new URL(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url);
const other = await openApp({ id: DARA, name: 'Dara', address: pathname + search, ready: '#request' });
const phone = other.page;
const signs = async () => {
  await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Sign');
  await phone.click('#request-next');
  const pad = await phone.locator('#pad-ink').boundingBox();
  await phone.mouse.move(pad.x + 60, pad.y + 60);
  await phone.mouse.down();
  await phone.mouse.move(pad.x + 200, pad.y + 90, { steps: 5 });
  await phone.mouse.up();
  await phone.click('#pad-done');
  await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Send');
};
await signs();
n = documents();
await phone.context().setOffline(true);
await phone.click('#request-next');
await waits(phone);
ok('the signed one waits too, while the page is open', await text('#request-status', phone) === 'No connection. Keep this open: the report goes out by itself when the internet is back.' && await phone.isHidden('#request-pen') && await phone.evaluate(() => !document.querySelector('#request').inert), await text('#request-status', phone));
let tries = 0;
await phone.route('**/api/check/sign', async (route) => {
  if (++tries !== 2) return route.continue(); // the first one is a question
  await route.fetch(); // the PDF arrives, but not the answer
  return route.abort();
});
await phone.context().setOffline(false);
await phone.waitForSelector('#signed:visible');
ok('signed and sent, once', tries === 3 && await text('#signed-title', phone) === 'Signed and sent' && (await text('#signed-note', phone)).includes('Site team') && documents() - n === 2, `${documents() - n} ${await text('#signed-note', phone)}`);

ok('no page errors', !errors.length && !other.errors.length, [...errors, ...other.errors].join());
summary();
await close();
await other.close();
