// A report from photos that were sent to the bot in the chat.
import { readFileSync } from 'node:fs';
import { ai, call, env, hook, login, ok, sent, state, summary } from './common.mjs';
import { drawn, openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [OWNER, DARA] = [42, 7000000001];
const app = await openApp(); // also makes 42 the owner
const { page, errors, close } = app;
const me = login(OWNER);
const since = async (action) => { const n = sent.length; const result = await action(); return [result, sent.slice(n)]; };
const post = (path, body, who = me) => call(`/api/${path}`, { 'x-init-data': who }, JSON.stringify(body ?? {}));
const inbox = async (body, who = me) => (await post('inbox', body, who)).json();

// ---- Photos arrive ----
let nextId = 5000;
const message = (from, more) => hook({ message: { chat: { id: from, type: 'private' }, from: { id: from, first_name: 'Test' }, message_id: nextId++, ...more } });
const photo = (file, caption, from = OWNER) => {
  state.files[file] = readFileSync(file);
  return message(from, { caption, photo: [{ file_id: 'tiny', file_size: 900 }, { file_id: file, file_size: state.files[file].length }] });
};
const asFile = (file, more = {}, from = OWNER) => {
  state.files[file] = readFileSync(file);
  return message(from, { document: { file_id: file, mime_type: 'image/jpeg', file_size: state.files[file].length, ...more } });
};
const clock = Date.now;
const wait = async (ms) => { Date.now = () => clock() + ms; await env.dir.alarm(); Date.now = clock; };
const buttons = (m) => m.reply_markup.inline_keyboard.map(([b]) => [b.text.split(' / ')[0], b.web_app ? b.web_app.url.replace('https://bot.example/', '') : b.callback_data]);

let [, news] = await since(async () => { await photo('tall.jpg', 'Column C4'); await photo('wide.jpg'); await wait(1000); });
ok('nothing is said while more can come', !news.length && Math.abs(state.alarm - clock() - 2500) < 1000, state.alarm - clock());
[, news] = await since(() => wait(3000));
ok('then one question for all of them', news.length === 1 && news[0].chat_id === OWNER && news[0].text.startsWith('2 photos are ready for a report.') && eq(buttons(news[0]), [['Make the report', '?photos=1'], ['Do not use them', 'forget']]), JSON.stringify(news));
[, news] = await since(() => wait(9000));
ok('only once', !news.length);
const project = (name, groups = []) => env.dir.saveProject(OWNER, true, { name, location: `At ${name}`, groups, logos: [] });
await env.dir.setGroup('-100', 'Site team');
state.members = { '-100': { [OWNER]: 'member' } };
await project('Alpha');
await project('Market Street School');
await project('Riverside Tower', ['-100']);
const id = Object.fromEntries((await env.dir.projects()).map((p) => [p.name, p.id]));
await env.dir.saveReport({ id: 'old', userId: OWNER, groups: [], number: '', title: 'Daily report', date: '2026-12-20', author: '', fileId: 'f', details: JSON.stringify({ project: 'riverside tower', photos: [] }) });
[, news] = await since(async () => { await asFile('dated.jpg'); await wait(3000); });
ok('another photo: the question comes again below it', news.length === 2 && news[0].method === 'deleteMessage' && news[1].text.startsWith('3 photos are ready. For which project'), JSON.stringify(news.map((m) => m.method)));
ok('the project of the last report comes first', eq(buttons(news[1]), [['Riverside Tower', `?photos=1&project=${id['Riverside Tower']}`], ['Alpha', `?photos=1&project=${id.Alpha}`], ['Market Street School', `?photos=1&project=${id['Market Street School']}`], ['Another project', '?photos=1&project=0'], ['Do not use them', 'forget']]), JSON.stringify(buttons(news[1])));
await hook({ message: { chat: { id: OWNER, type: 'private' }, from: { id: OWNER }, message_id: 5000, photo: [{ file_id: 'tall.jpg', file_size: 9 }] } }); // Telegram sends it again
ok('the same message counts once', (await inbox()).photos.length === 3);
ok('the list, in the order of the chat', eq(await inbox({ project: id['Riverside Tower'] }), { photos: [{ id: 5000, caption: 'Column C4' }, { id: 5001, caption: '' }, { id: 5002, caption: '' }], title: 'Daily report' }), JSON.stringify(await inbox({ project: id['Riverside Tower'] })));
ok('and each photo', Buffer.from(await (await post('inbox/photo', { id: 5000 })).arrayBuffer()).equals(readFileSync('tall.jpg')) && (await post('inbox/photo', { id: 9 })).status === 404);

// ---- Who, and what else ----
[, news] = await since(async () => { await photo('tall.jpg', '', 555); await wait(3000); });
ok('strangers are not let in with a photo', news.some((m) => m.text.includes('request was sent')) && !news.some((m) => m.text.includes('ready')) && (await post('inbox', {}, login(555))).status === 403);
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, null, 'Dara User');
const asDara = login(DARA, 'Dara');
ok('everyone has their own photos', !(await inbox({}, asDara)).photos.length && (await post('inbox/photo', { id: 5000 }, asDara)).status === 404);
[, news] = await since(() => asFile('plain.jpg', { file_size: 30e6 }));
ok('too large', news.length === 1 && news[0].text.startsWith('This file is too large') && (await inbox()).photos.length === 3);
[, news] = await since(async () => { await message(OWNER, { document: { file_id: 'x', mime_type: 'application/pdf' } }); await message(OWNER, { text: 'hello' }); });
ok('other files and words are answered as before', news.length === 2 && news.every((m) => m.text.startsWith('Tap the button')) && (await inbox()).photos.length === 3);
[, news] = await since(async () => { for (let i = 0; i < 45; i++) await photo('tall.jpg', `P${i}`, DARA); await wait(3000); });
ok('many photos: a report takes 40', news[0].text.startsWith('45 photos') && (await inbox({}, asDara)).photos.length === 40);
[, news] = await since(async () => { await post('inbox/done', { ids: (await inbox({}, asDara)).photos.map((p) => p.id) }, asDara); await wait(3000); });
ok('and the bot asks again about the rest', news[0].method === 'editMessageText' && news[0].text.startsWith('✅ 40 photos are in your report.') && !news[0].reply_markup && news[1].method === 'sendMessage' && news[1].text.startsWith('5 photos are ready'), JSON.stringify(news.map((m) => m.text)));
[, news] = await since(async () => { await hook({ callback_query: { id: 'q', from: { id: DARA }, data: 'forget', message: { chat: { id: DARA }, message_id: news[1].message_id } } }); await wait(3000); });
ok('or not at all', eq(news.map((m) => m.method), ['editMessageText', 'answerCallbackQuery']) && news[0].text.startsWith('The photos are not used.') && !(await inbox({}, asDara)).photos.length);

// ---- The app ----
const root = new URL(page.url()).origin;
const text = (query) => page.textContent(query);
const captions = () => page.locator('#photos li:not(.head) textarea').evaluateAll((all) => all.map((e) => e.value));
const open = (query) => page.goto(`${root}/?${query}`);
const ready = (n) => page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled && !document.querySelector('#form').inert, n);
const now = async () => [await page.inputValue('#title'), await page.inputValue('#project'), await page.inputValue('#location'), await page.locator('#groups :checked').count(), await captions()];
ai.answer = () => 'A wall';
await page.waitForSelector('#groups label').catch(() => {});
await page.fill('#title', 'Half done');
await page.fill('#project', 'Alpha');
await page.waitForTimeout(600);
const asked = ai.asked.length;
[, news] = await since(async () => { await open(`photos=1&project=${id['Riverside Tower']}`); await ready(3); await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('AI wrote')); });
ok('a report for that project, with the last title and AI captions', eq(await now(), ['Daily report', 'Riverside Tower', 'At Riverside Tower', 1, ['Column C4', 'A wall', 'A wall']]) && ai.asked.length === asked + 2, JSON.stringify(await now()));
await page.waitForTimeout(80);
ok('the other report is kept', await text('#other-count') === '1', await text('#other-count'));
ok('the bot says that they are in it', news.length === 1 && news[0].method === 'editMessageText' && news[0].text.startsWith('✅ 3 photos are in your report.') && !(await inbox()).photos.length, JSON.stringify(news));
await page.locator('.thumb').nth(2).click();
ok('a file still has its time and place', /\d\d\/\d\d\/\d{4}/.test(await text('#sheet-stamp')), await text('#sheet-stamp'));
await page.click('#sheet-close');
await page.waitForTimeout(600);
await page.reload();
await ready(3);
await page.waitForTimeout(300);
ok('opened again: nothing twice', await page.inputValue('#title') === 'Daily report' && await text('#status') === '', await text('#status'));

// More photos for the same report
const popup = (answer) => page.addInitScript((answer) => { window.answerWith = answer; const wait = setInterval(() => { if (window.Telegram) { clearInterval(wait); Telegram.WebApp.showPopup = (question, reply) => { window.asked_ = question; reply(answer); }; } }, 1); }, answer);
await photo('plain.jpg', 'Roof');
await popup('add');
await open(`photos=1&project=${id['Riverside Tower']}`);
await ready(4);
ok('asks, and adds them', eq(await captions(), ['Column C4', 'A wall', 'A wall', 'Roof']) && await page.evaluate(() => asked_.message === 'Add the photos to “Daily report”?' && asked_.buttons.length === 2) && await text('#status') === 'Your photos are in the report. Check it, then create the PDF.', JSON.stringify([await captions(), await page.evaluate(() => window.asked_)]));
await photo('wide.jpg', 'Gate');
await popup('new');
await open(`photos=1&project=${id['Riverside Tower']}`);
await ready(1);
await page.waitForTimeout(100);
ok('or starts a new one', eq(await captions(), ['Gate']) && await text('#other-count') === '2', JSON.stringify([await captions(), await text('#other-count')]));
await photo('wide.jpg', 'Wall');
await open(`photos=1&project=${id.Alpha}`);
await page.waitForFunction(() => document.querySelector('#project').value === 'Alpha');
await ready(1);
ok('another project is always a new one', eq(await now(), ['Photo report', 'Alpha', 'At Alpha', 0, ['Wall']]), JSON.stringify(await now()));
await photo('wide.jpg', 'Door');
await open('photos=1&project=0');
await page.waitForFunction(() => document.querySelector('#project').value === '');
await ready(1);
ok('a project that is not saved', eq(await now(), ['Photo report', '', '', 0, ['Door']]), JSON.stringify(await now()));
await env.dir.removeProject(OWNER, true, id.Alpha);
await photo('wide.jpg', 'Stairs');
await open(`photos=1&project=${id.Alpha}`);
await page.waitForFunction(() => document.querySelector('#photos textarea')?.value === 'Stairs');
ok('a project that is gone meanwhile', (await captions()).length === 1);

// Problems
await photo('wide.jpg', 'One');
state.files['gone.jpg'] = undefined;
await message(OWNER, { caption: 'Two', photo: [{ file_id: 'gone.jpg', file_size: 9 }] });
await open('photos=1&project=0');
await page.waitForSelector('#status.error');
ok('one that cannot be opened stays in the chat', (await text('#status')).startsWith('One photo could not be opened') && eq((await inbox()).photos.map((p) => p.caption), ['Two']) && eq(await captions(), ['One']), JSON.stringify([await captions(), await text('#status')]));
await env.dir.dropPhotos(OWNER);
await page.route('**/api/inbox', (route) => route.abort());
await open('photos=1');
await page.waitForSelector('#status.error');
ok('a bad connection', (await text('#status')).startsWith('That did not work') && !(await page.evaluate(() => document.querySelector('#form').inert)));
await page.unroute('**/api/inbox');
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
await page.waitForTimeout(600);
await open('photos=1');
await page.waitForFunction(() => document.querySelector('#status').textContent);
ok('nothing there', await text('#status') === 'There are no new photos in the chat.');

// To the end
await photo('tall.jpg', 'Last one');
await page.check('[value=km]');
await page.waitForTimeout(600);
await open(`photos=1&project=${id['Riverside Tower']}`);
await page.waitForFunction(() => document.querySelector('#photos textarea')?.value === 'Last one');
await ready(1);
ok('Khmer', (await text('#status')).startsWith('រូបថតរបស់អ្នកនៅក្នុងរបាយការណ៍ហើយ'), await text('#status'));
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
ok('sent, with the project in the message', sent.some((m) => m.caption?.startsWith('Daily report\nRiverside Tower')) && sent.at(-1).chat_id === '-100', sent.at(-1).caption);
await photo('tall.jpg', 'After sending');
await open(`photos=1&project=${id['Riverside Tower']}`);
await page.waitForFunction(() => document.querySelector('#photos textarea')?.value === 'After sending');
ok('a sent report is not changed', (await captions()).length === 1 && await page.isVisible('#form'));

await env.dir.addPhoto({ userId: DARA, messageId: 1, fileId: 'f', caption: '', origin: 'https://bot.example' });
Date.now = () => clock() + 31 * 864e5;
await env.dir.addPhoto({ userId: DARA, messageId: 2, fileId: 'f', caption: '', origin: 'https://bot.example' });
Date.now = clock;
ok('forgotten after a month', eq((await inbox({}, asDara)).photos.map((p) => p.id), [2]));
await env.dir.dropPhotos(DARA);

ok('no page errors', !errors.length, errors.join());
summary();
await close();
