// The plan with photo numbers stays with its project and with its report: saved projects, sent reports that are opened
// again, several in one, an earlier photo, unfinished reports and an English copy.
import { ai, env, ok, pdfReader, sent, state, summary } from './common.mjs';
import { drawn, openApp, planPage, pointsIn } from './app.mjs';
import { joinReports } from './project/app/client/join.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => a?.length === b?.length && a.every((spot, i) => spot.every((value, n) => Math.abs(value - b[i][n]) < 0.004));
const [OWNER, DARA] = [42, 7000000001];

// ---- What several reports in one keep ----
const file = (...bytes) => Uint8Array.from(bytes).buffer;
const report = (date, plan, ...spots) => ({ date, title: date, project: 'Tower', location: '', overview: '', headings: [], photos: spots.map((spot) => ({ caption: '', spot })), plan });
const join = (...reports) => joinReports(reports, { title: 'Weekly', day: String });
const spotsOf = ({ photos }) => photos.map(({ spot }) => spot ?? null);
let one = join(report('2026-12-22', file(1, 2, 3), [0.1, 0.2], undefined), report('2026-12-23', file(1, 2, 3), [0.3, 0.4]));
ok('on the same plan all numbers stay', one.plan.byteLength === 3 && eq(spotsOf(one), [[0.1, 0.2], null, [0.3, 0.4]]), JSON.stringify(spotsOf(one)));
const latest = file(1, 2, 4);
one = join(report('2026-12-23', latest, [0.3, 0.4]), report('2026-12-22', file(1, 2, 3), [0.1, 0.2]), report('2026-12-24', undefined, undefined));
ok('of several plans the latest one counts', one.plan === latest && eq(spotsOf(one), [null, [0.3, 0.4], null]), JSON.stringify(spotsOf(one)));
one = join(report('2026-12-22', undefined, undefined), report('2026-12-23', undefined, undefined));
ok('or there is none', one.plan === undefined && eq(spotsOf(one), [null, null]));

// ---- A saved project ----
const app = await openApp(); // also makes 42 the owner
const { page, browser, errors, close } = app;
state.members = { '-100': { [OWNER]: 'member', [DARA]: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.addMember(DARA, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');
await env.dir.saveProject(OWNER, true, { name: 'School', location: '', groups: [], logos: [] });
await page.reload();
await page.waitForSelector('#groups label');
const reader = await pdfReader(browser);
const lastPdf = () => sent.findLast((m) => m.method === 'sendDocument').buf;
const tools = (page) => ({
  ...planPage(page),
  text: (query) => page.textContent(query),
  add: async (...files) => {
    const before = await page.locator('.thumb').count();
    await page.setInputFiles('#picker', files);
    await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
  },
  send: async () => {
    await page.click('#submit');
    await drawn(page);
    await page.click('#send');
    await page.waitForSelector('#done:visible');
  },
  openList: async () => {
    await page.click('#open-projects');
    await page.waitForFunction(() => document.querySelectorAll('#project-list li').length && !document.querySelector('#projects').inert);
  },
  use: async (name) => {
    await page.locator('#project-list .use', { hasText: name }).click();
    await page.waitForSelector('#form:visible');
  },
});
const mine = tools(page);
const note = () => mine.text('#plan-note');
const startAgain = async () => { await page.click('#again'); await page.waitForSelector('#form:visible'); };
await page.fill('#title', 'Level 3');
await page.fill('#project', 'Riverside Tower');
await page.setInputFiles('#plan-file', 'plan.png');
await page.waitForSelector('#open-plan:visible');
await mine.add('wide.jpg', 'tall.jpg');
await mine.open();
await mine.tap(0.3, 0.6);
await mine.tap(0.7, 0.4);
await page.click('#plan-done');
const { plan: size, spots } = await mine.kept();
await mine.openList();
await page.click('#save-project');
await page.waitForFunction(() => document.querySelector('#projects-status').textContent.includes('is saved'));
await page.click('#projects-back');
await mine.send();
ok('a report with two numbers', near((await pointsIn(reader, lastPdf())).map(({ spot }) => spot), spots), JSON.stringify(spots));
await startAgain();
ok('the next report has the plan, without the numbers', await page.isVisible('#open-plan') && (await note()).startsWith('Add photos first') && eq(await mine.kept(), { plan: size, spots: [] }));

const other = await openApp({ id: DARA, name: 'Dara' });
const phone = tools(other.page);
await phone.openList();
await phone.use('Riverside Tower');
ok('a colleague gets the plan with the project', eq(await phone.kept(), { plan: size, spots: [] }) && await other.page.isVisible('#open-plan') && (await phone.text('#status')).includes('plan'), await phone.text('#status'));
await phone.add('plain.jpg');
await phone.open();
await phone.tap(0.5, 0.5);
await other.page.click('#plan-done');
await phone.openList();
await phone.use('Riverside Tower');
ok('chosen again: the numbers stay', (await phone.kept()).spots[0] !== null && await phone.text('#plan-note') === '1 of 1 photos on the plan');
await phone.openList();
await phone.use('School');
ok('another project has another plan, or none', eq(await phone.kept(), { plan: 0, spots: [null] }) && await other.page.isVisible('#add-plan') && await other.page.isHidden('#place-photos'));
await other.page.setInputFiles('#plan-file', 'tall.jpg');
await other.page.waitForSelector('#plan[open]');
await phone.tap(0.5, 0.5);
await other.page.click('#plan-done');
const own = await phone.kept();
await phone.openList();
await phone.use('School');
ok('a plan that is not saved with the project stays, too', eq(await phone.kept(), own) && own.plan > 0 && own.spots[0] !== null, JSON.stringify(own));
await phone.openList();
await phone.use('Riverside Tower');
ok('back to the first one', eq(await phone.kept(), { plan: size, spots: [null] }));
await other.page.fill('#project', 'Something else');
ok('a name that is typed changes nothing', (await phone.kept()).plan === size);
await mine.openList();
await mine.use('Riverside Tower');
await page.click('#open-plan');
await page.waitForSelector('#plan[open]');
await page.click('#plan-remove');
await page.waitForFunction(() => !document.querySelector('#plan').open);
await mine.openList();
await page.click('#save-project');
await page.waitForFunction(() => document.querySelector('#projects-status').textContent.includes('is saved'));
await page.click('#projects-back');
await phone.openList();
await phone.use('Riverside Tower');
ok('saved without the plan, it has none', eq(await phone.kept(), { plan: 0, spots: [null] }));
ok('no page errors there', !other.errors.length, other.errors.join());
await other.close();

// ---- A sent report, opened again ----
const openHistory = async () => {
  await page.click(await page.isVisible('#done') ? '#done-history' : '#open-history');
  await page.waitForFunction(() => document.querySelectorAll('#reports li').length && !document.querySelector('#history').inert);
};
const fromHistory = async (title, button) => {
  await openHistory();
  await page.locator('#reports li', { hasText: title }).first().locator('summary').click();
  await page.locator('#reports li', { hasText: title }).first().locator(button).click();
  await page.waitForSelector('#form:visible');
};
await fromHistory('Level 3', '.edit');
ok('it has its plan and its numbers', eq(await mine.kept(), { plan: size, spots }) && await note() === '2 of 2 photos on the plan', JSON.stringify(await mine.kept()));
await mine.open();
await page.locator('#plan-photos label').nth(1).click();
await mine.tap(0.2, 0.2);
await page.click('#plan-done');
const moved = (await mine.kept()).spots;
await mine.send();
ok('and can be corrected', eq(moved[0], spots[0]) && near((await pointsIn(reader, lastPdf())).map(({ spot }) => spot), [moved[1], moved[0]]), JSON.stringify(moved));
await fromHistory('Level 3', '.copy');
ok('a new report made from it, too', eq(await mine.kept(), { plan: size, spots: moved }) && await page.inputValue('#number') === '002', await page.inputValue('#number'));
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForFunction(() => !document.querySelector('.thumb') && !document.querySelector('#form').hidden);
ok('a new report on the same plan', eq(await mine.kept(), { plan: size, spots: [] }));
await page.click('#open-drafts');
await page.locator('#draft-list .use', { hasText: 'Level 3' }).click();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#form').hidden);
ok('an unfinished one has its numbers', eq(await mine.kept(), { plan: size, spots: moved }));

// The same project without a plan, and another one
await page.fill('#title', 'No plan');
await mine.open();
await page.click('#plan-remove');
await page.waitForFunction(() => !document.querySelector('#plan').open);
await mine.send();
await startAgain();
await page.fill('#project', 'School');
await page.setInputFiles('#plan-file', 'tall.jpg');
await page.waitForSelector('#open-plan:visible');
await mine.add('plain.jpg');
await mine.open();
await mine.tap(0.4, 0.4);
await page.click('#plan-done');
const school = await mine.kept();
await page.fill('#title', 'Classroom');
await mine.send();
await fromHistory('No plan', '.edit');
ok('a report of another project, without a plan', eq(await mine.kept(), { plan: 0, spots: [null, null] }), JSON.stringify(await mine.kept()));
await fromHistory('Classroom', '.edit');
ok('and one with its own', eq(await mine.kept(), school) && school.plan !== size, JSON.stringify(school));

// ---- Several in one, and an earlier photo ----
await openHistory();
await page.click('#join');
for (const title of ['Level 3', 'No plan']) await page.locator('#reports li', { hasText: title }).locator('.tick-off').click();
await page.click('#make-one');
await page.waitForSelector('#form:visible');
const together = (await mine.kept());
ok('two reports in one', together.plan === size && eq([...together.spots].sort(), [...moved, null, null].sort()) && await note() === '2 of 4 photos on the plan', JSON.stringify(together));
const first = together.spots.findIndex(Boolean);
await page.locator('.thumb').nth(first).click();
await page.click('#earlier-open');
await page.locator('#earlier-reports .use', { hasText: 'Level 3' }).click();
await page.locator('#earlier-photos button').first().click();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 5);
const withBefore = (await mine.kept()).spots;
ok('an earlier “before” photo stands where the “after” is', eq(withBefore.slice(first, first + 2), [together.spots[first], together.spots[first]]) && withBefore.length === 5, JSON.stringify(withBefore));

// ---- An English copy ----
await page.click('#open-drafts');
await page.click('#new-draft');
await page.waitForFunction(() => !document.querySelector('.thumb') && !document.querySelector('#form').hidden);
await page.check('[value=km]');
await page.fill('#title', 'ជាន់ទី ៣');
await mine.add('wide.jpg', 'plain.jpg');
await page.click('#place-photos');
await page.waitForSelector('#plan[open]');
await mine.tap(0.25, 0.5);
await page.click('#plan-done');
const khmer = await mine.kept();
await mine.send();
ai.english = ({ texts }) => JSON.stringify(texts.map(() => 'Level 3'));
await page.click('#english');
await page.waitForSelector('#form:visible');
ok('it has the plan and the numbers', khmer.plan === size && eq(await mine.kept(), khmer), JSON.stringify(await mine.kept()));
await mine.send();
ok('also in the PDF', near((await pointsIn(reader, lastPdf())).map(({ spot }) => spot), [khmer.spots[0]]));
await startAgain();
ok('afterwards the plan is there, for the next report', eq(await mine.kept(), { plan: size, spots: [] }));

ok('no page errors', !errors.length, errors.join());
summary();
await close();
