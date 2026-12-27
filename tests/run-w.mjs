// Someone else on the team checks the report and signs it on their own phone.
import { call, env, hook, login, ok, pack, pdfReader, sent, state, summary, tick, ticked } from './common.mjs';
import { compare, difference, drawn, openApp, readPdf, shots } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [OWNER, DARA, ANN, BEN] = [42, 7000000001, 7000000002, 7000000003];
const member = async (id, username, name) => {
  await env.dir.addMember(id, null);
  await env.dir.admit(id, username, name);
  return (await env.dir.members()).find((m) => m.userId === id).id;
};
const app = await openApp(); // also makes 42 the owner
const { page, browser, errors, close } = app;

// ---- The server ----
const me = login(OWNER);
const post = (path, body, who = me) => call(`/api/${path}`, { 'x-init-data': who }, JSON.stringify(body ?? {}));
const send = (path, info, who = me, pdf) => { const [headers, body] = pack(info, pdf); return call(`/api/${path}`, { 'x-init-data': who, ...headers }, body); };
const history = async (who = me) => (await (await post('history', {}, who)).json()).reports;
const since = async (action) => { const n = sent.length; const result = await action(); return [result, sent.slice(n)]; };

state.members = { '-100': { [OWNER]: 'member', [ANN]: 'member' }, '-200': { [OWNER]: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.setGroup('-200', 'ក្រុមការងារ');
const dara = await member(DARA, 'dara_sok', 'Dara User');
const ann = await member(ANN, null, 'Ann User');
await env.dir.addMember(null, 'not_opened');
const [asDara, asAnn] = [login(DARA, 'Dara'), login(ANN, 'Ann')];

ok('the team: everyone else who has opened the bot', eq((await (await post('team')).json()).team, [{ id: ann, username: null, name: 'Ann User' }, { id: dara, username: 'dara_sok', name: 'Dara User' }]), JSON.stringify(await (await post('team')).json()));
await post('setup');
ok('the owner is in it once they have opened the app', eq((await (await post('team', {}, asAnn)).json()).team.map((p) => [p.id, p.name]), [[0, 'Test User'], [dara, 'Dara User']]), await (await post('team', {}, asAnn)).text());
ok('strangers do not see it', (await post('team', {}, login(555))).status === 403);

const data = { language: 'km', author: 'Test User', logos: 1, signature: [[1, 2, 3, 4]], at: '2026-12-25T16:10' };
const report = (o = {}) => ({
  id: 'r1', title: 'Rebar', number: 'W-1', date: '2026-12-25', author: 'Test User', project: 'Tower', suffix: '_CVN', groups: ['-100', '-200'],
  details: { checker: 'Dara Sok', photos: [] }, check: { who: dara, data }, ...o,
});
let [res, news] = await since(() => send('report', report()));
ok('the author and the checker get it, but no group yet', res.status === 200 && eq(await res.json(), { failed: [], replaces: false, last: 'W-1' }) && news.length === 2 && news[0].chat === String(OWNER) && news[1].chat_id === DARA, JSON.stringify(news.map((m) => m.chat ?? m.chat_id)));
ok('the author reads who signs', news[0].caption.startsWith('Rebar\nTower  |  W-1\n\nWaiting for Dara User to sign.') && news[0].caption.includes('រង់ចាំ') && news[0].name === '2026-12-25 Tower Rebar W-1_CVN.pdf', news[0].caption);
const button = news[1].reply_markup.inline_keyboard[0][0];
ok('the checker gets the PDF with a button', /^FILE\d+$/.test(news[1].document) && news[1].caption.includes('Test User asks you to check and sign') && button.web_app.url === 'https://bot.example/?check=r1', JSON.stringify(button));
ok('Sent reports says that it waits', eq((await history()).map((r) => [r.id, r.waiting, r.groups]), [['r1', 'Dara User', []]]) && (await history(asAnn)).length === 0);
ok('and opens with its groups', eq((await (await post('history/details', { id: 'r1' })).json()).groups, ['-100', '-200']));

const open = async (who = asDara, id = 'r1') => { const answer = await post('check/details', { id }, who); return answer.ok ? answer.json() : answer.status; };
const asked = await open();
ok('the checker gets what the PDF needs', eq({ ...asked, version: 0 }, { checker: 'Dara Sok', photos: [], project: 'Tower', id: 'r1', number: 'W-1', title: 'Rebar', date: '2026-12-25', author: 'Test User', language: 'km', logos: 1, suffix: '_CVN', from: 'Test User', signatures: { author: { strokes: [[1, 2, 3, 4]], at: '2026-12-25T16:10' } }, version: 0, groups: ['Site team', 'ក្រុមការងារ'] }) && asked.version > 0, JSON.stringify(asked));
ok('and the PDF', (await (await post('check/pdf', { id: 'r1' }, asDara)).text()).startsWith('%PDF-'));
ok('nobody else does', eq([await open(asAnn), await open(me), await open(login(555)), await open(asDara, 'r2'), (await post('check/details', {}, asDara)).status, (await post('check/pdf', { id: 'r1' }, asAnn)).status], [404, 404, 403, 404, 404, 404]));
const signIt = (version = asked.version, who = asDara, pdf = '%PDF-signed') => send('check/sign', { id: 'r1', version }, who, pdf);
[res, news] = await since(async () => [(await signIt(asked.version, asAnn)).status, (await signIt(asked.version, me)).status, (await signIt(asked.version - 1)).status, (await signIt(null)).status, (await signIt(asked.version, asDara, 'no pdf')).status, (await send('check/sign', {}, asDara)).status]);
ok('only the checker can sign, and only what they saw', eq(res, [409, 409, 409, 409, 400, 409]) && !news.length, JSON.stringify([res, news.length]));

state.fail = (m) => m.method === 'editMessageMedia' || (m.method === 'sendDocument' && m.chat === String(DARA));
[res, news] = await since(() => signIt());
state.fail = null;
ok('Telegram does not take it', res.status === 502 && !news.length && (await history())[0].waiting === 'Dara User');
state.fail = (m) => m.chat_id === '-200';
[res, news] = await since(() => Promise.all([signIt(), signIt()])); // a double tap
state.fail = null;
ok('signed once, also with a double tap', eq(res.map((r) => r.status).sort(), [200, 409]), res.map((r) => r.status).join());
const answer = await res.find((r) => r.ok).json();
ok('says which group did not get it', eq(answer, { missed: ['ក្រុមការងារ'] }), JSON.stringify(answer));
const [inPlace, group, back] = news;
ok('the signed PDF takes the place of the request', news.length === 3 && inPlace.method === 'editMessageMedia' && inPlace.chat === String(DARA) && inPlace.message_id && inPlace.buf.toString() === '%PDF-signed' && inPlace.caption.includes('You signed this report') && !inPlace.reply_markup && inPlace.name === '2026-12-25 Tower Rebar W-1_CVN.pdf', JSON.stringify([inPlace.method, inPlace.caption]));
ok('then it goes to the group', group.chat_id === '-100' && group.caption === 'Rebar\nTower  |  W-1\nChecked by Dara Sok / ពិនិត្យដោយ Dara Sok', group.caption);
ok('and to the author', back.chat_id === OWNER && back.document === group.document && back.caption.includes('Signed by Dara User.') && back.caption.includes('could not be posted in ក្រុមការងារ'), back.caption);
ok('Sent reports has the signed one', eq((await history()).map((r) => [r.waiting, r.groups]), [['', ['Site team']]]) && (await history(asAnn)).length === 1 && (await (await post('history/pdf', { id: 'r1' })).text()) === '%PDF-signed');
ok('nothing is left to sign', await open() === 404 && (await signIt()).status === 409 && !(await env.dir.check('r1')));

// Without a message to replace
await send('report', report({ id: 'r3', number: 'W-3' }));
let version = (await open(asDara, 'r3')).version;
state.fail = (m) => m.method === 'editMessageMedia';
[res, news] = await since(() => send('check/sign', { id: 'r3', version }, asDara));
state.fail = null;
ok('or it comes as a new message', res.status === 200 && news[0].method === 'sendDocument' && news[0].chat === String(DARA) && news.length === 4);

// Nobody there
for (const [name, check, fail] of [
  ['someone who left the bot', { who: dara, data }, (m) => m.method === 'sendChatAction'], ['someone unknown', { who: 999, data }], ['oneself', { who: 0, data }], ['no person', { who: 'x' }],
]) {
  state.fail = fail ?? null;
  [res, news] = await since(() => send('report', report({ id: 'r4', number: 'W-4', check })));
  state.fail = null;
  ok(`${name}: nothing is sent`, res.status === 424 && !news.length && !(await env.dir.report('r4')) && await env.dir.last('project:tower') === 'W-3', res.status);
}

// A correction
await send('report', report({ id: 'r5', number: 'W-5' }));
const first = (await open(asDara, 'r5')).version;
const request = sent.at(-1).message_id ?? 1000 + sent.length - 1;
await env.dir.alarm(); // the older messages of other reports go
await new Promise((go) => setTimeout(go, 5));
[res, news] = await since(async () => { const answer = await send('report', report({ id: 'r5', number: 'W-5', title: 'Rebar again' })); await env.dir.alarm(); return answer; });
const gone = news.filter((m) => m.method === 'deleteMessage');
ok('a newer version takes the place of the older one, for both', res.status === 200 && news.length === 4 && eq(gone.map((m) => m.chat_id).sort(), [String(OWNER), String(DARA)].sort()) && gone.some((m) => Number(m.message_id) === Number(request)), JSON.stringify([gone, request]));
version = (await open(asDara, 'r5')).version;
ok('only the newer one can be signed', version !== first && (await send('check/sign', { id: 'r5', version: first }, asDara)).status === 409 && (await open(asDara, 'r5')).title === 'Rebar again');
await hook({ message: { chat: { id: -100, type: 'group', title: 'Site team' }, from: { id: OWNER }, migrate_to_chat_id: -10099 } });
state.members['-10099'] = state.members['-100'];
[res, news] = await since(() => send('check/sign', { id: 'r5', version }, asDara));
ok('also in a group that moved meanwhile', res.status === 200 && eq(await res.json(), { missed: [] }) && news.some((m) => m.chat_id === '-10099'), news.map((m) => m.chat_id).join());
await send('report', report({ id: 'r6', number: 'W-6', groups: [] }));
const forDara = sent.at(-1).message_id;
[res, news] = await since(async () => { const answer = await send('report', report({ id: 'r6', number: 'W-6', groups: [], check: undefined })); await env.dir.alarm(); return answer; });
const noted = news.find((m) => m.method === 'editMessageCaption');
ok('the author can also send it without a signature: the request loses its button', res.status === 200 && noted.chat_id === String(DARA) && noted.message_id === forDara && noted.caption === 'Rebar\nTower  |  W-6\n\nThere is a newer version of this report.\nមានកំណែថ្មីនៃរបាយការណ៍នេះ។' && !noted.reply_markup && await open(asDara, 'r6') === 404 && (await history())[0].waiting === '', JSON.stringify(noted));
await send('report', report({ id: 'r7', number: 'W-7', groups: [] }));
await env.dir.removeMember(dara);
ok('someone who left the team cannot open it', await open(asDara, 'r7') === 403);
await env.dir.addMember(DARA, null);
ok('until they are back', typeof await open(asDara, 'r7') === 'object');
ok('Sent reports has no signatures', !JSON.stringify(await history()).includes('strokes'));

// ---- The author's app ----
const text = (query) => page.textContent(query);
await member(BEN, null, 'សុខ បេន');
await page.reload();
await page.waitForSelector('#groups label');
const write = async (where, share = 0.2) => {
  const { x, y, width, height } = await where.locator('#pad-ink').boundingBox();
  await where.mouse.move(x + width * share, y + height * 0.5);
  await where.mouse.down();
  for (let i = 1; i <= 20; i++) await where.mouse.move(x + width * (share + 0.02 * i), y + height * (0.45 + 0.15 * Math.sin(i * 0.8)));
  await where.mouse.up();
};
const people = async () => {
  await page.click('#ask-checker');
  await page.waitForFunction(() => document.querySelectorAll('#team-list li').length > 1 && !document.querySelector('#team-status').textContent);
  return page.locator('#team-list .use').evaluateAll((rows) => rows.map((row) => `${row.querySelector('.name').textContent}${row.getAttribute('aria-pressed') === 'true' ? ' ✓' : ''}`));
};
const pick = (name) => page.locator('#team-list .use', { hasText: name }).click();
const line = () => text('#form .goes-to');
const box = () => page.locator('[data-signer=checker]').innerText();

await page.fill('#title', 'Checked elsewhere');
await page.fill('#date', '2026-12-25');
await page.fill('#project', 'Riverside Tower');
await page.fill('#number', 'W-20');
await page.setInputFiles('#picker', ['dated.jpg', 'tall.jpg', 'wide.jpg', 'plain.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4 && !document.querySelector('#submit').disabled);
await page.locator('#photos textarea').nth(0).fill('Entrance');
await page.locator('#photos textarea').nth(1).fill('ដែកសសរ');
ok('nobody to choose without signature lines', await page.isHidden('#ask-checker'));
await page.check('#sign');
ok('a list with this phone first', eq(await people(), ['Signs on this phone ✓', 'Ann User', 'Dara User', 'សុខ បេន']), JSON.stringify(await page.locator('#team-list .name').allTextContents()));
ok('the back button closes it', await page.evaluate(() => { const shown = window.backShown; window.back_(); return shown && !document.querySelector('#team').open; }));
await tick(page, 'Site team', 'ក្រុមការងារ');
await page.check('#other');
await page.locator('[data-signer=checker]').click();
await write(page);
await page.click('#pad-done');
await people();
await pick('Dara');
ok('chosen: the name is filled in', await page.inputValue('#checker') === 'Dara User' && await box() === 'Checked by\nSigns on their own phone' && await page.isHidden('#sign-again'), await box());
ok('says where it goes first', await line() === 'First to Dara User to sign, then to Site team, ក្រុមការងារ' && await page.isHidden('#other-chat'), await line());
await page.fill('#checker', 'លោក សុខ ដារ៉ា');
ok('the name can be written in another way', await box() === 'Checked by\nSigns on their own phone' && (await line()).startsWith('First to Dara User'));
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
ok('kept after closing', (await line()).startsWith('First to Dara User') && await box() === 'Checked by\nSigns on their own phone' && await page.inputValue('#checker') === 'លោក សុខ ដារ៉ា', await line());
await page.locator('[data-signer=checker]').click();
await page.waitForSelector('#team[open]');
await page.waitForFunction(() => document.querySelectorAll('#team-list li').length > 1);
ok('the box opens the list', (await page.locator('#team-list [aria-pressed=true] .name').textContent()) === 'Dara User');
await pick('Signs on this phone');
ok('back to this phone, with the signature from before', await box() === 'Checked by' && await page.isVisible('#other-chat') && (await line()).startsWith('Will also be sent to'), await box());
await people();
await pick('Dara');
await page.fill('#checker', '');
ok('without a name there is nobody to ask', await box() === 'Checked by' && (await line()).startsWith('Will also'));
await people();
await pick('Dara');
await page.fill('#checker', 'លោក សុខ ដារ៉ា');
await page.uncheck('#sign');
ok('nor without signature lines', (await line()).startsWith('Will also'));
await page.check('#sign');
ok('until they are back', (await line()).startsWith('First to Dara User'));

// Everything that can be in a report
await page.click('[data-signer=author]');
await write(page, 0.4);
await page.click('#pad-done');
await page.fill('#summary', 'All good.\nល្អណាស់');
await page.fill('#location', 'Phnom Penh');
await page.setInputFiles('#logo-file', ['logo.png', 'logo-tall.png']);
await page.waitForFunction(() => document.querySelectorAll('#logos .logo').length === 2);
await page.locator('.title').first().click();
await page.keyboard.insertText('ជាន់ទី ៣');
await page.locator('.join').nth(2).click();
await page.check('#cover');
await page.locator('#cover-photos label').nth(2).click();
await page.locator('.thumb').first().click();
await page.click('#text-open');
await page.fill('#words-text', 'ទ្វារ');
await page.click('#words-form button');
await page.setInputFiles('#draw-picture', 'tall.jpg');
await page.waitForSelector('#draw-marks .picture');
await page.click('#draw-done');
await page.click('#sheet-close');
await page.check('[value=km]');

const reader = await pdfReader(browser);
await page.click('#submit');
await drawn(page);
ok('Khmer', (await text('#check .goes-to')).startsWith('ផ្ញើទៅ Dara User ចុះហត្ថលេខាជាមុន រួចផ្ញើទៅ Site team'), await text('#check .goes-to'));
state.fail = (m) => m.method === 'sendChatAction';
await page.click('#send');
await page.waitForSelector('#form:visible');
ok('not reached: back to the report', (await text('#status')).startsWith('bot មិនអាចទាក់ទង') && !(await env.dir.reports(OWNER, [], Date.now() + 1, 99)).some((r) => r.number === 'W-20'));
state.fail = null;
await page.click('#submit');
await drawn(page);
const authorSees = await shots(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
const [pdf, ask] = sent.slice(-2);
ok('the done screen says what happens next', (await text('#sent-note')).startsWith('Dara User បានទទួល') && (await text('#sent-note')).includes('Site team') && await page.isHidden('#share') && await page.isVisible('#close'), await text('#sent-note'));
await page.click('#done-history');
await page.waitForSelector('#reports li');
await page.click('#history-back');
await page.waitForSelector('#done:visible');
ok('and still after looking at Sent reports', (await text('#sent-note')).startsWith('Dara User បានទទួល') && await page.isVisible('#close'), await text('#sent-note'));
await page.click('#done-history');
await page.waitForSelector('#reports li');
await page.locator('#reports summary').first().click();
ok('Sent reports waits too', await text('#reports .awaited') === 'រង់ចាំ Dara User ចុះហត្ថលេខា' && await page.locator('#reports .share').first().isHidden(), await text('#reports .awaited'));
ok('but not for the others', await page.locator('#reports .awaited:not(:empty)').count() === 2); // and r7
await page.locator('#reports .edit').first().click();
await page.waitForSelector('#form:visible');
ok('a correction goes to the same person and groups', (await line()).startsWith('ផ្ញើទៅ Dara User') && eq(await ticked(page), ['Site team', 'ក្រុមការងារ']) && await page.isChecked('#cover'), await line());

// ---- The checker's app ----
const { pathname, search } = new URL(ask.reply_markup.inline_keyboard[0][0].web_app.url);
const other = await openApp({ id: DARA, name: 'Dara', address: '/', ready: '#form' });
const phone = other.page;
await phone.fill('#title', 'My own report');
await phone.setInputFiles('#picker', ['wide.jpg']);
await phone.waitForFunction(() => document.querySelectorAll('.thumb').length === 1 && !document.querySelector('#submit').disabled);
await phone.waitForTimeout(600);
const address = new URL(phone.url()).origin + pathname + search;
let refuse = 1;
await phone.route('**/api/check/pdf', (route) => (refuse-- > 0 ? route.abort() : route.continue()));
const next = () => phone.textContent('#request-next');
const openRequest = async () => { await phone.goto(address); await phone.waitForSelector('#request:visible'); };
await openRequest();
await phone.waitForSelector('#request-status.error');
ok('a bad connection: try again', await next() === 'Try again' && await phone.isHidden('#request-pen') && await phone.isHidden('#request-goes-to'), await phone.textContent('#request-status'));
await phone.click('#request-next');
await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Sign');
await drawn(phone, 0, '#request');
ok('says who asks, and where it goes', (await phone.textContent('#request-note')).startsWith('Test User asks you to check and sign') && await phone.textContent('#request-goes-to') === 'Will be sent to Test User, Site team, ក្រុមការងារ', await phone.textContent('#request-goes-to'));
const checkerSees = await shots(phone, '#request');
ok('the checker sees the same pages', checkerSees.length === authorSees.length && checkerSees.length > 1, checkerSees.length);
const same = await compare(reader, pdf.buf, checkerSees, 'asked');
ok('exactly as in the PDF', same.out.every((sheet) => sheet.same && sheet.far < 0.3), JSON.stringify(same.out));

await phone.click('#request-next');
ok('the pad says who signs', (await phone.innerText('#pad p')).startsWith('Checked by\nលោក សុខ ដារ៉ា') && await phone.evaluate(() => window.backShown), await phone.innerText('#pad p'));
await phone.evaluate(() => window.back_());
ok('back closes the pad', await phone.evaluate(() => !document.querySelector('#pad').open) && await next() === 'Sign');
await phone.click('#request-next');
await phone.click('#pad-done');
ok('nothing written, nothing signed', await next() === 'Sign');
await phone.click('#request-next');
await write(phone);
await phone.click('#pad-done');
await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Send');
await drawn(phone, 0, '#request');
await phone.waitForTimeout(100);
ok('shows the signature on the last page', await phone.isVisible('#request-pen') && await phone.evaluate(() => { const r = document.querySelector('#request-sheets').lastElementChild.getBoundingClientRect(); return r.bottom <= innerHeight && r.bottom > innerHeight / 2; }));
const signedPages = await shots(phone, '#request');
const byHowMuch = await Promise.all(signedPages.map((image, i) => difference(phone, image, checkerSees[i])));
ok('only that page has changed', byHowMuch.slice(0, -1).every((by) => by < 3) && byHowMuch.at(-1) > 100, byHowMuch);
state.fail = (m) => m.method !== 'sendChatAction';
await phone.click('#request-next');
await phone.waitForSelector('#request-status.error');
ok('Telegram does not take it: send again', await next() === 'Send' && (await phone.textContent('#request-status')).includes('/start'), await phone.textContent('#request-status'));
state.fail = null;
let n = sent.length;
await phone.click('#request-next');
await phone.waitForSelector('#signed:visible');
ok('signed and sent', await phone.textContent('#signed-note') === 'The signed PDF is in your chat and went to Test User, Site team, ក្រុមការងារ.' && sent.length === n + 4, await phone.textContent('#signed-note'));
await phone.locator('#signed .leave').click();
ok('back to the chat', await phone.evaluate(() => window.closed_ === true));
const signed = sent.slice(n).find((m) => m.buf);
const result = await compare(reader, signed.buf, signedPages, 'checked');
ok('the signed PDF is what was shown', result.out.every((sheet) => sheet.same && sheet.far < 0.3), JSON.stringify(result.out));
const [asWas, asIs] = [await readPdf(reader, pdf.buf), await readPdf(reader, signed.buf)].map((pages) => pages.map((items) => items.map((i) => `${i.text}@${i.x},${i.y}`)));
const changes = asIs.flat().filter((item) => !asWas.flat().includes(item));
ok('nothing but the signature is new', asIs.length === asWas.length && asIs.slice(0, -1).every((items, i) => eq(items, asWas[i])) && changes.length >= 1 && changes.every((item) => /ចុះហត្ថលេខា|\d\d\/\d\d\/\d{4}|^[\u1780-\u17ff\u200b ]+@/.test(item)), JSON.stringify(changes));
const strokes = (buffer) => reader.evaluate(async (data) => {
  const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
  const { fnArray, argsArray } = await (await doc.getPage(doc.numPages)).getOperatorList();
  let [curves, color] = [0, ''];
  for (const [i, fn] of fnArray.entries()) {
    if (fn === pdfjsLib.OPS.setStrokeRGBColor) color = [...argsArray[i]].join();
    if (fn === pdfjsLib.OPS.constructPath && color === '20,41,115') curves++;
  }
  return curves;
}, buffer.toString('base64'));
ok('both signatures are in it', await strokes(signed.buf) === 2 && await strokes(pdf.buf) === 1, [await strokes(pdf.buf), await strokes(signed.buf)].join());

await openRequest();
await phone.waitForSelector('#request-status.error');
ok('it cannot be signed again', (await phone.textContent('#request-status')).startsWith('This report is already signed') && await phone.isHidden('#request-next') && await phone.isHidden('#request-goes-to'));
await phone.goto(new URL(phone.url()).origin);
await phone.waitForSelector('.thumb');
ok("the checker's own report is still there", await phone.inputValue('#title') === 'My own report' && await phone.locator('.thumb').count() === 1);

// The next one: the signature is there already
await page.fill('#title', 'The next one');
await page.locator('#languages [value=en]').check();
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
ok('a signed report can be corrected and signed again', (await text('#sent-note')).startsWith('Dara User got the report to sign. The signed PDF then goes to you and to Site team, ក្រុមការងារ.'), await text('#sent-note'));
await openRequest();
await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Sign');
await phone.click('#request-next');
ok('the signature is still on the pad', await phone.evaluate(() => (document.querySelector('#pad-ink').innerHTML.match(/M /g) ?? []).length) === 1);
await phone.click('#pad-done');
await phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Send');
await drawn(phone, 0, '#request');
const usual = (await shots(phone, '#request')).at(-1);
await phone.click('#request-pen');
await phone.click('#pad-clear');
await write(phone);
await write(phone, 0.5);
await phone.click('#pad-done');
await phone.waitForFunction(() => !document.querySelector('#request').inert);
await drawn(phone, 0, '#request');
ok('or written anew', await difference(phone, (await shots(phone, '#request')).at(-1), usual) > 100);
await phone.click('#request-next');
await phone.waitForSelector('#signed:visible');

// Someone who may not use the bot any more
await env.dir.removeMember((await env.dir.members()).find((m) => m.userId === DARA).id);
await openRequest().catch(() => {});
await phone.waitForSelector('#private:visible');
ok('a former member', (await phone.textContent('#my-id')) === `ID ${DARA}`);

ok('no page errors', !errors.length && !other.errors.length, [...errors, ...other.errors].join());
summary();
await close();
await other.close();
