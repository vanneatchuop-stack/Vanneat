// One report from several that were sent, for example those of a week.
import { env, hook, login, call, pack, ok, pdfReader, sent, state, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';
import { joinReports } from './project/app/client/join.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- What goes into the new report ----
const photos = (...captions) => captions.map((caption) => ({ caption }));
const report = (date, title, list, more) => ({ date, title, project: 'Tower', location: 'Level 3', overview: '', headings: [], photos: photos(...list), stamp: true, paper: 'landscape', perPage: '6', ...more });
const join = (...reports) => joinReports(reports, { title: 'Weekly', day: (date) => `<${date.slice(-2)}>` });
const plan = ({ headings }) => headings.map(({ at, text }) => `${at} ${text}`);
let one = join(report('2026-12-23', 'B', ['b1', 'b2']), report('2026-12-22', 'A', ['a1']), report('2026-12-24', 'C', ['c1']));
ok('in the order of the days, each with its heading', eq(one.photos.map((p) => p.caption), ['a1', 'b1', 'b2', 'c1']) && eq(plan(one), ['0 <22>', '1 <23>', '3 <24>']), plan(one).join());
ok('what is the same everywhere stays', one.title === 'Weekly' && one.project === 'Tower' && one.location === 'Level 3' && one.overview === '');
one = join(report('2026-12-22', 'Morning', ['a1']), report('2026-12-22', 'Evening', ['b1']), report('2026-12-23', 'C', ['c1'], { location: 'Roof' }));
ok('two on one day have their titles', eq(plan(one), ['0 <22>: Morning', '1 Evening', '2 <23>']) && one.location === '', plan(one).join());
one = join(report('2026-12-22', 'A', ['a1', 'a2', 'a3'], { headings: [{ at: 0, text: 'Level 3' }, { at: 2, text: 'Outside' }, { at: 3, text: 'Empty' }, { at: 1, text: ' ' }] }), report('2026-12-23', 'B', ['b1', 'b2'], { headings: [{ at: 1, text: 'Roof' }] }));
ok('their own headings stay', eq(plan(one), ['0 <22>: Level 3', '2 Outside', '3 <23>', '4 Roof']), plan(one).join());
one = join(report('2026-12-22', 'A', ['a1'], { overview: 'Started. ' }), report('2026-12-23', 'B', ['b1']), report('2026-12-24', 'C', ['c1'], { overview: 'Ready.\nNext: roof' }));
ok('the summaries come with their dates', one.overview === '22/12/2026: Started.\n24/12/2026: Ready.\nNext: roof', one.overview);
one = join(report('2026-12-22', 'A', ['a1'], { project: 'Tower' }), report('2026-12-22', 'B', ['b1'], { project: 'School', headings: [{ at: 0, text: 'Gate' }] }));
ok('different projects are named', one.project === '' && eq(plan(one), ['0 <22>: Tower, A', '1 School, Gate']), plan(one).join());
one = join(report('2026-12-22', 'A', ['a1'], { photos: [{ caption: 'a1', pair: true }, { caption: 'a2', pair: true }] }), report('2026-12-23', 'B', ['b1'], { stamp: false, perPage: '4', sign: true, checker: 'X' }));
ok('before and after stays inside its report', eq(one.photos.map((p) => p.pair), [true, false, false]));
ok('the look comes from the latest one', one.perPage === '4' && one.sign === true && one.checker === 'X' && one.stamp === true);
one = join(report('', 'A', ['a1']), report('2026-12-23', 'B'.repeat(150), ['b1']), report('2026-12-23', 'C', ['c1'], { overview: 'x'.repeat(2000) }));
ok('without a date, and not too long', plan(one).length === 2 && one.headings.every(({ text }) => text.length <= 100) && one.overview.length === 2000, plan(one).map((words) => words.length).join());

// ---- In the app ----
const app = await openApp();
const { page, browser, errors, close } = app;
const text = (query) => page.textContent(query);
state.members = { '-100': { 42: 'member' } };
await hook({ my_chat_member: { chat: { id: -100, title: 'Site team', type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
await page.reload();
await page.waitForSelector('#groups label');
await page.click('#open-history');
await page.waitForFunction(() => document.querySelector('#history-status').textContent.startsWith('No reports yet'));
ok('nothing to join yet', await page.isHidden('#join'));
await page.click('#history-back');

const add = async (...files) => {
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, files.length);
};
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
const captions = async (...words) => { for (const [i, word] of words.entries()) await page.locator('#photos li:not(.head) textarea').nth(i).fill(word); };
for (const [date, title, files, words, summaryText, more] of [
  ['2026-12-23', 'Brickwork', ['tall.jpg', 'wide.jpg'], ['Wall before', 'Wall after'], 'Wall is up.', async () => { await page.locator('.join').first().click(); }],
  ['2026-12-22', 'Columns', ['dated.jpg'], ['Column C4'], 'Columns are ready.', async () => {
    await page.locator('.title').first().click();
    await page.keyboard.insertText('Level 3');
    await page.locator('.thumb').first().click();
    await page.click('#text-open');
    await page.fill('#words-text', 'C4');
    await page.click('#words-form button');
    await page.click('#draw-done');
    await page.click('#sheet-close');
  }],
  ['2026-12-24', 'Roof', ['plain.jpg', 'wide.jpg'], ['Roof 1', 'Roof 2'], '', null],
]) {
  if (await page.isVisible('#done')) await page.click('#again');
  await page.fill('#title', title);
  await page.fill('#project', 'Riverside Tower');
  await page.fill('#date', date);
  await page.fill('#summary', summaryText);
  await add(...files);
  await captions(...words);
  await more?.();
  await send();
}
await page.click('#again');
await page.fill('#title', 'Half done');
await page.click('#open-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 3 && !document.querySelector('#history').inert);
const boxes = () => page.locator('#reports .tick-off');
const line = () => text('#join-status');
ok('the boxes are not there yet', await boxes().first().isHidden() && await page.isHidden('#join-bar'));
await page.locator('#reports summary').first().click();
await page.click('#join');
ok('ticking takes the place of opening', await page.locator('#reports details[open]').count() === 0 && await boxes().first().isVisible() && await page.isVisible('#join-note') && await page.isDisabled('#make-one') && await line() === '');
await boxes().nth(0).click();
ok('one is not enough', await page.isDisabled('#make-one') && await line() === '1 ticked, 2 of 80 photos' && await page.locator('#reports details[open]').count() === 0, await line());
await boxes().nth(1).click();
await boxes().nth(1).click();
ok('ticked by mistake', await line() === '1 ticked, 2 of 80 photos');
await page.fill('#search', 'column');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 1);
await boxes().nth(0).click();
await page.click('#search-clear');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 3);
ok('ticks stay while searching', await line() === '2 ticked, 3 of 80 photos' && await page.locator('#reports .tick-off :checked').count() === 2, await line());
ok('the back button stops it, and then leaves', await page.evaluate(() => { window.back_(); const stopped = !document.querySelector('#history').hidden && !document.querySelector('.picking'); window.back_(); return stopped && !document.querySelector('#form').hidden; }));
await page.click('#open-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 3 && !document.querySelector('#history').inert);
await page.click('#join');
for (const i of [0, 1, 2]) await boxes().nth(i).click();
ok('all three', await line() === '3 ticked, 5 of 80 photos' && await page.isEnabled('#make-one'), await line());
let refuse = true;
await page.route('**/api/history/pdf', (route) => (refuse ? route.abort() : route.continue()));
await page.click('#make-one');
await page.waitForSelector('#join-status.error');
ok('a bad connection', (await line()).startsWith('That did not work') && await page.locator('#reports .tick-off :checked').count() === 3 && await page.isEnabled('#make-one'));
refuse = false;
await page.click('#make-one');
await page.waitForSelector('#form:visible');
const now = await page.evaluate(() => ({
  title: document.querySelector('#title').value, project: document.querySelector('#project').value, summary: document.querySelector('#summary').value,
  rows: [...document.querySelectorAll('#photos li')].map((row) => row.querySelector('textarea').value), pairs: document.querySelectorAll('.before + .after').length, labels: document.querySelectorAll('.thumb .marks .label').length,
}));
ok('one report, with a heading for each day', eq(now, {
  title: 'Weekly report', project: 'Riverside Tower', summary: '22/12/2026: Columns are ready.\n23/12/2026: Wall is up.',
  rows: ['22 December 2026: Level 3', 'Column C4', '23 December 2026', 'Wall before', 'Wall after', '24 December 2026', 'Roof 1', 'Roof 2'], pairs: 1, labels: 1,
}), JSON.stringify(now));
ok('says what to do next, and keeps the other report', await text('#status') === '3 reports, from 22/12 to 24/12. Check the title and the headings.' && await text('#other-count') === '1', await text('#status'));
await page.fill('#date', '2026-12-25');
await page.fill('#number', 'Z-9');
await send();
const reader = await pdfReader(browser);
const words = (await readPdf(reader, sent.findLast((m) => m.buf).buf)).flat().map((item) => item.text).join(' ');
ok('the PDF has it all', ['Weekly report', '22 December 2026: Level 3', '23 December 2026', '24 December 2026', 'Wall after', 'Roof 2', 'Columns are ready.'].every((part) => words.includes(part)), words.slice(0, 400));
await page.click('#done-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 4 && !document.querySelector('#history').inert);
ok('the others are still there', eq(await page.locator('#reports .name').allTextContents(), ['Weekly report', 'Roof', 'Columns', 'Brickwork']) && await page.isHidden('#join-bar'));

// Too many photos, and a longer time
for (const [id, n, date] of [['big1', 50, '2026-11-02'], ['big2', 40, '2026-12-02']]) await env.dir.saveReport({ id, userId: 42, groups: [], number: '', title: id, date, author: '', fileId: 'f', details: JSON.stringify({ photos: Array(n).fill({ caption: '' }) }) });
await page.click('#history-back');
await page.click('#done-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 6 && !document.querySelector('#history').inert);
await page.click('#join');
await boxes().nth(0).click();
await boxes().nth(1).click();
ok('more photos than a report holds', await line() === '90 photos are too many. A report holds up to 80.' && await page.isDisabled('#make-one') && await page.locator('#join-status.error').count() === 1, await line());
await boxes().nth(1).click();
await boxes().nth(3).click();
ok('fewer are fine again', await line() === '2 ticked, 42 of 80 photos' && await page.isEnabled('#make-one') && await page.locator('#join-status.error').count() === 0, await line());
await page.click('#join');
await page.click('#join');
ok('the button starts afresh', await page.locator('#reports .tick-off :checked').count() === 0 && await line() === '');
await page.click('#history-back');
await page.waitForSelector('#done:visible');
await page.click('#again');
await page.check('[value=km]');
await page.click('#open-history');
await page.waitForFunction(() => document.querySelectorAll('#reports li').length === 6 && !document.querySelector('#history').inert);
await page.click('#join');
await boxes().nth(3).click();
await boxes().nth(5).click();
ok('Khmer', await line() === 'បានជ្រើសរើស 2 រូបថត 4/80', await line());
await page.click('#make-one');
await page.waitForSelector('#form:visible');
ok('Khmer dates and title', await page.inputValue('#title') === 'របាយការណ៍ប្រចាំសប្តាហ៍' && eq(await page.locator('#photos .head textarea').evaluateAll((all) => all.map((e) => e.value)), ['ថ្ងៃទី២៣ ខែធ្នូ ឆ្នាំ២០២៦', 'ថ្ងៃទី២៤ ខែធ្នូ ឆ្នាំ២០២៦']), await page.locator('#photos .head textarea').evaluateAll((all) => all.map((e) => e.value).join()));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
