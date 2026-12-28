// The plan with photo numbers when someone signs, on this phone or on their own, and with photos from the chat.
import { readFileSync } from 'node:fs';
import { ai, env, hook, ok, pdfReader, sent, state, summary } from './common.mjs';
import { compare, drawn, openApp, planPage, pointsIn, readPdf, shots } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => a?.length === b?.length && a.every((spot, i) => spot.every((value, n) => Math.abs(value - b[i][n]) < 0.004));
const [OWNER, DARA] = [42, 7000000001];
const app = await openApp(); // also makes 42 the owner
const { page, browser, errors, close } = app;
const text = (query) => page.textContent(query);
const { open, tap, kept } = planPage(page);
state.members = { '-100': { [OWNER]: 'member', [DARA]: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');
await page.reload();
await page.waitForSelector('#groups label');
const write = async (page) => {
  const { x, y, width, height } = await page.locator('#pad-ink').boundingBox();
  await page.mouse.move(x + width * 0.2, y + height * 0.5);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(x + width * (0.2 + 0.02 * i), y + height * (0.45 + 0.15 * Math.sin(i * 0.8)));
  await page.mouse.up();
  await page.click('#pad-done');
};
const ready = (n) => page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled && !document.querySelector('#form').inert, n);
const move = async (i, x, y) => {
  await open();
  await page.locator('#plan-photos label').nth(i).click();
  await tap(x, y);
  await page.click('#plan-done');
};

// ---- A signature on this phone counts for what was signed ----
await page.fill('#title', 'Level 3');
await page.fill('#project', 'Riverside Tower');
await page.fill('#date', '2026-12-25');
await page.setInputFiles('#picker', ['wide.jpg', 'tall.jpg', 'plain.jpg']);
await ready(3);
await page.check('#sign');
await page.fill('#checker', 'Dara User');
await page.click('[data-signer=checker]');
await write(page);
ok('signed', await page.isHidden('#sign-again') && await page.locator('[data-signer=checker] .ink path').count() > 0);
await page.setInputFiles('#plan-file', 'plan.png');
await page.waitForSelector('#plan[open]');
await page.click('#plan-done');
ok('a plan alone says nothing yet', await page.isHidden('#sign-again'));
await move(0, 0.3, 0.6);
ok('a number on it does: to be signed again', await page.isVisible('#sign-again'));
await page.click('[data-signer=checker]');
await write(page);
ok('signed with the number', await page.isHidden('#sign-again'));
await move(0, 0.6, 0.3);
ok('another place has to be signed, too', await page.isVisible('#sign-again'));
await move(0, 0.3, 0.6);
ok('but not the same one', await page.isHidden('#sign-again'));

// ---- Dara signs on their own phone ----
await move(1, 0.7, 0.35);
const { spots, plan: size } = await kept();
await page.click('#ask-checker');
await page.waitForFunction(() => document.querySelectorAll('#team-list li').length > 1 && !document.querySelector('#team-status').textContent);
await page.locator('#team-list .use', { hasText: 'Dara' }).click();
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
const reader = await pdfReader(browser);
const [asked, request] = sent.slice(-2);
const { pathname, search } = new URL(request.reply_markup.inline_keyboard[0][0].web_app.url);
const other = await openApp({ id: DARA, name: 'Dara', address: pathname + search, ready: '#request' });
const phone = other.page;
const next = (words) => phone.waitForFunction((words) => document.querySelector('#request-next').textContent === words, words);
await next('Sign');
await drawn(phone, 0, '#request');
let result = await compare(reader, asked.buf, await shots(phone, '#request'), 'plan-asked');
const onPlan = (points) => near(points.map(({ spot }) => spot), spots.filter(Boolean));
ok('Dara sees the plan with its numbers, as in the PDF', result.out.every(({ same, far }) => same && far < 0.4) && onPlan(await pointsIn(reader, asked.buf)), JSON.stringify(result.out));
await phone.click('#request-next');
await write(phone);
await next('Send');
await drawn(phone, 0, '#request');
const signedPages = await shots(phone, '#request');
await phone.click('#request-next');
await phone.waitForSelector('#signed:visible');
const signed = sent.findLast((m) => m.buf).buf;
result = await compare(reader, signed, signedPages, 'plan-signed');
ok('the signed PDF has them, too', result.out.every(({ same, far }) => same && far < 0.4) && onPlan(await pointsIn(reader, signed)), JSON.stringify(result.out));
const wordsOf = async (pdf) => (await readPdf(reader, pdf)).map((items) => items.map((item) => item.text));
const [before, after] = [await wordsOf(asked.buf), await wordsOf(signed)];
ok('and else only the signature is new', after.length === before.length && eq(after[0], before[0]) && before.flat().every((words) => after.flat().includes(words)), JSON.stringify(after[0]));
ok('no page errors there', !other.errors.length, other.errors.join());
await other.close();
await page.click('#done-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
await page.locator('#reports summary').first().click();
await page.locator('#reports .edit').first().click();
await page.waitForSelector('#form:visible');
ok('a signed report opens with its plan', eq(await kept(), { plan: size, spots }), JSON.stringify(await kept()));

// ---- Photos from the chat ----
await page.click('#open-projects');
await page.click('#save-project');
await page.waitForFunction(() => document.querySelector('#projects-status').textContent.includes('is saved'));
const [{ id }] = await env.dir.projects();
await page.click('#projects-back');
await page.click('#open-drafts');
await page.click('#new-draft'); // else the app would ask whether the photos belong to the report on the screen
await page.waitForFunction(() => !document.querySelector('.thumb') && !document.querySelector('#form').hidden);
await kept();
let message = 5000;
const photo = async (file) => {
  state.files[file] = readFileSync(file);
  await hook({ message: { chat: { id: OWNER, type: 'private' }, from: { id: OWNER, first_name: 'Test' }, message_id: message++, photo: [{ file_id: file, file_size: state.files[file].length }] } });
};
ai.answer = () => 'A wall';
const root = new URL(page.url()).origin;
await photo('tall.jpg');
await photo('wide.jpg');
await page.goto(`${root}/?photos=1&project=${id}`);
await ready(2);
await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('AI wrote'));
ok('the plan of their project is there', eq(await kept(), { plan: size, spots: [null, null] }) && await text('#place-photos b') === '2' && await text('#plan-note') === '0 of 2 photos on the plan', await text('#plan-note'));
await move(0, 0.5, 0.5);
await photo('plain.jpg');
await page.goto(`${root}/?photos=1&project=0`);
await page.waitForFunction(() => document.querySelector('#project').value === '' && document.querySelectorAll('.thumb').length === 1);
ok('another project has none', eq(await kept(), { plan: 0, spots: [null] }) && await page.isHidden('#place-photos'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
