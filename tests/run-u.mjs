// Captions by AI: what the server asks and answers, and how the app fills them in.
import { readFileSync } from 'node:fs';
import { ai, call, env, login, ok, sent, state, summary } from './common.mjs';
import { openApp } from './app.mjs';

const { page, errors, close } = await openApp(); // also makes 42 the owner
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- The server ----
const photo = readFileSync('wide.jpg').toString('base64');
const ask = (body, who = login(42)) => call('/api/caption', { 'x-init-data': who }, typeof body === 'string' ? body : JSON.stringify(body));
const caption = async (language, ...answers) => {
  ai.asked.length = 0;
  ai.answer = () => { const answer = answers.length > 1 ? answers.shift() : answers[0]; if (answer instanceof Error) throw answer; return answer; };
  const res = await ask({ photo, language });
  return [res.status, res.ok ? (await res.json()).text : await res.text(), ai.asked.length];
};
const before = [sent.length, state.calls];
ok('strangers get no caption', (await ask({ photo }, 'junk')).status === 401 && (await ask({ photo }, login(555))).status === 403 && !ai.asked.length);
ok('a caption', eq(await caption('en', 'Steel bars tied at a column'), [200, 'Steel bars tied at a column', 1]));
const [{ bytes, text, model }] = ai.asked;
ok('the AI only sees the photo', bytes.equals(readFileSync('wide.jpg')) && model.startsWith('@cf/') && text.includes('plain English') && !/Test|42/.test(text), text);
ok('in Khmer', eq(await caption('km', 'កម្មករកំពុងចងដែក'), [200, 'កម្មករកំពុងចងដែក', 1]) && ai.asked[0].language === 'km');
for (const [raw, tidy] of [['"A wall."', 'A wall'], ['A wall\nIt is grey', 'A wall'], ['  “A wall”  ', 'A wall'], ['ជញ្ជាំង។', 'ជញ្ជាំង'], ['x'.repeat(300), 'x'.repeat(120)]]) {
  ok(`tidied: ${raw.slice(0, 20)}`, (await caption('en', raw))[1] === tidy);
}
ok('tries twice', eq(await caption('en', new Error('InferenceUpstreamError: internal error'), 'A wall'), [200, 'A wall', 2]));
ok('and then gives up', eq((await caption('en', new Error('internal error'))).filter((_, i) => i !== 1), [502, 2]));
ok('nothing, or the wrong language, is no caption', (await caption('en', ''))[0] === 502 && (await caption('km', 'A wall'))[0] === 502 && eq(await caption('km', 'A wall', 'ជញ្ជាំង'), [200, 'ជញ្ជាំង', 2]));
for (const message of ['3036: You have used up your daily free allocation', '4006: you have used up your daily free allocation of 10,000 neurons']) {
  const [status, , asked] = await caption('en', new Error(message));
  ok(`used up for today (${message.slice(0, 4)})`, status === 429 && asked === 1, status);
}

// The bot stops by itself before Cloudflare would charge for more.
const { now } = Date;
const DAY = 24 * 60 * 60 * 1000;
const used = async () => Math.round(await env.dir.aiUsed());
await env.dir.store.delete('ai');
ai.usage = { prompt_tokens: 330, completion_tokens: 14 };
ok('counts what a photo takes', (await caption('en', 'A wall'))[0] === 200 && Math.abs((await env.dir.aiUsed()) - 3.38) < 0.01, await env.dir.aiUsed());
await caption('en', new Error('no answer in time'));
ok('and more than that if no answer came', await used() === 43, await used());
await env.dir.useAI(8950);
ok('still below the limit', eq(await caption('en', 'A wall'), [200, 'A wall', 1]));
await env.dir.useAI(10);
ok('nothing is asked above it', eq(await caption('en', 'A wall'), [429, 'The free AI for today is used up.', 0]), await used());
const { status: refused } = await call('/api/translate', { 'x-init-data': login(42) }, JSON.stringify({ texts: ['សសរ'] }));
ok('no translation either', refused === 429 && !ai.asked.length, refused);
const tomorrow = (Math.floor(now() / DAY) + 1) * DAY;
Date.now = () => tomorrow - 1;
const late = await used();
Date.now = () => tomorrow;
const early = await used();
Date.now = now;
ok('it starts again at midnight in UTC, which is 7:00 in Cambodia', late > 9000 && early === 0, [late, early].join());
await env.dir.store.delete('ai');
delete ai.usage;

ai.asked.length = 0;
const refusals = [];
for (const body of ['', '{', {}, { photo: 5 }, { photo: 'x' }, { photo: readFileSync('logo.png').toString('base64') }, { photo: `${photo}"` }, { photo: `/9j/${'A'.repeat(1_000_001)}` }]) refusals.push((await ask(body)).status);
ok('only photos', refusals.every((status) => status === 400 || status === 413) && !ai.asked.length, refusals.join());
ok('Telegram is not asked anything', eq([sent.length, state.calls], before));

// ---- The app ----
const words = () => page.evaluate(() => [...document.querySelectorAll('#photos textarea')].map((box) => box.value));
const status = () => page.textContent('#status');
const add = async (files, total) => {
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, total);
};
const says = (part) => page.waitForFunction((part) => document.querySelector('#status').textContent.includes(part), part);
const star = page.locator('#describe');
// The next answers wait until they are let go. Those of before may go now.
let letGo = () => {};
function wait(answer = (n) => `Photo ${n}`) {
  letGo();
  const waiting = [];
  let n = 0;
  letGo = () => { for (const go of waiting.splice(0)) go(); };
  ai.asked.length = 0;
  ai.answer = async () => { const mine = ++n; await new Promise((go) => waiting.push(go)); return answer(mine); };
  return {
    asked: async (count) => { for (let i = 0; i < 100 && waiting.length < count; i++) await page.waitForTimeout(20); return waiting.length; },
    go: (count = Infinity) => { for (const go of waiting.splice(0, count)) go(); },
    all: async () => { for (let i = 0; i < 200 && await star.getAttribute('aria-pressed') === 'true'; i++) { letGo(); await page.waitForTimeout(20); } },
  };
}

ok('no star without photos', await star.isHidden());
await page.fill('#title', 'By AI');
await add(['wide.jpg', 'tall.jpg', 'dated.jpg', 'plain.jpg', 'wide.jpg', 'tall.jpg'], 6);
ok('a star, which has a name', await star.isVisible() && await star.getAttribute('aria-label') === 'Let AI write the missing captions' && (await star.textContent()).trim() === '');
await page.locator('#photos textarea').nth(1).fill('My own words');
await page.locator('.thumb').first().click(); // something drawn on a photo is not for the AI
await page.click('#draw-open');
const board = await page.locator('#draw-marks').boundingBox();
await page.mouse.move(board.x + 90, board.y + 90);
await page.mouse.down();
await page.mouse.move(board.x + 200, board.y + 200, { steps: 4 });
await page.mouse.up();
await page.click('#draw-done');
await page.click('#sheet-close');

let answers = wait();
await star.click();
ok('four at a time', await answers.asked(4) === 4 && (await page.waitForTimeout(150), ai.asked.length) === 4, ai.asked.length);
ok('shows what it does', await status() === 'AI is writing… 1 of 5' && await star.getAttribute('aria-pressed') === 'true' && await page.locator('#photos .writing').count() === 4, await status());
ok('meanwhile no PDF and no other photos', await page.isDisabled('#submit') && await page.isDisabled('#picker') && await page.isDisabled('#camera'));
const sizes = await page.evaluate((list) => Promise.all(list.map(async (data) => { const img = new Image(); img.src = `data:image/jpeg;base64,${data}`; await img.decode(); return [img.naturalWidth, img.naturalHeight]; })), ai.asked.map((q) => q.bytes.toString('base64')));
ok('small copies of the photos', sizes.every(([w, h]) => Math.max(w, h) === 640) && sizes.some((size) => eq(size, [640, 480])) && ai.asked.every((q) => q.bytes.length < 200_000 && q.language === 'en'), JSON.stringify(sizes));
const red = await page.evaluate(async (data) => {
  const img = new Image();
  img.src = `data:image/jpeg;base64,${data}`;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight }).getContext('2d');
  c.drawImage(img, 0, 0);
  const { data: p } = c.getImageData(0, 0, img.naturalWidth, img.naturalHeight);
  let n = 0;
  for (let i = 0; i < p.length; i += 4) if (p[i] > 190 && p[i + 1] < 80 && p[i + 2] < 80) n++;
  return n;
}, ai.asked[0].bytes.toString('base64'));
ok('without what was drawn', red === 0, red);
answers.go(1);
await says('2 of 5');
ok('one by one', (await words()).filter(Boolean).length === 2, JSON.stringify(await words()));
await answers.all();
ok('every photo has one, and the own words stay', eq((await words()).map((w) => w.replace(/\d/, 'n')), ['Photo n', 'My own words', 'Photo n', 'Photo n', 'Photo n', 'Photo n']) && ai.asked.length === 5, JSON.stringify(await words()));
ok('says so, and the star is gone', await status() === 'AI wrote the captions. Please check them.' && await page.isVisible('#undo') && await star.isHidden() && await page.isEnabled('#submit') && !await page.locator('.writing').count(), await status());
await page.locator('#photos textarea').nth(3).evaluate((box) => { box.value += ', changed'; }); // without an input event, so that Undo stays
await page.click('#undo');
ok('Undo leaves what was written or changed by hand', eq((await words()).map((w) => w.replace(/\d/, 'n')), ['', 'My own words', '', 'Photo n, changed', '', '']) && await star.isVisible(), JSON.stringify(await words()));

// Whatever the user does meanwhile counts
answers = wait();
await page.locator('#photos textarea').nth(0).focus();
await star.click();
await answers.asked(4);
ok('the keyboard closes', await page.evaluate(() => document.activeElement === document.body));
await page.locator('#photos textarea').nth(0).fill('Typed meanwhile');
await page.locator('#photos textarea').nth(2).focus();
await page.locator('.thumb').nth(4).click();
await page.click('#remove');
answers.go();
await page.waitForFunction(() => document.querySelector('#describe').getAttribute('aria-pressed') === 'false');
ok('no box that is in use is touched', eq((await words()).map((w) => w.replace(/\d/, 'n')), ['Typed meanwhile', 'My own words', '', 'Photo n, changed', 'Photo n']) || eq((await words()).map((w) => w.replace(/\d/, 'n')), ['Typed meanwhile', 'My own words', 'Photo n', 'Photo n, changed', 'Photo n']), JSON.stringify(await words()));

// Stopping, and starting again
await page.click('#restart');
await page.fill('#title', 'By AI');
await add(['wide.jpg', 'tall.jpg', 'dated.jpg', 'plain.jpg', 'wide.jpg'], 5);
answers = wait();
await star.click();
await answers.asked(4);
answers.go(1);
await says('2 of 5');
await star.click();
await says('Please check');
ok('stopped: keeps what is there', (await words()).filter(Boolean).length === 1 && await star.isVisible() && await star.getAttribute('aria-pressed') === 'false' && await page.isEnabled('#submit'), JSON.stringify(await words()));
answers.go();
await page.waitForTimeout(150);
ok('late answers do not count', (await words()).filter(Boolean).length === 1);
answers = wait();
await star.click();
await answers.asked(4);
await star.click();
await page.waitForFunction(() => !document.querySelector('#submit').disabled);
ok('stopped before the first one', await status() === '' && await page.isHidden('#undo'), await status());

// The sheet of a photo shows its new caption
answers = wait(() => 'Seen in the sheet');
await star.click();
await answers.asked(4);
const empty = (await words()).indexOf('');
await page.locator('.thumb').nth(empty).click();
await answers.all();
ok('also in the large view', await page.inputValue('#sheet-caption') === 'Seen in the sheet' && (await words())[empty] === 'Seen in the sheet', await page.inputValue('#sheet-caption'));
await page.click('#sheet-close');
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 5);
ok('kept after closing', (await words()).every(Boolean) && await star.isHidden(), JSON.stringify(await words()));

// Problems
const clear = async (n) => { for (let i = 0; i < n; i++) await page.locator('#photos textarea').nth(i).fill(''); };
await clear(5);
let failing = 2;
ai.answer = () => { if (failing-- > 0) throw new Error('internal error'); return 'A wall'; };
await star.click();
await says('Tap the star');
ok('one photo failed, the others not', /^(One photo|2 photos) got no caption/.test(await status()) && (await words()).filter(Boolean).length >= 3 && await star.isVisible() && await page.isVisible('#undo'), await status());
await star.click();
await says('Please check');
ok('the second time it works', (await words()).every(Boolean));
await clear(5);
ai.asked.length = 0;
ai.answer = () => { throw new Error('4006: you have used up your daily free allocation'); };
await star.click();
await says('used up');
ok('used up for today', await page.locator('#status.error').count() === 1 && ai.asked.length <= 4 && await page.isEnabled('#submit') && await star.isVisible() && await page.isHidden('#undo'), ai.asked.length);
await page.context().setOffline(true);
await star.click();
await says('No connection');
await page.context().setOffline(false);
ok('no internet', await page.isEnabled('#submit') && !(await words()).some(Boolean));

// Another report before the answers come
answers = wait(() => 'Too late');
await star.click();
await answers.asked(4);
await page.click('#restart');
await add(['wide.jpg'], 1).catch(() => {});
answers.go();
await page.waitForTimeout(200);
ok('the next report does not get them', eq(await words(), ['']) && await status() === '' && await page.isEnabled('#submit') && await star.getAttribute('aria-pressed') === 'false', JSON.stringify([await words(), await status()]));

await page.check('[value=km]');
ai.asked.length = 0;
ai.answer = () => 'ជញ្ជាំង';
await star.click();
await says('សូមពិនិត្យ');
ok('Khmer', eq(await words(), ['ជញ្ជាំង']) && ai.asked[0].language === 'km');

ok('no page errors', !errors.length, errors.join());
letGo();
summary();
await close();
