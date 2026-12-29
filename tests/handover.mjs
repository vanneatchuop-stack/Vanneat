// An unfinished report that goes from one device to another through the user's own chat.
import { call, env, hook, keptBy, login, ok, pack, sent, state, summary, tick } from './common.mjs';
import { openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const phone = await openApp();
state.members = { '-100': { 42: 'member' }, '-200': { 42: 'member' } };
for (const [id, title] of [[-100, 'Site team'], [-200, 'Office']]) await hook({ my_chat_member: { chat: { id, title, type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
await phone.page.reload();
await phone.page.waitForSelector('#groups label');

const text = (page, query) => page.textContent(query);
const status = async (page) => { await page.waitForFunction(() => document.querySelector('#status').textContent && !document.querySelector('#form').inert); return text(page, '#status'); };
const add = async (page, ...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
};
// The report on the screen as the device keeps it, with a number for the content of each image
const kept = async (page) => {
  await page.waitForTimeout(550);
  return page.evaluate(() => new Promise((resolve) => {
    const sum = (bytes) => new Uint8Array(bytes).reduce((all, byte) => (Math.imul(all, 31) + byte) | 0, 7);
    const request = indexedDB.open('site-report');
    request.onsuccess = () => {
      const get = request.result.transaction('draft').objectStore('draft').get('current');
      get.onsuccess = () => {
        request.result.close();
        resolve(JSON.parse(JSON.stringify(get.result, (key, value) => (value instanceof ArrayBuffer ? `${value.byteLength}:${sum(value)}` : value))));
      };
    };
  }));
};
const without = ({ passed, edited, ...draft }) => draft;
const openDrafts = async (page) => {
  await page.click('#open-drafts');
  await page.waitForFunction(() => document.querySelector('#draft-list li') || document.querySelector('#drafts-status').textContent);
  await page.waitForTimeout(100);
};
const rows = (page) => page.locator('#draft-list li').evaluateAll((all) => all.map((row) => [row.querySelector('.name').textContent, /chat/.test(row.querySelector('.about').textContent)]));
const back = (page) => page.click('#drafts-back');
// Taps the button beside a report and returns the address of the one in the chat
const passOn = async (page, title) => {
  const before = sent.length;
  await page.locator('#draft-list li', { hasText: title }).locator('.pass').click();
  await page.waitForFunction(() => /in your chat with/.test(document.querySelector('#drafts-status').textContent) && !document.querySelector('#drafts').inert);
  const [file, buttons] = sent.slice(before);
  return { file, buttons, count: sent.length - before, address: new URL(buttons.reply_markup.inline_keyboard[0][0].web_app.url) };
};
// Later on another device, or on the same one: the page is opened with that address.
const openWith = async (device, { address }) => {
  await device.page.goto(`${new URL(device.page.url()).origin}/${address.search}`);
  await device.page.waitForFunction(() => !document.querySelector('#form').hidden || !document.querySelector('#done').hidden);
  await device.page.waitForTimeout(600);
  await device.page.waitForFunction(() => !document.querySelector('#form').inert);
};
const answers = (page, answer) => page.evaluate((answer) => {
  window.asked_ = [];
  window.Telegram.WebApp.showConfirm = (question, done) => { window.asked_.push(question); done(answer); };
}, answer);
const questions = (page) => page.evaluate(() => window.asked_);
const send = async (page) => {
  await page.click('#submit');
  await page.waitForSelector('#check:visible');
  await page.click('#send');
};

// ---- A report with everything ----

const { page } = phone;
await page.fill('#title', 'Weekly progress');
await page.fill('#project', 'Riverside Tower');
await page.fill('#location', 'Street 12');
await page.fill('#summary', 'Two floors\nare finished');
await tick(page, 'Office');
await page.setInputFiles('#logo-file', 'logo.png');
await page.waitForSelector('#logos .logo');
await page.setInputFiles('#plan-file', 'plan.png');
await page.waitForSelector('#open-plan:visible');
await add(page, 'dated.jpg', 'tall.jpg', 'west.jpg');
await page.locator('#photos li:not(.head) textarea').nth(0).fill('ជណ្តើរ ជាន់ទី ២');
await page.locator('#photos li:not(.head) .title').nth(1).click();
await page.locator('#photos .head textarea').fill('Level 3');
await page.locator('.thumb').nth(1).click();
await page.click('#draw-open');
await page.waitForSelector('#draw[open]');
const board = await page.locator('#draw-marks').boundingBox();
await page.mouse.move(board.x + board.width * 0.3, board.y + board.height * 0.3);
await page.mouse.down();
await page.mouse.move(board.x + board.width * 0.6, board.y + board.height * 0.6, { steps: 4 });
await page.mouse.up();
await page.click('#draw-done');
await page.evaluate(() => { for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close(); });
await page.click('#cover');
await page.locator('#paper label').first().click();
await page.locator('#per-page label:visible').last().click();
const original = await kept(page);
ok('there is a drawing, a plan, a logo and a heading', original.photos[1].marks?.length === 1 && original.plan && original.logos.length === 1 && original.headings.length === 1 && original.perPage === '12' && original.cover === 0, JSON.stringify(original).slice(0, 400));

await openDrafts(page);
ok('only the button for another device is beside the report on the screen', eq(await rows(page), [['Weekly progress', false]]) && (await page.locator('#draft-list .pass:visible').count()) === 1 && (await page.locator('#draft-list .remove:visible').count()) === 0);
ok('the button says what it does', (await page.getAttribute('#draft-list .pass', 'aria-label')) === 'Go on with it on another device');
const before = keptBy(env);
const first = await passOn(page, 'Weekly progress');
ok('the file is in the own chat, with one button below it', first.count === 2 && first.file.method === 'sendDocument' && first.file.chat === '42' && first.file.name === 'unfinished-report.data' && first.buttons.method === 'editMessageReplyMarkup' && first.buttons.chat_id === 42 && first.buttons.message_id === first.file.message_id, `${first.count} ${first.buttons.message_id} ${first.file.message_id}`);
ok('its words say which report it is and what to do', /^Unfinished report .*\nWeekly progress\nRiverside Tower\n\nTo go on.*\n.*[\u1780-\u17ff]/.test(first.file.caption), first.file.caption);
ok('the server keeps nothing of it', keptBy(env) === before);
ok('it is no PDF, and small', first.file.buf.subarray(0, 8).toString() === '%REPORT1' && first.file.buf.length < 2_000_000, first.file.buf.length);
ok('the list says that it is in the chat too', eq(await rows(page), [['Weekly progress', true]]));
await back(page);
ok('nothing has changed on the phone', eq(without(await kept(page)), without(original)));

// ---- On the tablet ----

const tablet = await openApp({ width: 820, height: 1180, address: `/${first.address.search}` });
await tablet.page.waitForFunction(() => document.querySelectorAll('.thumb').length === 3);
ok('it says that this is the report', /You can go on/.test(await status(tablet.page)), await text(tablet.page, '#status'));
const there = await kept(tablet.page);
ok('everything is there, with the same images', eq(without(there), without(original)), JSON.stringify([without(there), without(original)]).slice(0, 900));
ok('it counts as one and the same report', there.reportId === original.reportId && there.passed > 0 && there.edited === false);
await tablet.page.fill('#title', 'Weekly progress of the tablet');
await tablet.page.waitForTimeout(600);
await answers(tablet.page, true);
await openWith(tablet, first);
ok('the same button again leaves the changes there', await tablet.page.inputValue('#title') === 'Weekly progress of the tablet');

// Back to the phone, where nothing has changed since
await openDrafts(tablet.page);
const second = await passOn(tablet.page, 'of the tablet');
await back(tablet.page);
await openWith(phone, second);
ok('back on the phone, the newer one takes the place of the older one without a question', await page.inputValue('#title') === 'Weekly progress of the tablet' && (await page.locator('.thumb').count()) === 3);
await openDrafts(page);
ok('and it is there once', eq(await rows(page), [['Weekly progress of the tablet', true]]));
await back(page);

// Both have changed
await page.fill('#title', 'Changed on the phone');
await page.waitForTimeout(600);
await openDrafts(tablet.page);
const third = await passOn(tablet.page, 'of the tablet');
const own = async (answer) => {
  await page.addInitScript((answer) => {
    window.asked_ = [];
    const wait = setInterval(() => { if (window.Telegram?.WebApp) { clearInterval(wait); window.Telegram.WebApp.showConfirm = (question, done) => { window.asked_.push(question); done(answer); }; } }, 1);
  }, answer);
};
await own(false);
await openWith(phone, third);
ok('with changes on both, the user is asked, and No keeps the one here', eq((await questions(page)).map((q) => /not the same/.test(q)), [true]) && await page.inputValue('#title') === 'Changed on the phone');
await own(true);
await openWith(phone, third);
ok('and Yes takes the one from the chat', (await questions(page)).length === 1 && await page.inputValue('#title') === 'Weekly progress of the tablet');

// ---- One of the others in the list ----

await openDrafts(page);
await page.click('#new-draft');
await page.waitForSelector('#form:visible');
await page.fill('#title', 'Another one');
await add(page, 'now.jpg');
await openDrafts(page);
ok('two are in the list', eq((await rows(page)).map(([name]) => name), ['Another one', 'Weekly progress of the tablet']));
const other = await passOn(page, 'of the tablet');
ok('one that is not on the screen can go too, and stays at its place', eq(await rows(page), [['Another one', false], ['Weekly progress of the tablet', true]]) && /Weekly progress of the tablet/.test(other.file.caption));
await back(page);

// ---- Finished on the tablet ----

await tablet.page.click('#drafts-back');
await add(tablet.page, 'wide.jpg');
await send(tablet.page);
await tablet.page.waitForSelector('#done:visible');
ok('the tablet sends it', sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length === 1);
await tablet.page.click('#edit-report');
await tablet.page.fill('#title', 'Corrected on the tablet');
await send(tablet.page);
await tablet.page.waitForSelector('#done:visible');
ok('and a correction, without a question', sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length === 2);

// The old version on the phone does not take the place of it by mistake.
await page.reload();
await page.waitForSelector('#form:visible');
await openDrafts(page);
await page.locator('#draft-list .use', { hasText: 'of the tablet' }).click();
await page.waitForSelector('#form:visible');
await answers(page, false);
await send(page);
await page.waitForFunction(() => /has not been sent/.test(document.querySelector('#check-status').textContent));
ok('the older one asks before it replaces the newer one', eq((await questions(page)).map((q) => /newer version/.test(q)), [true]) && sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length === 2);
await page.click('#check-back');
await page.waitForSelector('#form:visible');
await page.click('#open-history');
await page.waitForSelector('#reports li');
const edit = async () => {
  await page.waitForFunction(() => !document.querySelector('#history').inert);
  await page.locator('#reports li summary').first().click();
  await page.locator('#reports li').first().locator('button', { hasText: 'Edit' }).click();
  await page.waitForSelector('#form:visible');
};
await edit();
ok('Edit in Sent reports opens what was sent, not the older one', await page.inputValue('#title') === 'Corrected on the tablet' && (await page.locator('.thumb').count()) === 4, await page.inputValue('#title'));
await openDrafts(page);
ok('the older one is gone', eq((await rows(page)).map(([name]) => name), ['Corrected on the tablet', 'Another one']), JSON.stringify(await rows(page)));
await back(page);
await page.fill('#title', 'Finished on the phone');
await answers(page, true);
await send(page);
await page.waitForSelector('#done:visible');
ok('from there it goes out without a question', eq(await questions(page), []) && sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length === 3);

// And with Yes, the older one does replace it.
await openWith(tablet, first);
await answers(tablet.page, true);
if (await tablet.page.locator('#done').isVisible()) await tablet.page.click('#edit-report');
await tablet.page.fill('#title', 'The tablet again');
await send(tablet.page);
await tablet.page.waitForSelector('#done:visible');
ok('with Yes, it goes out', eq((await questions(tablet.page)).map((q) => /newer version/.test(q)), [true]) && sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length === 4);

// ---- Computers with a wrong clock ----

// Hours before or behind, which the app has to notice by itself
const withClock = async (hours, address) => {
  const device = await openApp({ width: 1280, height: 800, mouse: true, ready: '#groups label' });
  await device.page.addInitScript((off) => { const now = Date.now; Date.now = () => now() + off; }, hours * 3_600_000);
  await openWith(device, { address });
  return device;
};
const pdfs = () => sent.filter(({ name }) => /\.pdf$/.test(name ?? '')).length;
let mark;
await page.click('#again');
await page.fill('#title', 'Clocks');
await add(page, 'now.jpg');
await openDrafts(page);
const early = await passOn(page, 'Clocks');
await back(page);
const slow = await withClock(-5, early.address);
ok('the computer has it', await slow.page.inputValue('#title') === 'Clocks');
await slow.page.fill('#title', 'Clocks, five hours behind');
await slow.page.waitForTimeout(600);
await openDrafts(slow.page);
const later = await passOn(slow.page, 'five hours');
await openWith(phone, later);
ok('the newer one comes from a computer whose clock is five hours behind', eq(await questions(page), []) && await page.inputValue('#title') === 'Clocks, five hours behind', await page.inputValue('#title'));
const quick = await withClock(5, later.address);
await quick.page.fill('#title', 'Clocks, five hours before');
await quick.page.waitForTimeout(600);
await openDrafts(quick.page);
const last = await passOn(quick.page, 'five hours');
await openWith(phone, last);
ok('and from one whose clock is five hours before', eq(await questions(page), []) && await page.inputValue('#title') === 'Clocks, five hours before', await page.inputValue('#title'));
mark = pdfs();
await send(page);
await page.waitForSelector('#done:visible');
ok('the phone sends it without a question', eq(await questions(page), []) && pdfs() === mark + 1);
await back(quick.page);
await answers(quick.page, false);
await send(quick.page);
await quick.page.waitForFunction(() => /has not been sent/.test(document.querySelector('#check-status').textContent));
ok('the older one on that computer still asks', eq((await questions(quick.page)).map((q) => /newer version/.test(q)), [true]) && pdfs() === mark + 1);
await back(slow.page);
await answers(slow.page, true);
await send(slow.page);
await slow.page.waitForSelector('#done:visible');
await slow.page.click('#edit-report');
await slow.page.fill('#title', 'Clocks, corrected');
await send(slow.page);
await slow.page.waitForSelector('#done:visible');
ok('and once on the other one, but not for its next correction', eq((await questions(slow.page)).map((q) => /newer version/.test(q)), [true]) && pdfs() === mark + 3, (await questions(slow.page)).join());
ok('no errors there', !slow.errors.length && !quick.errors.length, [...slow.errors, ...quick.errors].join());
await slow.close();
await quick.close();

// ---- Sent back by the person who checks it ----

const post = (path, body, id = 42) => call(`/api/${path}`, { 'x-init-data': login(id) }, JSON.stringify(body));
const CHECKER = 43210;
await post('members/add', { who: String(CHECKER) });
await env.dir.admit(CHECKER, 'dara_sok', 'Dara User');
await page.click('#again');
await page.fill('#title', 'To check');
await add(page, 'now.jpg');
await openDrafts(page);
const unchecked = await passOn(page, 'To check');
await back(page);
await openWith(tablet, unchecked);
await tablet.page.fill('#title', 'To check, finished');
await tablet.page.check('#sign');
await tablet.page.click('#ask-checker');
await tablet.page.locator('#team-list .use', { hasText: 'Dara' }).click();
await send(tablet.page);
await tablet.page.waitForSelector('#done:visible');
const { reportId } = await kept(page);
const { version } = await (await post('check/details', { id: reportId }, CHECKER)).json();
ok('it is sent back with a note', (await post('check/return', { id: reportId, version, note: 'One more photo' }, CHECKER)).status === 200);
const { search } = new URL(sent.findLast((message) => /sent this report back/.test(message.text ?? '')).reply_markup.inline_keyboard[0][0].web_app.url);
const correct = async () => {
  await page.goto(`${new URL(page.url()).origin}/${search}`);
  await page.waitForSelector('#form:visible');
  await page.waitForTimeout(600);
  await page.waitForFunction(() => !document.querySelector('#form').inert);
  return [await page.inputValue('#title'), await page.isVisible('#returned') && /One more photo/.test(await text(page, '#returned')), (await questions(page)).length];
};
ok('its button opens what was sent, also on the phone with the older one', eq(await correct(), ['To check, finished', true, 0]), JSON.stringify(await correct()));
await page.fill('#title', 'To check, corrected');
await page.waitForTimeout(600);
ok('and again, with the corrections there', eq(await correct(), ['To check, corrected', true, 0]), JSON.stringify(await correct()));
await openDrafts(page);
ok('it is there once', (await rows(page)).filter(([name]) => /^To check/.test(name)).length === 1, JSON.stringify(await rows(page)));
await back(page);
await add(page, 'wide.jpg');
await send(page);
await page.waitForSelector('#done:visible');
ok('the corrected one goes to the same person, without a question', eq(await questions(page), []) && /^Dara User got the report to sign/.test(await text(page, '#sent-note')), await text(page, '#sent-note'));

// ---- When something goes wrong ----

await page.click('#again');
await page.fill('#title', 'No luck');
await openDrafts(page);
const fails = async (pattern) => {
  await page.locator('#draft-list .pass').first().click();
  await page.waitForFunction((p) => new RegExp(p).test(document.querySelector('#drafts-status').textContent) && !document.querySelector('#drafts').inert, pattern);
  return text(page, '#drafts-status');
};
state.fail = ({ method }) => method === 'sendDocument';
ok('Telegram does not take it', /did not accept/.test(await fails('did not accept')) && (await rows(page))[0][1] === false);
mark = sent.length;
state.fail = ({ method }) => method === 'editMessageReplyMarkup';
await fails('did not accept');
ok('a file without a button does not stay in the chat', eq(sent.slice(mark).map(({ method }) => method), ['sendDocument', 'deleteMessage']) && (await rows(page))[0][1] === false);
state.fail = null;
await page.context().setOffline(true);
ok('without a connection it says so', /Check your internet/.test(await fails('internet')));
await page.context().setOffline(false);
await page.evaluate(() => { const send = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (...all) { setTimeout(() => send.apply(this, all), 700); }; });
await page.locator('#draft-list .pass').first().click();
await page.waitForTimeout(200);
const during = await page.evaluate(() => { window.back_(); return [document.querySelector('#drafts').hidden, document.querySelector('#drafts').inert, window.backShown]; });
ok('there is no way back while it is sent', eq(during, [false, true, false]), JSON.stringify(during));
await page.waitForFunction(() => !document.querySelector('#drafts').inert);
ok('and one afterwards', await page.evaluate(() => { const shown = window.backShown; window.back_(); return shown && document.querySelector('#drafts').hidden; }));

// ---- The server ----

const [file, key] = ['continue', 'key'].map((name) => first.address.searchParams.get(name));
const got = await post('draft/open', { file, key });
ok('the file comes back as it was', got.status === 200 && Buffer.from(await got.arrayBuffer()).equals(first.file.buf));
state.members = { ...state.members };
ok('someone else in the team does not get it', (await post('draft/open', { file, key }, 43210)).status === 404);
ok('nobody outside the team', (await post('draft/open', { file, key }, 99999)).status === 403);
const wrong = await Promise.all([{ file, key: key.replace(/^./, (c) => (c === '0' ? '1' : '0')) }, { file: 'FILE99', key }, { file }, { key }, {}, { file, key: 'x' }].map((body) => post('draft/open', body)));
ok('nor with another file or signature', wrong.every(({ status }) => status === 404), wrong.map(({ status }) => status).join());
ok('nothing without a login', (await call('/api/draft', {}, 'x')).status === 401 && (await call('/api/draft/open', {}, '{}')).status === 401);
const upload = async (start) => { const [headers, body] = pack({ title: 'A' }, start); return (await call('/api/draft', { ...headers, 'x-init-data': login(42) }, body)).status; };
ok('only an unfinished report is taken', eq([await upload('%PDF-1.7 x'), await upload(''), await upload('%REPORT1 x')], [400, 400, 200]));
ok('no larger one than Telegram gives back', await upload(`%REPORT1${'x'.repeat(20 * 1024 * 1024)}`) === 413);
ok('other addresses do not exist', (await post('draft/other', {})).status === 404);
state.files[file] = undefined;
ok('it can be gone in Telegram', (await post('draft/open', { file, key })).status === 502);
await openWith(tablet, first);
ok('then the tablet says that it did not work', /did not work/.test(await text(tablet.page, '#status')) || await tablet.page.locator('#done').isVisible(), await text(tablet.page, '#status'));

ok('no errors', !phone.errors.length && !tablet.errors.length, [...phone.errors, ...tablet.errors].join());
await phone.close();
await tablet.close();
summary();
