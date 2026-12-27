// On the phone: each project has its own numbers, a report can be taken back, and an English copy of a Khmer report.
import { ai, call, env, hook, login, ok, pack, pdfReader, sent, state, summary, tick, ticked } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const app = await openApp({ name: 'Sokha' });
const { page, browser, errors, close } = app;
const text = (query) => page.textContent(query);
const value = (query) => page.inputValue(query);
state.members = { '-100': { 42: 'member', 7000000001: 'member' }, '-200': { 42: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.setGroup('-200', 'Client');
await env.dir.addMember(7000000001, null);
await env.dir.admit(7000000001, 'dara_sok', 'Dara User');
const DARA = login(7000000001, 'Dara');
const upload = async (info, who = login(42)) => {
  const [headers, body] = pack({ date: '2026-12-25', author: 'Someone', groups: ['-100'], details: { photos: [{ caption: '' }] }, ...info });
  return (await call('/api/report', { 'x-init-data': who, ...headers }, body)).status;
};
await upload({ id: 't4', title: 'Rebar', project: 'Tower', number: '004' });
await upload({ id: 's1', title: 'Gate', project: 'School', number: 'S-09' }, DARA);
await page.addInitScript(() => {
  window.asked = [];
  window.alerts = [];
  document.addEventListener('DOMContentLoaded', () => Object.assign(window.Telegram.WebApp, {
    showConfirm(question, answer) { window.asked.push(question); answer(window.yes !== false); }, showAlert(words) { window.alerts.push(words); },
  }));
});
const reopen = async () => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector('#groups label', { state: 'attached' }); };
await reopen();

const add = async (...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
};
const captions = () => page.locator('#photos li:not(.head) textarea').evaluateAll((all) => all.map((e) => e.value));
const caption = (i, words) => page.locator('#photos li:not(.head) textarea').nth(i).fill(words);
const send = async () => { await page.click('#submit'); await drawn(page); await page.click('#send'); await page.waitForSelector('#done:visible'); };
const startAgain = async () => { await page.click('#again'); await page.waitForSelector('#form:visible'); };
const reader = await pdfReader(browser);
const lastPdf = async () => (await readPdf(reader, sent.findLast((m) => m.method === 'sendDocument' && m.buf).buf)).flat().map((item) => item.text).join(' ');
const openHistory = async (from = '#open-history') => {
  await page.click(from);
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
};
const rowOf = (words) => page.locator('#reports li', { hasText: words }).first();
const openRow = async (words) => { // which closes any other
  if (!(await rowOf(words).locator('details').evaluate((el) => el.open))) await rowOf(words).locator('summary').click();
  return rowOf(words);
};
const quiet = () => page.waitForFunction(() => !document.querySelector('#history').inert);

// ---- Numbers ----
ok('without a project, the user\'s own chat counts', await value('#number') === '001');
await page.fill('#project', 'Tower');
ok('a project has its own numbers', await value('#number') === '005', await value('#number'));
await page.fill('#project', '  toWER ');
ok('however it is written', await value('#number') === '005');
await page.fill('#project', 'Towers');
ok('another project starts anew', await value('#number') === '001');
await page.fill('#project', 'School');
ok('also one of a colleague in the same group', await value('#number') === 'S-10', await value('#number'));
await tick(page, 'Client');
ok('whatever group gets the report', await value('#number') === 'S-10');
await page.fill('#title', 'Doors');
await add('plain.jpg');
await send();
await startAgain();
ok('the next one of this project', await value('#number') === 'S-11', await value('#number'));
await page.fill('#project', 'Tower');
await tick(page, 'Site team');
ok('and of the other', await value('#number') === '005');
await upload({ id: 't5', title: 'Slab', project: 'Tower', number: '005' }, DARA);
await page.fill('#title', 'Stairs');
await add('plain.jpg');
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#form:visible');
ok('a colleague was faster', await value('#number') === '006' && (await text('#status')).startsWith('Report no. 005 is already used'), await text('#status'));
await send();
ok('then it goes', sent.at(-1).caption === 'Stairs\nTower  |  006', sent.at(-1).caption);
await page.click('#edit-report');
await page.fill('#title', 'Stairs again');
ok('a corrected one keeps its number', await value('#number') === '006');
await send();
ok('says that it takes the place of the other', (await text('#sent-note')).endsWith('It replaces the earlier one.'), await text('#sent-note'));

// ---- Taking a report back ----
const postsIn = (id) => env.dir.sql.exec('SELECT words FROM posts WHERE chat_id = ? AND due_at IS NULL', id).toArray().map((post) => post.words.split('\n')[0]);
await env.dir.alarm();
ok('the group has the corrected one', eq(postsIn('-100').filter((title) => title.startsWith('Stairs')), ['Stairs again']), postsIn('-100').join());
await openHistory('#done-history');
ok('own reports in a group can be taken back', await (await openRow('Stairs again')).locator('.take-back').isVisible());
ok('those of others cannot', await (await openRow('Gate')).locator('.take-back').isHidden() && await rowOf('Gate').locator('.edit').isHidden());
await page.evaluate(() => { window.yes = false; });
let count = sent.length;
await (await openRow('Stairs again')).locator('.take-back').click();
await quiet();
ok('the app asks first', (await page.evaluate(() => window.asked.at(-1))).includes('“Stairs again”') && sent.length === count, await page.evaluate(() => window.asked.at(-1)));
await page.evaluate(() => { window.yes = true; });
await page.route('**/api/history/takeback', (route) => route.abort(), { times: 1 });
await rowOf('Stairs again').locator('.take-back').click();
await page.waitForSelector('#history-status.error');
ok('a bad connection', await rowOf('Stairs again').locator('.take-back').isVisible() && sent.length === count, await text('#history-status'));
await rowOf('Stairs again').locator('.take-back').click();
await page.waitForFunction(() => document.querySelector('#history-status').textContent.startsWith('Taken back'));
const gone = sent.slice(count).filter((m) => m.method === 'deleteMessage').map((m) => m.chat_id);
ok('the group has it no more', eq(gone, ['-100']) && !postsIn('-100').includes('Stairs again') && postsIn('-100').includes('Slab') && !(await rowOf('Stairs again').textContent()).includes('Site team'), JSON.stringify(gone));
ok('it can only be taken back once', await (await openRow('Stairs again')).locator('.take-back').isHidden() && await rowOf('Stairs again').locator('.edit').isVisible());
await page.click('#history-back');
ok('the last page says so, too', (await text('#sent-note')).startsWith('Taken back'), await text('#sent-note'));
await openHistory('#done-history');
state.fail = (m) => m.method === 'deleteMessage' && "Bad Request: message can't be deleted";
await (await openRow('Rebar')).locator('.take-back').click();
await page.waitForFunction(() => document.querySelector('#history-status').textContent && !document.querySelector('#history').inert);
state.fail = null;
ok('after two days, a note stands below it', (await text('#history-status')).includes('two days') && sent.at(-1).method === 'editMessageCaption', await text('#history-status'));
await page.click('#history-back');
await startAgain();

// ---- An English copy ----
const words = { 'របាយការណ៍សសរ': 'Column report', 'គម្រោងសាលារៀន': 'School project', 'ភ្នំពេញ': 'Phnom Penh', 'សុខា': 'Sokha', 'ដារ៉ា': 'Dara', 'ការងារល្អ': 'Good work', 'ជាន់ទី ២': 'Level 2', 'សសរ C4': 'Column C4', 'ជញ្ជាំង': 'Wall', 'ប្រេះ': 'Crack at the corner of the wall' };
ai.english = ({ texts }) => JSON.stringify(texts.map((khmer) => words[khmer] ?? '?'));
await page.check('[value=km]');
await page.fill('#title', 'របាយការណ៍សសរ');
await page.fill('#project', 'គម្រោងសាលារៀន');
await page.fill('#location', 'ភ្នំពេញ');
await page.fill('#author', 'សុខា');
await page.fill('#summary', 'ការងារល្អ');
await page.check('#sign');
await page.fill('#checker', 'ដារ៉ា');
await page.click('[data-signer=author]');
const { x, y, width, height } = await page.locator('#pad-ink').boundingBox();
await page.mouse.move(x + width * 0.2, y + height * 0.5);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(x + width * (0.2 + 0.02 * i), y + height * (0.45 + 0.15 * Math.sin(i)));
await page.mouse.up();
await page.click('#pad-done');
await page.setInputFiles('#logo-file', 'plain.jpg');
await page.waitForSelector('#logos img');
await add('wide.jpg', 'plain.jpg', 'tall.jpg');
await caption(0, 'សសរ C4');
await caption(1, 'ជញ្ជាំង');
await caption(2, 'Door 5');
await page.locator('#photos li').nth(1).locator('.title').click();
await page.locator('#photos .head textarea').fill('ជាន់ទី ២');
await page.locator('.thumb').nth(1).click();
await page.click('#text-open');
await page.fill('#words-text', 'ប្រេះ');
await page.click('#words-form button');
await page.click('#draw-done');
await page.click('#sheet-close');
await tick(page, 'Site team', 'Client');
ok('the first of this project', await value('#number') === '001');
await send();
ok('a Khmer report can be translated', await page.isVisible('#english') && await text('#english') === 'បកប្រែជាអង់គ្លេស');
const label = () => page.locator('#photos li:not(.head)').nth(1).locator('.marks .label').first().evaluate((el) => ({ words: [...el.querySelectorAll('text, tspan')].map((e) => e.textContent).join(' ') || el.textContent }));
let steps = [];
await page.exposeFunction('stepped', (words) => steps.push(words));
const watch = () => page.evaluate(() => new MutationObserver(() => window.stepped(document.querySelector('#english').textContent)).observe(document.querySelector('#english'), { childList: true, subtree: true, characterData: true }));
await watch();
ai.asked.length = 0;
await page.click('#english');
await page.waitForSelector('#form:visible');
const asked = ai.asked.flatMap((question) => question.texts ?? []);
ok('the AI gets each Khmer text once, and nothing else', eq([...asked].sort(), Object.keys(words).sort()), JSON.stringify(asked));
ok('says how far it is', steps.some((s) => s.includes('1/1')) && steps.at(-1) !== '', steps.join(' / '));
ok('everything is in English', eq([await value('#title'), await value('#project'), await value('#location'), await value('#author'), await value('#summary'), await value('#checker')], ['Column report', 'School project', 'Phnom Penh', 'Sokha', 'Good work', 'Dara']) && eq(await captions(), ['Column C4', 'Wall', 'Door 5']) && await value('#photos .head textarea') === 'Level 2', JSON.stringify(await captions()));
await page.waitForSelector('#photos li:not(.head) .marks .label', { state: 'attached' });
ok('also what stands on a photo', (await label()).words.replace(/\s+/g, ' ').includes('Crack at the corner'), JSON.stringify(await label()));
ok('the app stays in Khmer, and says that it is a copy', await page.isVisible('#copy-note') && (await text('#copy-note')).includes('AI') && await page.locator('#languages [value=km]').isChecked() && await text('#submit') === 'បង្កើត PDF', await text('#submit'));
ok('with the number and logo of the original, for nobody yet', await value('#number') === '001' && await page.locator('#logos img').count() === 1 && eq(await ticked(page), []));
ok('the signature counts for the same person', await page.locator('[data-signer=author] .ink path').count() > 0);
await page.locator('#photos li:not(.head)').first().locator('.quick').click();
const quick = await page.locator('#phrases button').allTextContents();
ok('quick captions are in English', quick.some((q) => /^[A-Z][a-z]/.test(q.trim())), quick.slice(0, 6).join('|'));
await page.evaluate(() => window.back_());
await page.fill('#project', 'Sala School');
await reopen();
ok('an unfinished copy is kept', await value('#title') === 'Column report' && await value('#number') === '001' && await page.isVisible('#copy-note') && await value('#project') === 'Sala School');
await tick(page, 'Client');
count = sent.length;
await send();
const english = await lastPdf();
ok('the PDF is all in English', english.includes('Column report') && english.includes('Prepared by') && english.includes('Sala School') && english.includes('Level 2') && !/[\u1780-\u17ff]/.test(english), english.slice(0, 300));
ok('it goes only where the user wants it', eq(sent.slice(count).filter((m) => m.method === 'sendDocument').map((m) => m.chat ?? m.chat_id), ['42', '-200']) && sent.at(-1).caption === 'Column report\nSala School  |  001', JSON.stringify(sent.slice(count).map((m) => [m.method, m.chat ?? m.chat_id, m.caption])));
ok('a copy of a copy makes no sense', await page.isHidden('#english'));
await env.dir.alarm();
ok('the original stays in the groups', postsIn('-100').includes('របាយការណ៍សសរ') && postsIn('-200').includes('របាយការណ៍សសរ') && !sent.slice(count).some((m) => m.method === 'deleteMessage' || m.method === 'editMessageCaption'));

// Afterwards everything is as it was
await startAgain();
ok('the next report is in Khmer again', eq([await value('#title'), await value('#project'), await value('#location'), await value('#author'), await value('#checker'), await value('#number')], ['', 'គម្រោងសាលារៀន', 'ភ្នំពេញ', 'សុខា', 'ដារ៉ា', '002']) && await page.isHidden('#copy-note') && eq(await ticked(page), ['Client', 'Site team']), JSON.stringify([await value('#project'), await value('#number'), await ticked(page)]));

// The next copy knows the names
words['ជណ្តើរ'] = 'Stairs';
await page.fill('#title', 'ជណ្តើរ');
await page.fill('#summary', '');
await add('plain.jpg');
await caption(0, 'ជញ្ជាំង');
await send();
ai.asked.length = 0;
await page.click('#english');
await page.waitForSelector('#form:visible');
ok('names that were corrected are not asked again', eq(ai.asked.flatMap((q) => q.texts), ['ជណ្តើរ', 'ជញ្ជាំង']) && await value('#project') === 'Sala School' && await value('#author') === 'Sokha', JSON.stringify(ai.asked.flatMap((q) => q.texts)));

// The same copy again, before and after sending it
await page.fill('#title', 'Staircase');
await page.click('#open-history');
await quiet();
ai.asked.length = 0;
const translateRow = async (words) => { await (await openRow(words)).locator('.english').click(); await page.waitForSelector('#form:visible'); };
await translateRow('ជណ្តើរ');
ok('an unfinished copy is not made again', await value('#title') === 'Staircase' && !ai.asked.length);
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForFunction(() => document.querySelector('#title').value === '' && !document.querySelector('#form').hidden);
ok('another report is in Khmer', await value('#project') === 'គម្រោងសាលារៀន' && await value('#number') === '003', await value('#number'));
await page.fill('#title', 'ថ្មី');
await openHistory();
await translateRow('ជណ្តើរ');
ok('nor if it is with the unfinished ones', await value('#title') === 'Staircase' && !ai.asked.length && await page.isVisible('#copy-note'));
await send();
await openHistory('#done-history');
ok('Sent reports shows which one is English', await rowOf('Staircase').locator('.copied').isVisible() && await rowOf('ជណ្តើរ').locator('.copied').isHidden());
ok('it cannot be translated', await (await openRow('Staircase')).locator('.english').isHidden() && await (await openRow('Rebar')).locator('.english').isHidden());
await (await openRow('Staircase')).locator('.edit').click();
await page.waitForSelector('#form:visible');
ok('a sent copy is still one when it is corrected', await page.isVisible('#copy-note') && await value('#title') === 'Staircase' && await value('#number') === '002', await value('#number'));
await page.fill('#title', 'Staircase 2');
await send();
ok('and stays English', !/[\u1780-\u17ff]/.test(await lastPdf()) && sent.findLast((m) => m.buf).caption.startsWith('Staircase 2'));
await page.click('#edit-report');
await page.click('#open-drafts');
await page.waitForSelector('#drafts:visible');
await page.waitForFunction(() => document.querySelectorAll('#draft-list li').length >= 1);
await page.locator('#draft-list .use').first().click();
await page.waitForSelector('#form:visible');
ok('the report before it is as it was', await value('#title') === 'ថ្មី' && await page.isHidden('#copy-note') && await value('#project') === 'គម្រោងសាលារៀន', await value('#title'));

// ---- When it does not work ----
await openHistory();
await page.route('**/api/translate', (route) => route.fulfill({ status: 429, body: 'used up' }), { times: 1 });
await (await openRow('របាយការណ៍សសរ')).locator('.english').click();
await page.waitForSelector('#history-status.error');
ok('the free AI is used up', (await text('#history-status')).includes('AI') && await page.isVisible('#history'), await text('#history-status'));
words['ជញ្ជាំង'] = 'ជញ្ជាំង';
await env.dir.sql.exec("DELETE FROM reports WHERE id LIKE '%-en-42'");
await translateRow('ជណ្តើរ');
ok('a text that is still in Khmer is said', (await text('#status')).includes('1') && await page.locator('#status.error').count() === 1 && eq(await captions(), ['ជញ្ជាំង']), await text('#status'));
await page.click('#restart');
await page.waitForFunction(() => document.querySelector('#title').value === '');
ok('starting over leaves the copy', await page.isHidden('#copy-note') && await value('#project') === 'គម្រោងសាលារៀន');
await page.fill('#title', 'ជញ្ជាំង');
await add('plain.jpg');
await send();
for (const [status, words] of [[502, 'មិនបាន'], [429, 'AI']]) {
  await page.route('**/api/translate', (route) => route.fulfill({ status, body: 'no' }), { times: 1 });
  await page.click('#english');
  await page.waitForFunction((n) => window.alerts.length === n, status === 502 ? 1 : 2);
  await page.waitForFunction(() => document.querySelector('#english').textContent === 'បកប្រែជាអង់គ្លេស');
  ok(`${status}: said, and the button is there again`, (await page.evaluate(() => window.alerts.at(-1))).includes(words) && await page.isVisible('#done') && !(await page.evaluate(() => document.querySelector('#done').inert)), await page.evaluate(() => window.alerts.at(-1)));
}

// Only a part of it: the rest is in English all the same
await startAgain();
const [first, second] = ['ក', 'ខ'].map((letter) => letter.repeat(450));
words[first] = 'A long caption';
ai.english = ({ texts }) => { if (texts.includes(second)) throw new Error('busy'); return JSON.stringify(texts.map((khmer) => words[khmer] ?? '?')); };
await page.fill('#title', 'ជណ្តើរ');
await add('plain.jpg', 'tall.jpg');
await caption(0, first);
await caption(1, second);
await send();
steps = [];
await watch(); // the app was opened again since
await page.click('#english');
await page.waitForSelector('#form:visible');
ok('what AI could not translate stays in Khmer', eq(await captions(), ['A long caption', second]) && await value('#title') === 'Stairs' && (await text('#status')).includes('1') && steps.some((s) => s.includes('2/2')), steps.join(' / '));
await page.click('#restart');
await page.waitForFunction(() => document.querySelector('#title').value === '');

// Reports from the list: with the logo that was in them, and one by a colleague
await page.click('#logos button');
await page.waitForFunction(() => !document.querySelector('#logos img'));
await openHistory();
await translateRow('របាយការណ៍សសរ');
ok('the logo that the report had', await page.locator('#logos img').count() === 1 && await value('#title') === 'Column report' && eq(await captions(), ['Column C4', 'Wall', 'Door 5'].map((c) => (c === 'Wall' ? 'ជញ្ជាំង' : c))), JSON.stringify(await captions()));
ok('also here, what stands on a photo', (await label()).words.replace(/\s+/g, ' ').includes('Crack at the corner'));
await page.click('#restart');
await page.waitForFunction(() => document.querySelector('#title').value === '');
ok('the user\'s own logos are as before', await page.locator('#logos img').count() === 0);
await page.waitForTimeout(500);
await upload({ id: 'dara-1', title: 'ជណ្តើរ', project: 'គម្រោងសាលារៀន', number: '009', author: 'ដារ៉ា' }, DARA);
state.files.THEIRS = sent.findLast((m) => m.buf?.length > 5000 && m.caption.startsWith('ជញ្ជាំង')).buf;
env.dir.sql.exec("UPDATE reports SET file_id = 'THEIRS' WHERE id = 'dara-1'");
await openHistory();
ai.asked.length = 0;
await translateRow('ជណ្តើរ');
ok('a colleague\'s report', eq([await value('#title'), await value('#project'), await value('#author'), await value('#number')], ['Stairs', 'Sala School', 'Dara', '009']) && eq(ai.asked.flatMap((q) => q.texts), ['ជណ្តើរ']), JSON.stringify(ai.asked.flatMap((q) => q.texts)));
await tick(page, 'Site team');
await send();
await openHistory('#done-history');
ok('the copy belongs to whoever made it', await (await openRow('Stairs')).locator('.copied').isVisible() && await rowOf('Stairs').locator('.edit').isVisible() && await rowOf('Stairs').locator('.take-back').isVisible() && (await rowOf('Stairs').textContent()).includes('009'));
await page.click('#history-back');
await startAgain();
ok('the name of the user stays in Khmer', await value('#author') === 'សុខា' && await value('#project') === 'គម្រោងសាលារៀន', await value('#author'));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
