// A broken connection: the report goes out by itself, once and only once.
import { call, env, login, ok, pack, sent, state, summary, tick, worker } from './common.mjs';
import { drawn, openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const app = await openApp(); // also makes 42 the owner
const { page, errors, close } = app;
const DARA = 7000000001;
state.members = { '-100': { 42: 'member', [DARA]: 'member' }, '-200': { 42: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.setGroup('-200', 'Client');
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');

// ---- The server ----
const upload = (info, pdf = '%PDF-1.7 x', who = login(42)) => {
  const [headers, body] = pack({ id: 'a1', title: 'Wall', date: '2026-12-25', groups: ['-100'], details: {}, ...info }, pdf);
  return call('/api/report', { 'x-init-data': who, ...headers }, body);
};
const documents = () => sent.filter((m) => m.method === 'sendDocument').length;
let n = documents();
ok('asked before it arrives', (await upload({ key: 'k1' }, '')).status === 404 && documents() === n);
const first = await upload({ key: 'k1', number: '001' });
const answer = await first.text();
ok('sent to the chat and the group', first.status === 200 && documents() === n + 2, answer);
const again = await upload({ key: 'k1', number: '001' });
const asked = await upload({ key: 'k1', number: '001' }, '');
ok('the same PDF again: the same answer, and nothing is sent', again.status === 200 && await again.text() === answer && await asked.text() === answer && asked.headers.get('content-type') === 'application/json' && documents() === n + 2);
ok('it is only known to who sent it', (await upload({ key: 'k1', id: 'b1' }, '', login(DARA))).status === 404);
n = documents();
const quick = globalThis.fetch;
let letGo;
const held = new Promise((go) => { letGo = go; });
globalThis.fetch = async (url, options) => { if (String(url).endsWith('/sendDocument')) await held; return quick(url, options); };
const slow = upload({ key: 'k2' });
await new Promise((go) => setTimeout(go, 200));
const meanwhile = [(await upload({ key: 'k2' })).status, (await upload({ key: 'k2' }, '')).status];
globalThis.fetch = quick;
letGo();
ok('while the first one is at work, the others wait', eq(meanwhile, [425, 425]) && (await slow).status === 200 && documents() === n + 2, meanwhile.join());
state.fail = () => true;
const refused = await upload({ key: 'k3' });
state.fail = null;
ok('after a failure it can be sent again', refused.status === 502 && (await upload({ key: 'k3' }, '')).status === 404 && (await upload({ key: 'k3' })).status === 200);
n = documents();
await upload({});
await upload({});
ok('without a key, as before', documents() === n + 4);
const raw = (words) => call('/api/report', { 'x-init-data': login(42), 'x-info-size': '4' }, words);
ok('nonsense', (await raw('null%PDF-1.7')).status === 400 && (await raw('nul!%PDF-1.7')).status === 400 && (await upload({ key: { a: 1 } }, 'junk')).status === 400);
const late = [];
{
  const [headers, body] = pack({ key: 'k4', id: 'a4', title: 'Late', date: '' });
  await worker.fetch(new Request('https://bot.example/api/report', { method: 'POST', headers: { 'x-init-data': login(42), ...headers }, body }), env, { waitUntil: (work) => late.push(work) });
}
ok('goes on without the phone', late.length === 1 && (await late[0]).status === 200);
const real = Date.now;
await env.dir.upload('42:k5', true);
ok('a try that never ended', (await env.dir.upload('42:k5', false)).isBusy === true);
Date.now = () => real() + 121e3;
ok('gives way after two minutes', eq(await env.dir.upload('42:k5', true), {}) && (await env.dir.upload('42:k5', true)).isBusy);
Date.now = () => real() + 31 * 864e5;
await env.dir.upload('42:k6', true);
await env.dir.answerUpload('42:k6', '{}');
ok('old ones are forgotten', eq(await env.dir.upload('42:k1', false), {}) && eq(await env.dir.upload('42:k6', false), { answer: '{}' }));
Date.now = real;

// ---- The app ----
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

n = documents();
await online(false);
await page.click('#submit');
await drawn(page);
ok('the PDF is made without a connection', await text('#send') === 'Send');
await page.click('#send');
await waits();
ok('says that it goes out by itself', await text('#check-status') === 'No connection. The report goes out by itself when the internet is back, or when you open the app again.', await text('#check-status'));
ok('the page can be used meanwhile', await page.evaluate(() => !document.querySelector('#check').inert && window.backShown && !document.querySelector('#check').matches('.sending')) && await page.isVisible('#check-back'));
ok('the phone knows that it waits', (await kept())?.opened === 0 && Boolean((await kept())?.key));
await page.click('#send');
await page.waitForFunction(() => document.querySelector('#send').textContent === 'Sending…' && document.querySelector('#check').inert, null, { polling: 20 });
await waits();
ok('a tap tries at once, and it still waits', documents() === n);
await online(true);
await isSent();
ok('and then it is sent, once', documents() === n + 2 && (await text('#sent-note')).startsWith('The PDF is in your chat and in Site team.') && await kept() === null, await text('#sent-note'));
await reopen('#done');
ok('and stays sent', await page.isVisible('#again'));

// The server gets the report, but the phone does not get the answer
await change('First floor');
n = documents();
let tries = 0;
await page.route('**/api/report', async (route) => {
  tries++;
  if (tries === 1) { await route.fetch(); return route.abort(); }
  return route.continue();
});
await page.click('#send');
await isSent();
ok('a lost answer: asked again, not sent again', documents() === n + 2 && tries === 2 && (await reports())[0] === 'First floor' && (await text('#sent-note')).includes('It replaces the earlier one.'), `${documents() - n} ${tries}`);
await page.unroute('**/api/report');

// It breaks during the upload
await change('Second floor');
n = documents();
tries = 0;
const sizes = [];
await page.route('**/api/report', (route) => {
  tries++;
  sizes.push(route.request().postDataBuffer()?.length ?? 0);
  return tries < 4 ? route.abort() : route.continue();
});
await page.click('#send');
await waits();
await page.evaluate(() => window.dispatchEvent(new Event('online')));
await page.waitForTimeout(900);
await waits();
await page.click('#send');
await waits();
await page.click('#send');
await isSent();
ok('it breaks a few times', documents() === n + 2 && tries === 5 && (await reports())[0] === 'Second floor', `${tries}: ${sizes.join()}`);
ok('a new try starts with a question', sizes[1] < 5000 && sizes[2] < 5000 && sizes[3] < 5000 && sizes[4] > 20000, sizes.join());
await page.unroute('**/api/report');

// Going back stops it
await change('Fourth floor');
n = documents();
await online(false);
await page.click('#send');
await waits();
await page.evaluate(() => window.back_());
await page.waitForSelector('#form:visible');
ok('back to the report', await text('#status') === 'The report has not been sent.' && await page.inputValue('#title') === 'Fourth floor', await text('#status'));
await online(true);
await page.waitForTimeout(3500);
ok('then nothing goes out', documents() === n && await page.isVisible('#form') && await kept() === null);
await reopen();
await page.waitForTimeout(500);
ok('not later either', documents() === n && await page.isVisible('#form'));
await page.click('#submit');
await drawn(page);
ok('it can be sent as usual', await text('#send') === 'Send' && await page.isEnabled('#send'));
await page.click('#send');
await isSent();

// The server refuses it once it arrives
await page.click('#again');
await page.fill('#title', 'Fifth floor');
await page.setInputFiles('#picker', ['plain.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 1 && !document.querySelector('#submit').disabled);
const number = await page.inputValue('#number');
await page.click('#submit');
await drawn(page);
await online(false);
await page.click('#send');
await waits();
await env.dir.claim('group:-100', number, 'someone else');
await online(true);
await page.waitForSelector('#form:visible');
ok('the number is taken meanwhile', (await text('#status')).startsWith(`Report no. ${number} is already used`) && await kept() === null, await text('#status'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
