// The guide in the chat, a report that is sent back with a note, and the reminder to sign.
import { call, env, hook, login, ok, pack, sent, state, summary } from './common.mjs';
import { drawn, openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [OWNER, DARA, NEW] = [42, 7000000001, 7000000002];
const app = await openApp(); // also makes 42 the owner
const { page, errors, close } = app;
const me = login(OWNER);
const since = async (action) => { const n = sent.length; const result = await action(); return [result, sent.slice(n)]; };
const write = (id, text) => hook({ message: { chat: { id, type: 'private' }, from: { id, first_name: 'Someone' }, text } });
const tap = (id, data) => hook({ callback_query: { id: 'q1', from: { id }, data, message: { chat: { id }, message_id: 5 } } });

// ---- The guide ----
const picture = (m, name, id) => m?.method === 'sendPhoto' && m.chat_id === id && m.buf.toString() === name;
// A film as a file, and the same film by the id under which Telegram keeps it
const uploaded = (m, id, [name, content, seconds, small]) => m?.method === 'sendVideo' && m.chat_id === id && m.name === name && m.buf?.toString() === content && eq([m.width, m.height, m.duration, m.supports_streaming, m.small], ['720', '1280', seconds, 'true', small]);
const again = (m, id, [name]) => m?.method === 'sendVideo' && m.chat_id === id && !m.buf && m.video.startsWith(`${name} `);
const SHORT = ['film.mp4', 'FILM', '23', ['film.jpg', 'SMALL']], LONG = ['film-guide.mp4', 'LONG FILM', '151', ['film-guide.jpg', 'SMALL TOO']];
const book = (m, id) => m?.method === 'sendMediaGroup' && m.chat_id === id && eq(m.pages, ['GUIDE', 'REPORT']) && m.media.every((page) => page.type === 'photo') && m.text.startsWith('Everything that the app can do') && !m.media[1].caption;
const buttons = (m) => (m.reply_markup?.inline_keyboard ?? []).map(([b]) => b.web_app?.url ?? b.callback_data);
const APP = 'https://bot.example/';
let news = sent.filter((m) => m.method === 'sendVideo'); // the owner's first start, in openApp
ok('Start brings the film of the three steps with its sound, and a button for more', news.length === 1 && uploaded(news[0], OWNER, SHORT) && news[0].text.startsWith('You are now the owner') && news[0].text.includes('Or send your photos here') && eq(buttons(news[0]), [APP, 'guide']), JSON.stringify([news[0].text, buttons(news[0])]));
[, news] = await since(() => write(OWNER, '/start'));
ok('the next time without another upload', news.length === 1 && again(news[0], OWNER, SHORT) && news[0].caption.startsWith('Tap the button') && eq(buttons(news[0]), [APP, 'guide']), JSON.stringify(news[0]));
[, news] = await since(() => write(OWNER, '/help'));
ok('/help brings the short page, then the book and its film', news.length === 3 && picture(news[0], 'STEPS', OWNER) && news[0].text.startsWith('A report in three steps') && eq(buttons(news[0]), [APP]) && book(news[1], OWNER) && uploaded(news[2], OWNER, LONG) && news[2].text.startsWith('How to use the app, as a film with sound') && eq(buttons(news[2]), [APP]), JSON.stringify(news.map((m) => [m.method, m.text])));
[, news] = await since(() => write(OWNER, 'hello'));
ok('other words get a button for the guide', news.length === 1 && news[0].method === 'sendMessage' && eq(buttons(news[0]), [APP, 'guide']), JSON.stringify(news[0].reply_markup));
[, news] = await since(() => tap(OWNER, 'guide'));
ok('the button brings the book and its film', book(news[0], OWNER) && again(news[1], OWNER, LONG) && news[2].method === 'answerCallbackQuery' && news.length === 3, JSON.stringify(news.map((m) => m.method)));
[, news] = await since(() => tap(NEW, 'guide'));
ok('not for strangers', eq(news.map((m) => m.method), ['answerCallbackQuery']));
[, news] = await since(() => write(NEW, '/help'));
ok('who can ask to be let in', news.length === 2 && news.every((m) => m.method === 'sendMessage') && news.some((m) => m.text.includes('request was sent')));
[, news] = await since(() => tap(OWNER, `approve:${NEW}`));
ok('someone who is let in gets the film', again(news[0], NEW, SHORT) && news[0].caption.startsWith('You can now make photo reports.') && eq(buttons(news[0]), [APP, 'guide']));
state.version = '"2"';
[, news] = await since(() => write(OWNER, '/start'));
const [, next] = await since(() => write(OWNER, '/start'));
ok('a new film is uploaded once', uploaded(news[0], OWNER, SHORT) && again(next[0], OWNER, SHORT) && next[0].video.endsWith(` ${news[0].message_id}`), JSON.stringify(next[0]));
state.fail = (m) => m.method === 'sendVideo' && !m.buf;
[, news] = await since(() => write(OWNER, '/start'));
state.fail = null;
ok('also when Telegram no longer has it', news.length === 1 && uploaded(news[0], OWNER, SHORT));
state.missing = '/guide/film.mp4';
[, news] = await since(() => write(OWNER, '/start'));
state.missing = null;
state.fail = (m) => m.method === 'sendVideo';
const [, refused] = await since(() => write(OWNER, '/start'));
state.fail = null;
const [, noFilm] = await since(async () => { state.missing = '/guide/film-guide.mp4'; await tap(OWNER, 'guide'); state.missing = null; });
ok('without the film they get the page with the three steps', [news, refused].every((got) => got.length === 1 && picture(got[0], 'STEPS', OWNER) && got[0].text.startsWith('Tap the button') && eq(buttons(got[0]), [APP, 'guide'])));
ok('and the book alone', book(noFilm[0], OWNER) && noFilm[1].method === 'answerCallbackQuery' && noFilm.length === 2);
state.missing = ['/guide/film.mp4', '/guide/film-guide.mp4', '/guide/steps.jpg', '/guide/guide.jpg'];
[, news] = await since(() => write(OWNER, '/start'));
const [, noBook] = await since(() => tap(OWNER, 'guide'));
state.missing = null;
ok('without the pictures there are still the words', news.length === 1 && news[0].method === 'sendMessage' && eq(buttons(news[0]), [APP, 'guide']) && noBook[0].method === 'sendMessage' && eq(buttons(noBook[0]), [APP]));

// ---- The server: sent back ----
state.members = { '-100': { [OWNER]: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');
const dara = (await env.dir.members()).find((m) => m.userId === DARA).id;
const asDara = login(DARA, 'Dara');
const post = (path, body, who = me) => call(`/api/${path}`, { 'x-init-data': who }, JSON.stringify(body ?? {}));
const send = (info, who = me) => { const [headers, body] = pack(info); return call('/api/report', { 'x-init-data': who, ...headers }, body); };
const history = async (who = me) => (await (await post('history', {}, who)).json()).reports;
const report = (o = {}) => ({
  id: 'r1', title: 'Rebar', number: 'X-1', date: '2026-12-25', author: 'Test User', project: 'Tower', groups: ['-100'],
  details: { checker: 'Dara Sok', photos: [{ caption: 'a' }, { caption: 'b' }] }, check: { who: dara, data: { language: 'en', author: 'Test User', logos: 0 } }, ...o,
});
await send(report());
const request = sent.at(-1).message_id;
const { version } = await (await post('check/details', { id: 'r1' }, asDara)).json();
const back = (body, who = asDara) => post('check/return', { id: 'r1', version, note: 'Photo 3 is not clear', ...body }, who);
let res;
[res, news] = await since(async () => [(await back({ note: '  ' })).status, (await back({ version: version - 1 })).status, (await back({}, me)).status, (await back({ id: 'r9' })).status, (await back({}, login(555))).status]);
ok('only the checker can send it back, with a note', eq(res, [400, 409, 409, 409, 403]) && !news.length, res.join());
state.fail = (m) => m.chat_id === OWNER;
[res, news] = await since(() => back());
state.fail = null;
ok('not if the author cannot be told', res.status === 424 && !news.length && (await history())[0].waiting === 'Dara User');
const long = { note: ` Photo 3 is not clear ${'x'.repeat(400)}` };
[res, news] = await since(() => Promise.all([back(long), back(long)])); // a double tap
ok('sent back once', eq(res.map((r) => r.status).sort(), [200, 409]) && news.length === 2, res.map((r) => r.status).join());
const [told, was] = news;
const note = `Photo 3 is not clear ${'x'.repeat(279)}`;
ok('the author gets the note and a button', told.chat_id === OWNER && told.text.startsWith('Rebar\nTower  |  X-1\n\nDara User sent this report back:') && told.text.includes(`“${note}”`) && told.reply_markup.inline_keyboard[0][0].web_app.url === 'https://bot.example/?edit=r1', told.text);
ok('the request loses its button', was.method === 'editMessageCaption' && was.chat_id === DARA && was.message_id === request && was.caption.includes('You sent this report back') && !was.reply_markup, was.caption);
let [row] = await history();
ok('Sent reports has the note', row.waiting === '' && eq(row.returned, { name: 'Dara User', note }) && row.photos === 2, JSON.stringify(row));
const details = await (await post('history/details', { id: 'r1' })).json();
ok('it opens with its groups and the note', eq(details.groups, ['-100']) && eq(details.returned, { name: 'Dara User', note }));
ok('there is nothing left to sign', (await post('check/details', { id: 'r1' }, asDara)).status === 404 && (await back()).status === 409);
await hook({ message: { chat: { id: -100, type: 'group', title: 'Site team' }, from: { id: OWNER }, migrate_to_chat_id: -10099 } });
state.members['-10099'] = state.members['-100'];
ok('also in a group that moved meanwhile', eq((await (await post('history/details', { id: 'r1' })).json()).groups, ['-10099']));
await send(report({ groups: ['-10099'], title: 'Rebar again' }));
[row] = await history();
ok('a newer version waits for a signature again', row.waiting === 'Dara User' && row.returned === undefined && !(await env.dir.returned('r1')));

// ---- The reminder ----
await env.dir.alarm(); // first the earlier messages with this report go
const clock = Date.now;
const later = async (hours) => { Date.now = () => clock() + hours * 36e5; await env.dir.alarm(); Date.now = clock; };
ok('the alarm is set for a day later', Math.abs(state.alarm - Date.now() - 24 * 36e5) < 5000, state.alarm - Date.now());
[, news] = await since(() => later(23));
ok('nothing before', !news.length);
const asked = sent.findLast((m) => m.method === 'sendDocument' && m.chat_id === DARA).message_id;
[, news] = await since(() => later(25));
ok('one reminder, as an answer to the request', news.length === 1 && news[0].chat_id === DARA && news[0].text.startsWith('Rebar again\nTower  |  X-1\n\nThis report still waits') && news[0].reply_parameters.message_id === asked && news[0].reply_markup.inline_keyboard[0][0].web_app.url === 'https://bot.example/?check=r1', JSON.stringify(news));
[, news] = await since(() => later(99));
ok('and no other', !news.length);
await send(report({ id: 'r2', number: 'X-2', groups: [] }));
await send(report({ id: 'r3', number: 'X-3', groups: [] }));
await send(report({ id: 'r4', number: 'X-4', groups: [] }));
const open = async (id) => (await (await post('check/details', { id }, asDara)).json()).version;
await back({ id: 'r2', version: await open('r2') });
{ const [h, b] = pack({ id: 'r3', version: await open('r3') }); await call('/api/check/sign', { 'x-init-data': asDara, ...h }, b); }
await send(report({ id: 'r4', number: 'X-4', groups: [], check: undefined }));
await env.dir.alarm();
[, news] = await since(() => later(25));
ok('not for what was sent back, signed or withdrawn', !news.length, JSON.stringify(news.map((m) => m.text)));
for (let i = 0; i < 25; i++) await env.dir.askCheck({ id: `m${i}`, userId: DARA, name: 'Dara User', messageId: 1, groups: [], data: '{}', origin: 'https://bot.example' });
for (let i = 0; i < 25; i++) await env.dir.saveReport({ id: `m${i}`, userId: OWNER, groups: [], number: '', title: `M${i}`, date: '', author: '', fileId: 'f', details: '{}' });
state.fail = (m) => m.text?.startsWith('M3');
[, news] = await since(() => later(25));
ok('not too many at once', news.length === 9 && state.alarm > Date.now() + 23 * 36e5, news.length); // M3 did not work
const [, more] = await since(() => later(25));
[, news] = await since(() => later(25));
state.fail = null;
ok('the rest right after', more.length === 10 && news.length === 5, [more.length, news.length].join());
for (let i = 0; i < 25; i++) await env.dir.dropCheck(`m${i}`);

// ---- The checker's app ----
await page.reload();
await page.waitForSelector('#groups label');
await page.fill('#title', 'Checked elsewhere');
await page.fill('#project', 'Riverside Tower');
await page.fill('#date', '2026-12-25');
await page.locator('#groups label').first().click();
await page.fill('#number', 'X-20');
await page.setInputFiles('#picker', ['dated.jpg', 'tall.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
await page.check('#sign');
await page.click('#ask-checker');
await page.locator('#team-list .use', { hasText: 'Dara' }).click();
const sendIt = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
await sendIt();
const { search } = new URL(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url);
const other = await openApp({ id: DARA, name: 'Dara', address: `/${search}`, ready: '#request' });
const phone = other.page;
const ready = () => phone.waitForFunction(() => document.querySelector('#request-next').textContent === 'Sign' && !document.querySelector('#request').inert);
await ready();
ok('a button to send it back', await phone.isVisible('#request-return') && await phone.getAttribute('#request-return', 'aria-label') === 'Send back with a note');
await phone.click('#request-return');
ok('the box for the note, which the back button closes', await phone.evaluate(() => { const shown = window.backShown && document.querySelector('#return').open && document.activeElement.id === 'return-text'; window.back_(); return shown && !document.querySelector('#return').open; }));
await phone.click('#request-return');
await phone.click('#return-form button');
ok('needs some words', await phone.evaluate(() => document.querySelector('#return').open && document.querySelector('#return-text').matches('.invalid')));
await phone.fill('#return-text', 'Photo 2 is not clear.\nមើលមិនច្បាស់');
state.fail = (m) => m.chat_id === OWNER;
await phone.click('#return-form button');
await phone.waitForSelector('#request-status.error');
state.fail = null;
ok('the author cannot be told', (await phone.textContent('#request-status')).startsWith('The bot cannot reach the person who made') && await phone.textContent('#request-next') === 'Sign');
await phone.click('#request-next');
ok('it can still be signed', await phone.evaluate(() => document.querySelector('#pad').open));
await phone.click('#pad-done');
await phone.click('#request-return');
ok('the words are still there', (await phone.inputValue('#return-text')).startsWith('Photo 2'));
await phone.click('#return-form button');
await phone.waitForSelector('#signed:visible');
ok('sent back', await phone.textContent('#signed-title') === 'Sent back' && await phone.textContent('#signed-note') === 'Test User got your note.', await phone.textContent('#signed-note'));
await phone.reload();
await phone.waitForSelector('#request-status.error');
ok('nothing left to do there', (await phone.textContent('#request-status')).startsWith('This report is already signed or sent back') && await phone.isHidden('#request-return') && await phone.isHidden('#request-next'));

// ---- The author's app ----
const link = sent.findLast((m) => m.chat_id === OWNER && m.text?.includes('sent this report back')).reply_markup.inline_keyboard[0][0].web_app.url;
const root = new URL(page.url()).origin;
const text = (query) => page.textContent(query);
await page.click('#done-history');
await page.waitForSelector('#reports li');
ok('Sent reports has the note', await text('#reports .awaited') === 'Dara User sent it back: “Photo 2 is not clear.\nមើលមិនច្បាស់”' && await page.locator('#reports .share').first().getAttribute('hidden') !== null, await text('#reports .awaited'));
await page.goto(root);
await page.waitForSelector('#done:visible');
await page.click('#again');
await page.fill('#title', 'Something else');
await page.waitForTimeout(600);
await page.goto(root + new URL(link).search);
await page.waitForFunction(() => document.querySelector('#title').value === 'Checked elsewhere');
await page.waitForFunction(() => !document.querySelector('#form').inert);
const opened = async () => [await page.inputValue('#title'), await page.inputValue('#number'), await page.locator('.thumb').count(), await page.locator('#groups :checked').count(), await page.isVisible('#returned') && await text('#returned')];
ok('the button in the chat opens it with the note', eq(await opened(), ['Checked elsewhere', 'X-20', 2, 1, 'Dara User sent it back: “Photo 2 is not clear.\nមើលមិនច្បាស់”']), JSON.stringify(await opened()));
ok('the other report is kept', await text('#other-count') === '1' && (await text('#status')).startsWith('Your other report is kept'));
await page.fill('#summary', 'Photo 2 is new');
await page.waitForTimeout(600);
await page.goto(root + new URL(link).search);
await page.waitForSelector('#form:visible');
await page.waitForTimeout(500);
ok('opened again, nothing is lost', await page.inputValue('#summary') === 'Photo 2 is new' && await page.isVisible('#returned') && await text('#other-count') === '1');
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
ok('the note belongs to that report', await page.isHidden('#returned') && await text('#other-count') === '2');
await page.goto(root + new URL(link).search);
await page.waitForFunction(() => document.querySelector('#title').value === 'Checked elsewhere' && !document.querySelector('#form').inert);
ok('also from the unfinished ones', await page.inputValue('#summary') === 'Photo 2 is new' && await page.isVisible('#returned') && await text('#other-count') === '1', await text('#other-count'));
await page.check('[value=km]');
ok('Khmer', (await text('#returned')).startsWith('Dara User បានបញ្ជូនត្រឡប់៖ “Photo 2'), await text('#returned'));
await page.check('[value=en]');
await sendIt();
ok('sent again to the same person', (await text('#sent-note')).startsWith('Dara User got the report to sign'));
await page.click('#edit-report');
ok('without the old note', await page.isHidden('#returned'));
await page.goto(`${root}/?edit=gone`);
await page.waitForSelector('#status.error');
ok('a report that is gone', (await text('#status')).startsWith('That did not work') && !(await page.evaluate(() => document.querySelector('#form').inert)));

ok('no page errors', !errors.length && !other.errors.length, [...errors, ...other.errors].join());
summary();
await close();
await other.close();
