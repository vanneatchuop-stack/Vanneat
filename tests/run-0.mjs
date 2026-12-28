// The short form with its folded parts.
import { env, hook, ok, pdfReader, sent, state, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

state.folded = true;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const app = await openApp();
const { page, browser, errors, close } = app;
const text = (query) => page.textContent(query);
state.members = { '-100': { 42: 'member' } };
await hook({ my_chat_member: { chat: { id: -100, title: 'Site team', type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
await page.reload();
await page.waitForSelector('#groups label');

// ---- The short form ----
const today = await page.inputValue('#date');
const asDay = (date) => date.split('-').reverse().join('/');
const isOpen = (id) => page.evaluate((id) => document.querySelector(id).open, id);
const line = (id) => text(`${id} .line`);
ok('both parts are closed at first', !(await isOpen('#facts')) && !(await isOpen('#more')) && await page.isHidden('#number') && await page.isHidden('#summary') && await page.isHidden('#paper'));
ok('the main things are in view', (await Promise.all(['#title', '#project', '#picker', '#send-to', '#submit'].map((id) => page.locator(id).evaluate((e) => e.checkVisibility())))).every(Boolean));
ok('a line says what is in them', await line('#facts') === `001  |  ${asDay(today)}  |  Test User` && await line('#more') === 'Landscape, 6 photos per page', `${await line('#facts')} / ${await line('#more')}`);
const heightOf = () => page.locator('#form').evaluate((e) => e.getBoundingClientRect().height);
const short = await heightOf();
await page.click('#facts summary');
await page.click('#more summary');
ok('it is much shorter than before', short < (await heightOf()) * 0.65, `${Math.round(short)} of ${Math.round(await heightOf())}`);
await page.fill('#number', 'A-7');
await page.fill('#date', '2026-12-25');
await page.fill('#location', 'Phnom Penh');
await page.fill('#author', '');
await page.locator('#paper label').first().click();
await page.locator('#per-page label').nth(2).click();
await page.check('#cover');
await page.fill('#summary', 'All good');
await page.check('#sign');
ok('the lines follow', await line('#facts') === 'A-7  |  25/12/2026  |  Phnom Penh' && await line('#more') === 'Portrait, 4 photos per page  |  Cover page  |  Summary  |  Signature', `${await line('#facts')} / ${await line('#more')}`);
await page.click('#facts summary');
await page.waitForTimeout(600);
await page.reload();
await page.waitForSelector('#groups label');
ok('the phone remembers which one is open', !(await isOpen('#facts')) && await isOpen('#more') && await line('#facts') === 'A-7  |  25/12/2026  |  Phnom Penh');
await page.check('[value=km]');
ok('Khmer', await line('#more') === 'បញ្ឈរ, រូបថត 4 ក្នុងមួយទំព័រ  |  ទំព័រក្រប  |  សេចក្តីសង្ខេប  |  ហត្ថលេខា' && await text('#facts summary span') === 'លេខ កាលបរិច្ឆេទ និងទីតាំង', await line('#more'));
await page.check('[value=en]');

// A signature that no longer counts is not hidden in there
await page.click('[data-signer=checker]');
const { x, y, width, height } = await page.locator('#pad-ink').boundingBox();
await page.mouse.move(x + width * 0.2, y + height * 0.5);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(x + width * (0.2 + 0.02 * i), y + height * (0.45 + 0.15 * Math.sin(i)));
await page.mouse.up();
await page.click('#pad-done');
await page.click('#more summary');
ok('signed', !(await line('#more')).includes('new signature'));
await page.fill('#title', 'Changed');
ok('a change is said in red', (await line('#more')).includes('needs a new signature') && await page.locator('#more .line.error').count() === 1, await line('#more'));
await page.click('#more summary');
await page.uncheck('#sign');
ok('and gone without signatures', !(await line('#more')).includes('signature') && await page.locator('#more .line.error').count() === 0, await line('#more'));
await page.uncheck('#cover');
await page.fill('#summary', '');
await page.click('#more summary');

// ---- A number that is taken: the closed part shows the new one ----
await page.fill('#title', 'This week');
await page.fill('#project', 'Riverside Tower');
await page.setInputFiles('#picker', ['wide.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 1 && !document.querySelector('#submit').disabled);
await page.locator('#groups label').first().click();
await page.click('#facts summary');
await page.fill('#number', 'N-1');
await page.click('#facts summary');
await env.dir.claim('project:riverside tower', 'N-1', 'someone-else');
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#form:visible');
ok('the line shows the next number', (await line('#facts')).startsWith('N-2  |  ') && (await text('#status')).startsWith('Report no. N-1 is already used'), await line('#facts'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
