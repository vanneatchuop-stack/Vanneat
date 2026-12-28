// The weekly report in one tap, from the reports of a project
import { env, hook, login, call, ok, pdfReader, sent, state, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';
import { joinReports, weeksOf } from './project/app/client/join.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- Which reports belong in it ----
const on = (date, project = 'Tower', more) => ({ id: `${project} ${date.slice(5)}`, date, project, photos: 1, ...more });
const week = (today, ...reports) => weeksOf(reports, today).map((all) => all.map(({ id }) => id));
const lastWeek = ['26', '25', '24', '23', '22', '21', '19'].map((day) => on(`2026-12-${day}`)); // from Monday to Saturday, and the Saturday before
const names = (...days) => days.map((day) => `Tower 12-${day}`);
ok('on Saturday, that week', eq(week('2026-12-26', ...lastWeek), [names(26, 25, 24, 23, 22, 21)]), JSON.stringify(week('2026-12-26', ...lastWeek)));
ok('on Monday morning it is still the week before', eq(week('2026-12-28', ...lastWeek), [names(26, 25, 24, 23, 22, 21)]));
ok('and until the Saturday after', week('2027-01-02', ...lastWeek).length === 1 && week('2027-01-03', ...lastWeek).length === 0);
ok('one report is no week', week('2026-12-28', on('2026-12-28'), on('2026-12-20')).length === 0);
ok('each project on its own, however its name was typed', eq(week('2026-12-28', on('2026-12-28', 'School'), on('2026-12-27'), on('2026-12-26', ' school '), on('2026-12-26'), on('2026-12-26', 'Roof')), [['School 12-28', ' school  12-26'], ['Tower 12-27', 'Tower 12-26']]));
ok('reports without a project too', eq(week('2026-12-28', on('2026-12-28', ''), on('2026-12-27', '')), [[' 12-28', ' 12-27']]));
ok('no copies, and none that was made from others', week('2026-12-28', on('2026-12-28'), on('2026-12-27', 'Tower', { isCopy: true }), on('2026-12-26', 'Tower', { isJoined: true })).length === 0);
ok('a wrong date does not move the week', eq(week('2026-12-28', on('2027-12-28'), on(''), on('2026-12-28'), on('2026-12-27')), [names(28, 27)]));
ok('a report that was made from others says so', joinReports([{ ...on('2026-12-28'), photos: [] }], { title: '', day: String }).joined === true);

// ---- In the app ----
const { page, browser, errors, close } = await openApp({ zone: 'Asia/Phnom_Penh' });
const text = (query) => page.textContent(query);
const DAY = 86400e3;
const daysAgo = (n) => new Date(Date.now() + 7 * 3600e3 - n * DAY).toISOString().slice(0, 10);
const short = (n) => daysAgo(n).slice(5).split('-').reverse().join('/');
const listed = (n) => page.waitForFunction((n) => document.querySelectorAll('#reports li').length === n && !document.querySelector('#history').inert, n);
const add = async (...files) => {
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, files.length);
};
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
const make = async (project, title, ago, ...files) => {
  if (await page.isVisible('#done')) await page.click('#again');
  await page.fill('#title', title);
  await page.fill('#project', project);
  await page.fill('#date', daysAgo(ago));
  await add(...files);
  await send();
};
await make('Riverside Tower', 'Columns', 3, 'dated.jpg');
await page.click('#done-history');
await listed(1);
ok('one report: no button yet', await page.isHidden('#weekly'));
await page.click('#history-back');
await make('Riverside Tower', 'Brickwork', 2, 'tall.jpg', 'wide.jpg');
await make('Riverside Tower', 'Long ago', 12, 'plain.jpg');
await make('Riverside Tower', 'Roof', 1, 'plain.jpg');
await page.click('#done-history');
await listed(4);
ok('a button with its name for the screen reader', await page.isVisible('#weekly') && await page.getAttribute('#weekly', 'aria-label') === 'Weekly report');
await page.click('#weekly');
await page.waitForSelector('#form:visible');
const rows = () => page.evaluate(() => [...document.querySelectorAll('#photos li')].map((row) => (row.photo ? '.' : row.querySelector('textarea').value)));
const long = (ago) => new Date(`${daysAgo(ago)}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
ok('one project: one tap', await page.inputValue('#title') === 'Weekly report' && await page.inputValue('#project') === 'Riverside Tower' && eq(await rows(), [long(3), '.', long(2), '.', '.', long(1), '.']), JSON.stringify(await rows()));
ok('it says from which days', await text('#status') === `3 reports, from ${short(3)} to ${short(1)}. Check the title and the headings.`, await text('#status'));
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
await send();
const words = (await readPdf(await pdfReader(browser), sent.findLast((m) => m.method === 'sendDocument').buf)).flat().map((item) => item.text).join(' ');
ok('the PDF has a heading for each day', [3, 2, 1].every((ago) => words.includes(long(ago))) && words.includes('Weekly report'), words.slice(0, 300));
const list = async (body = {}, who = login(42)) => (await (await call('/api/history', { 'x-init-data': who }, JSON.stringify(body))).json()).reports;
ok('the server knows that it was made from others, after the app was closed too', eq((await list()).map(({ title, isJoined }) => [title, isJoined]), [['Weekly report', true], ['Roof', false], ['Long ago', false], ['Brickwork', false], ['Columns', false]]));

// ---- A week that has a weekly report already, and more than one project ----
await page.click('#done-history');
await listed(5);
await page.click('#weekly');
await page.waitForSelector('#form:visible');
ok('the first one is not in the next one', await page.locator('.thumb').count() === 4 && (await text('#status')).startsWith('3 reports, '), await text('#status'));
await page.click('#restart');
await make('Market School', 'Gate', 1, 'wide.jpg');
await make('Market School', 'Classroom', 0, 'dated.jpg');
await page.click('#done-history');
await listed(7);
await page.click('#weekly');
await page.waitForSelector('#week[open]');
const choices = () => page.locator('#week-list li').evaluateAll((all) => all.map((row) => [row.querySelector('.name').textContent, row.querySelector('.about').textContent]));
ok('several projects: it asks which', eq(await choices(), [['Market School', '2 reports, 2 photos'], ['Riverside Tower', '3 reports, 4 photos']]), JSON.stringify(await choices()));
ok('one tap on a project, and nothing else to tap', await page.locator('#week-list button').count() === await page.locator('#week-list li').count());
ok('the back button closes that', await page.evaluate(() => { const shown = window.backShown; window.back_(); return shown && !document.querySelector('#week').open && !document.querySelector('#history').hidden; }));
await page.click('#weekly');
await page.waitForSelector('#week[open]');
await page.locator('#week-list .use', { hasText: 'Market School' }).click();
await page.waitForSelector('#form:visible');
ok('the one that was chosen', await page.inputValue('#project') === 'Market School' && await page.locator('.thumb').count() === 2 && !(await page.locator('#week').evaluate((dialog) => dialog.open)));
await page.click('#restart');

// ---- Too many photos ----
for (const [i, n] of [30, 40, 25].entries()) {
  await env.dir.saveReport({ id: `big${i}`, userId: 42, groups: [], number: '', title: `Big ${i}`, date: daysAgo(i), author: '', fileId: 'f', details: JSON.stringify({ project: 'Bridge', photos: Array(n).fill({ caption: '' }) }) });
}
await page.click('#open-history');
await listed(10);
await page.click('#weekly');
await page.waitForSelector('#week[open]');
await page.locator('#week-list .use', { hasText: 'Bridge' }).click();
await listed(3);
const line = () => text('#join-status');
ok('more than a report holds: they can be chosen', await line() === '95 photos are too many. A report holds up to 80.' && await page.locator('#reports .tick-off :checked').count() === 3 && await page.isDisabled('#make-one') && await page.isHidden('#search-row'), await line());
await page.locator('#reports .tick-off').nth(2).click();
ok('without one of them it fits', await line() === '2 ticked, 65 of 80 photos' && await page.isEnabled('#make-one'), await line());
await page.evaluate(() => window.back_());
await listed(10);
ok('the back button shows all reports again', await page.isVisible('#search-row') && await page.locator('.picking').count() === 0 && await page.locator('#reports .tick-off :checked').count() === 0);
await page.click('#history-back');

// ---- None, and whose ----
const DARA = 7000000001;
await env.dir.addMember(DARA, null);
state.members = { '-100': { 42: 'member', [DARA]: 'member' } };
await hook({ my_chat_member: { chat: { id: -100, title: 'Site team', type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
ok('only the reports that someone may see', (await list({ since: 1 }, login(DARA, 'Dara'))).length === 0 && (await list({ since: 1 })).length === 10);
ok('and only the latest ones', (await list({ since: Date.now() + DAY })).length === 0);
env.db.exec("UPDATE reports SET date = '2025-01-01'");
await page.check('[value=km]');
await page.click('#open-history');
await listed(10);
await page.click('#weekly');
await page.waitForFunction(() => document.querySelector('#history-status').textContent && !document.querySelector('#history').inert);
ok('none from the last days, in Khmer', (await text('#history-status')).startsWith('របាយការណ៍ប្រចាំសប្តាហ៍ត្រូវការ'), await text('#history-status'));
ok('no page errors', !errors.length, errors.join());
await close();
summary();
