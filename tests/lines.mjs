// The lines that a project has beside the usual fields: who chooses them, filling them in, and where they go
import { ai, env, hook, login, call, ok, pdfReader, sent, state, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';
import { joinReports } from './project/app/client/join.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [ANN, BEN] = [8101, 8102];
for (const id of [ANN, BEN]) await env.dir.addMember(id, null);

// ---- On the server ----
const ask = (path, who, body = {}) => call(`/api/${path}`, { 'x-init-data': login(who) }, JSON.stringify(body));
const read = async (path, who, body) => (await ask(path, who, body)).json();
const projectOf = async (who, name) => (await read('projects', who)).projects.find((project) => project.name === name);
await hook({ message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, text: '/start own-code1' } });
await ask('projects/save', ANN, { name: 'Old  Bridge', logos: [] });
const { id } = await projectOf(ANN, 'Old Bridge');
ok('a new project has none', eq((await projectOf(ANN, 'Old Bridge')).lines, []) && eq((await read('setup', ANN)).lines, []));
const set = async (who, lines, project = id) => (await ask('projects/lines', who, { id: project, lines })).status;
ok('whoever saved it can choose them', await set(ANN, ['Weather', '  Night \n shift ', 'Weather', '', null]) === 200 && eq((await projectOf(ANN, 'Old Bridge')).lines, ['Weather', 'Night shift']), JSON.stringify((await projectOf(ANN, 'Old Bridge')).lines));
ok('others cannot', await set(BEN, ['Mine']) === 409 && await set(8999, ['Mine']) === 403 && eq((await projectOf(BEN, 'Old Bridge')).lines, ['Weather', 'Night shift']));
ok('but they get them, by the name of the project', eq((await read('setup', BEN)).lines, [['old bridge', ['Weather', 'Night shift']]]) && eq((await read('projects/open', BEN, { id })).lines, ['Weather', 'Night shift']));
ok('the owner can too', await set(42, ['Workers']) === 200 && eq((await projectOf(ANN, 'Old Bridge')).lines, ['Workers']));
ok('six at most, and of 40 letters', await set(ANN, ['1', '2', '3', '4', '5', '6', '7']) === 400 && eq((await projectOf(ANN, 'Old Bridge')).lines, ['Workers']) && await set(ANN, ['x'.repeat(99)]) === 200 && (await projectOf(ANN, 'Old Bridge')).lines[0].length === 40);
await set(ANN, ['Workers']);
await ask('projects/save', ANN, { name: 'OLD Bridge', location: 'Kandal', logos: [] });
ok('they stay when the project is saved again', eq((await projectOf(ANN, 'OLD Bridge')).lines, ['Workers']));
await ask('projects/remove', ANN, { id });
ok('and go with it, also if someone chooses them just then', await set(ANN, ['Late']) === 200 && eq((await read('setup', ANN)).lines, []) && !env.db.prepare('SELECT * FROM project_lines').all().length);

// ---- Choosing them ----
const { page, browser, errors, close } = await openApp({ zone: 'Asia/Phnom_Penh' });
const reader = await pdfReader(browser);
const text = (query) => page.textContent(query);
const calm = () => page.waitForFunction(() => !document.querySelector('#projects').inert);
const inForm = () => page.evaluate(() => [...document.querySelectorAll('#own-lines label')].map((row) => [row.querySelector('span').textContent, row.querySelector('textarea').value]));
const fill = (name, words) => page.locator('#own-lines label', { hasText: name }).locator('textarea').fill(words);
const chips = () => page.evaluate(() => [...document.querySelectorAll('#line-list button')].map((chip) => (chip.getAttribute('aria-pressed') === 'true' ? '+' : '') + chip.textContent));
const chip = (name) => page.locator('#line-list button', { hasText: name });
const row = (name) => page.locator('#project-list li', { hasText: name });
const saveProject = async (name) => {
  await page.fill('#project', name);
  await page.click('#open-projects');
  await calm();
  await page.click('#save-project');
  await row(name).waitFor();
  await calm();
};
await saveProject('Riverside Tower');
ok('no lines without choosing any', !(await inForm()).length);
const button = row('Riverside Tower').locator('.lines');
ok('a button with its name for the screen reader', await button.getAttribute('aria-label') === 'Lines to fill in');
await button.click();
ok('the usual ones, none chosen', eq(await chips(), ['Weather', 'Workers', 'Machines', 'Materials', 'Visitors', 'Working hours']) && (await text('#line-note')).includes('“Riverside Tower”'), JSON.stringify(await chips()));
ok('the back button closes that', await page.evaluate(() => { const shown = window.backShown; window.back_(); return shown && !document.querySelector('#line-names').open && !document.querySelector('#projects').hidden; }));
await calm();
ok('nothing chosen, nothing saved', !env.db.prepare('SELECT * FROM project_lines').all().length);
await button.click();
await chip('Workers').click();
await chip('Weather').click();
await page.fill('#line-text', '  Concrete   trucks ');
await page.press('#line-text', 'Enter');
ok('one of your own', eq(await chips(), ['+Weather', '+Workers', 'Machines', 'Materials', 'Visitors', 'Working hours', '+Concrete trucks']) && await page.inputValue('#line-text') === '' && await page.locator('#line-names').evaluate((dialog) => dialog.open), JSON.stringify(await chips()));
await page.fill('#line-text', 'គ្រឿងចក្រ');
await page.press('#line-text', 'Enter');
await page.fill('#line-text', 'concrete TRUCKS');
await page.press('#line-text', 'Enter');
ok('a known name is not there twice, in any language', eq(await chips(), ['+Weather', '+Workers', '+Machines', 'Materials', 'Visitors', 'Working hours', '+Concrete trucks']), JSON.stringify(await chips()));
await chip('Machines').click();
await page.fill('#line-text', 'សុវត្ថិភាព');
await page.click('#line-form .link');
const NAMES = ['Weather', 'Workers', 'Concrete trucks', 'សុវត្ថិភាព'];
await row(NAMES.join(', ')).waitFor();
await calm();
ok('done takes what was just typed too, and saves it', eq((await projectOf(42, 'Riverside Tower')).lines, NAMES) && await text('#projects-status') === '“Riverside Tower” is saved.', JSON.stringify((await projectOf(42, 'Riverside Tower')).lines));
await button.click();
for (const name of ['Machines', 'Materials']) await chip(name).click();
ok('six are enough', await chip('Visitors').isDisabled() && await page.isDisabled('#line-text') && await chip('Weather').isEnabled());
await chip('Machines').click();
await chip('Materials').click();
ok('without one there is room again', await chip('Visitors').isEnabled() && await page.isEnabled('#line-text'));
await page.evaluate(() => window.back_());
await page.click('#projects-back');

// ---- Filling them in ----
ok('they are in the report of that project', eq(await inForm(), NAMES.map((name) => [name, ''])), JSON.stringify(await inForm()));
await page.fill('#project', 'Another tower');
ok('and not in that of another', !(await inForm()).length && await page.isHidden('#own-lines'));
await page.fill('#project', ' riverside  tower');
ok('also when the name is typed', (await inForm()).length === 4);
await page.fill('#title', 'Columns');
await page.setInputFiles('#picker', ['dated.jpg', 'tall.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
await fill('Weather', 'Sunny,\n31 °C');
await fill('Workers', '24');
await fill('សុវត្ថិភាព', 'ពាក់មួកសុវត្ថិភាពទាំងអស់គ្នា');
ok('one line each', (await inForm())[0][1] === 'Sunny, 31 °C');
await page.fill('#project', 'Another tower');
ok('words that were typed never disappear', eq((await inForm()).map(([name]) => name), ['Weather', 'Workers', 'សុវត្ថិភាព']));
await page.fill('#project', 'Riverside Tower');
ok('and come back in their place', eq((await inForm()).map(([name]) => name), NAMES));
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2);
await page.waitForTimeout(300);
const FILLED = [['Weather', 'Sunny, 31 °C'], ['Workers', '24'], ['Concrete trucks', ''], ['សុវត្ថិភាព', 'ពាក់មួកសុវត្ថិភាពទាំងអស់គ្នា']];
ok('kept on the phone', eq(await inForm(), FILLED), JSON.stringify(await inForm()));

// ---- In the PDF ----
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
const lastPdf = async () => (await readPdf(reader, sent.findLast((message) => message.method === 'sendDocument' && message.buf).buf))[0];
await send();
let words = await lastPdf();
const at = (wanted) => words.find((item) => item.text.includes(wanted));
ok('under the title, beside each other', at('Weather').y < at('Columns').y && at('Weather').y === at('Workers').y && at('Workers').x > at('Weather').x + 100 && at('Sunny, 31').y < at('Weather').y && at('Sunny, 31').y === at('24').y && at('24').x === at('Workers').x, JSON.stringify([at('Weather'), at('Workers'), at('Sunny'), at('24')]));
ok('in Khmer too', Boolean(at('សុវត្ថិភាព')), JSON.stringify(words.slice(0, 12)));
ok('a line without words is not', !at('Concrete'));
const details = async (title) => { const { id } = (await read('history', 42)).reports.find((report) => report.title === title); return read('history/details', 42, { id }); };
const LINES = FILLED.filter(([, value]) => value).map(([name, value]) => ({ name, value }));
ok('kept with the report', eq((await details('Columns')).lines, LINES), JSON.stringify((await details('Columns')).lines));

// ---- The next report ----
await page.click('#again');
ok('the next one starts without words', eq(await inForm(), NAMES.map((name) => [name, ''])));
ok('nothing to clear yet', await page.isHidden('#restart'));
await fill('Workers', '30');
ok('words in a line are something to clear', await page.isVisible('#restart'));
await page.click('#restart');
ok('and are cleared', eq(await inForm(), NAMES.map((name) => [name, ''])));
const openSent = async (title, action) => {
  await page.click('#open-history');
  const item = page.locator('#reports li', { hasText: title });
  await item.locator('summary').click();
  await item.locator('button', { hasText: action }).click();
  await page.waitForSelector('#form:visible');
};
await openSent('Columns', 'Copy as new');
ok('a copy for another day has none either', eq(await inForm(), NAMES.map((name) => [name, ''])) && await page.inputValue('#title') === 'Columns', JSON.stringify(await inForm()));
await page.click('#restart');
await page.fill('#project', 'Another tower');
await openSent('Columns', 'Edit');
ok('a report to correct has its own', eq(await inForm(), FILLED), JSON.stringify(await inForm()));

// ---- In Khmer, and in English ----
await page.check('[value=km]');
ok('the usual names in the language of the app', eq((await inForm()).map(([name]) => name), ['អាកាសធាតុ', 'ចំនួនកម្មករ', 'Concrete trucks', 'សុវត្ថិភាព']), JSON.stringify(await inForm()));
await fill('អាកាសធាតុ', 'ក្ដៅ');
await send();
words = await lastPdf();
ok('and of the PDF', Boolean(at('អាកាសធាតុ')) && Boolean(at('ចំនួនកម្មករ')) && !at('Weather'), JSON.stringify(words.slice(0, 14)));
ok('kept under the same name', eq((await details('Columns')).lines.map(({ name }) => name), ['Weather', 'Workers', 'សុវត្ថិភាព']));
ai.english = ({ texts }) => JSON.stringify(texts.map((khmer) => ({ ក្ដៅ: 'Hot', សុវត្ថិភាព: 'Safety', ពាក់មួកសុវត្ថិភាពទាំងអស់គ្នា: 'All wear helmets' })[khmer] ?? 'Other'));
await page.click('#english');
await page.waitForSelector('#form:visible');
ok('an English copy has them in English', eq((await inForm()).map(([, value]) => value), ['Hot', '24', 'All wear helmets']) && !ai.asked.some(({ texts }) => texts?.includes('អាកាសធាតុ')), JSON.stringify([await inForm(), ai.asked.map(({ texts }) => texts)]));
await send();
words = await lastPdf();
ok('with English names in its PDF', eq(['Weather', 'Workers', 'Safety', 'Hot', 'All wear helmets'].map((wanted) => Boolean(at(wanted))), Array(5).fill(true)), JSON.stringify(words.slice(0, 14)));
await page.click('#again');
await page.check('[value=en]');
ok('then the project has its own again', eq((await inForm()).map(([name]) => name), NAMES), JSON.stringify(await inForm()));

// ---- A signature stands for them too ----
await page.fill('#title', 'Signed');
await page.setInputFiles('#picker', ['plain.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 1 && !document.querySelector('#submit').disabled);
await fill('Workers', '12');
await page.check('#sign');
await page.fill('#checker', 'Dara');
await page.click('#signatures [data-signer=checker]');
const write = async (on) => {
  const board = await on.locator('#pad .board, #pad svg, #pad canvas').first().boundingBox();
  await on.mouse.move(board.x + 40, board.y + 40);
  await on.mouse.down();
  await on.mouse.move(board.x + 140, board.y + 90, { steps: 8 });
  await on.mouse.up();
  await on.locator('#pad .link, #pad .primary').last().click();
  await on.waitForFunction(() => !document.querySelector('#pad').open);
};
await write(page);
const inked = () => page.locator('#signatures [data-signer=checker] .ink path').count();
ok('signed', await inked() > 0 && await page.isHidden('#sign-again'));
await fill('Workers', '13');
ok('another number needs another signature', await inked() === 0 && await page.isVisible('#sign-again'));
await fill('Workers', '12');
ok('the same again does not', await inked() > 0);
await env.dir.admit(BEN, 'ben', 'Ben User');
await page.click('#ask-checker');
await page.locator('#team-list button', { hasText: 'Ben' }).click();
await send();
const { id: asked } = (await read('history', 42)).reports.find(({ title }) => title === 'Signed');
const other = await openApp({ id: BEN, name: 'Ben', address: `/?check=${asked}`, ready: '#request' });
const next = (key) => other.page.waitForFunction((key) => document.querySelector('#request-next').textContent === key && !document.querySelector('#request').inert, key);
await next('Sign');
await other.page.click('#request-next');
await write(other.page);
await next('Send');
await other.page.click('#request-next');
await other.page.waitForSelector('#signed:visible');
words = await lastPdf();
ok('the PDF from the phone of the one who signs has them too', at('12')?.x === at('Workers')?.x && at('12').y < at('Workers').y && !other.errors.length, JSON.stringify(words.slice(0, 8)));
await other.close();

// ---- In the weekly report ----
const report = (date, overview, lines) => ({ date, title: 'T', project: 'P', overview, lines, photos: [], headings: [] });
const { overview } = joinReports([
  report('2026-12-22', ' Columns are ready.', [{ name: 'Weather', value: 'Sunny' }, { name: 'Night shift', value: '6' }]),
  report('2026-12-23', '', [{ name: 'Weather', value: 'Rain' }]), report('2026-12-24', 'Roof'), report('2026-12-25', ''),
], { title: '', day: String, lineName: (name) => ({ Weather: 'អាកាសធាតុ' })[name] ?? name });
ok('the summary says what each day had', overview === '22/12/2026  |  អាកាសធាតុ: Sunny  |  Night shift: 6\nColumns are ready.\n23/12/2026  |  អាកាសធាតុ: Rain\n24/12/2026: Roof', JSON.stringify(overview));

// ---- For the others on the team ----
state.members = {};
ok('no page errors', !errors.length, errors.join());
await close();
const ben = await openApp({ id: BEN, name: 'Ben' });
await ben.page.click('#open-projects');
await ben.page.waitForFunction(() => document.querySelectorAll('#project-list li').length);
ok('no buttons to change what someone else saved', await ben.page.isHidden('#project-list .lines') && await ben.page.isHidden('#project-list .remove'));
await ben.page.click('#project-list .use');
await ben.page.waitForSelector('#form:visible');
ok('but the lines to fill in', eq(await ben.page.locator('#own-lines span').allTextContents(), NAMES));
await env.dir.setLines(42, true, (await projectOf(42, 'Riverside Tower')).id, ['Workers']);
await ben.page.click('#open-projects');
await ben.page.waitForFunction(() => document.querySelector('#project-list .about')?.textContent === 'Workers' && !document.querySelector('#projects').inert);
await ben.page.click('#projects-back');
await ben.page.fill('#title', 'x');
ok('and those that were chosen since', eq(await ben.page.locator('#own-lines span').allTextContents(), ['Workers']));
ok('no page errors for them', !ben.errors.length, ben.errors.join());
await ben.close();
summary();
