// The names of the saved projects below the box for the project, and the numbers of photos for each paper.
import { hook, ok, sent, state, summary, ticked } from './common.mjs';
import { openApp } from './app.mjs';
import { fitting } from './project/app/client/names.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- Which names fit ----

const all = ['Riverside Tower', 'Kampot Bridge', 'Tower River', 'អគារ មាត់ទន្លេ', 'School A', 'School B', 'School C', 'School D', 'School E'].map((name, id) => ({ id, name }));
for (const [typed, wanted] of [
  ['', ['Riverside Tower', 'Kampot Bridge', 'Tower River', 'អគារ មាត់ទន្លេ']],
  ['riv', ['Riverside Tower', 'Tower River']], ['TOWER', ['Tower River', 'Riverside Tower']], ['  river   side', ['Riverside Tower']], ['river  tower', ['Riverside Tower', 'Tower River']],
  ['Riverside Twr', ['Riverside Tower']], ['Riversid Towr', ['Riverside Tower']], ['Rivreside', ['Riverside Tower']], ['Riverside Tower 2', ['Riverside Tower']], ['Kampt', ['Kampot Bridge']],
  ['អគារ', ['អគារ មាត់ទន្លេ']], ['ទន្លេ', ['អគារ មាត់ទន្លេ']], ['អគារ\u200b មាត់', ['អគារ មាត់ទន្លេ']], ['school', ['School A', 'School B', 'School C', 'School D']], ['School E', ['School E', 'School A', 'School B', 'School C']],
  ['xyz', []], ['Hospital', []], ['Kampong Cham', []],
]) { const got = fitting(typed, all).map(({ name }) => name); ok(`what fits “${typed}”`, eq(got, wanted), JSON.stringify(got)); }

// ---- On a phone ----

const phone = await openApp();
const { page } = phone;
state.members = { '-100': { 42: 'member' } };
await hook({ my_chat_member: { chat: { id: -100, title: 'Site team', type: 'supergroup' }, from: { id: 42 }, new_chat_member: { status: 'member' } } });
await page.reload();
await page.waitForSelector('#groups label');
const names = () => page.locator('#names li .name').allTextContents();
const isOpen = () => page.locator('#names').isVisible();
await page.click('#project');
ok('no list as long as nothing is saved', !(await isOpen()));
await page.evaluate(() => document.activeElement.blur());

const saveProject = async (name, location, { logo, plan } = {}) => {
  await page.fill('#project', name);
  await page.evaluate(() => document.activeElement.blur());
  await page.fill('#location', location);
  if (logo) { await page.setInputFiles('#logo-file', logo); await page.waitForSelector('#logos .logo'); }
  if (plan) { await page.setInputFiles('#plan-file', plan); await page.waitForSelector('#open-plan:visible'); }
  await page.click('#open-projects');
  await page.waitForFunction(() => !document.querySelector('#projects').inert && !document.querySelector('#save-project').hidden);
  await page.click('#save-project');
  await page.waitForFunction(() => /saved/.test(document.querySelector('#projects-status').textContent));
  await page.click('#projects-back');
};
await saveProject('Kampot Bridge', 'Kampot');
await page.locator('#groups label').first().click();
await saveProject('Riverside Tower', 'Street 12', { logo: 'logo.png', plan: 'plan.png' });

const value = (id) => page.inputValue(`#${id}`);
const report = async () => [await value('project'), await value('location'), await page.locator('#logos .logo').count(), await page.locator('#open-plan').isVisible(), await ticked(page)];
await page.click('#project');
ok('the name that is there already is not in the list', eq(await names(), ['Kampot Bridge']));
await page.fill('#project', '');
ok('an empty box shows the saved ones, with their places', eq(await names(), ['Kampot Bridge', 'Riverside Tower']) && await page.locator('#names .about').first().textContent() === 'Kampot');
await page.fill('#project', 'riversid twr');
ok('it is found with a slip', eq(await names(), ['Riverside Tower']));
await page.fill('#project', 'Hotel');
ok('another name is a new project', !(await isOpen()) && await value('project') === 'Hotel');
await page.fill('#project', 'Kam');
const place = await page.evaluate(() => {
  const [list, box] = ['#names', '#project'].map((query) => document.querySelector(query).getBoundingClientRect());
  return { below: list.top - box.bottom, inside: list.left >= 0 && list.right <= innerWidth && list.bottom <= innerHeight, row: document.querySelector('#names li').offsetHeight, top: document.elementFromPoint(list.left + 40, list.top + 20).closest('#names') !== null };
});
ok('the list is right below the box, on top of the rest, and easy to hit', place.below > 0 && place.below < 24 && place.inside && place.row >= 44 && place.top, JSON.stringify(place));
await page.locator('#names li').first().tap();
await page.waitForFunction(() => /Check the name/.test(document.querySelector('#status').textContent));
ok('a tap fills in the whole project', eq(await report(), ['Kampot Bridge', 'Kampot', 0, false, []]), JSON.stringify(await report()));
ok('the list and the keyboard are gone', !(await isOpen()) && await page.evaluate(() => document.activeElement.id !== 'project'));
await page.fill('#project', 'river');
await page.locator('#names li').first().tap();
await page.waitForFunction(() => /Check the name/.test(document.querySelector('#status').textContent) && !document.querySelector('#form').inert);
ok('and another one its own', eq(await report(), ['Riverside Tower', 'Street 12', 1, true, ['Site team']]), JSON.stringify(await report()));

// Photos on a plan keep their places if it is the same project again.
await page.setInputFiles('#picker', ['dated.jpg', 'west.jpg']);
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 2 && !document.querySelector('#submit').disabled);
await page.click('#place-photos');
await page.waitForSelector('#plan[open]');
const plan = await page.locator('#plan-image').boundingBox();
await page.touchscreen.tap(plan.x + plan.width / 2, plan.y + plan.height / 2);
await page.evaluate(() => document.querySelector('#plan').close());
const placed = () => page.textContent('#plan-note');
const once = await placed();
await page.fill('#project', 'riverside');
await page.locator('#names li').first().tap();
await page.waitForFunction(() => /Check the name/.test(document.querySelector('#status').textContent) && !document.querySelector('#form').inert);
ok('the same project again keeps the spots on the plan', /^1 /.test(once) && await placed() === once, `${once} / ${await placed()}`);

// Without a connection
await page.context().setOffline(true);
await page.fill('#project', 'kam');
await page.locator('#names li').first().tap();
await page.waitForFunction(() => /Only the name/.test(document.querySelector('#status').textContent));
ok('without a connection it is at least the name', await value('project') === 'Kampot Bridge' && !(await page.evaluate(() => document.querySelector('#form').inert)) && await page.locator('#status').evaluate((el) => el.classList.contains('error')));
await page.context().setOffline(false);

// Removed from the saved ones
await page.click('#open-projects');
await page.waitForFunction(() => document.querySelectorAll('#project-list li').length === 2 && !document.querySelector('#projects').inert);
await page.locator('#project-list li', { hasText: 'Kampot' }).locator('.remove').click();
await page.waitForFunction(() => document.querySelectorAll('#project-list li').length === 1 && !document.querySelector('#projects').inert);
await page.click('#projects-back');
await page.fill('#project', '');
await page.click('#project');
ok('a removed project is not in the list any more', eq(await names(), ['Riverside Tower']));
await page.evaluate(() => document.activeElement.blur());
ok('the list goes with the focus', !(await isOpen()));

// ---- The numbers of photos for each paper ----

const numbers = () => page.locator('#per-page label:visible').allTextContents();
const chosen = () => page.locator('#per-page :checked').inputValue();
const paper = (name) => page.check(`#paper [value="${name}"]`);
await paper('landscape');
ok('on wide paper', eq(await numbers(), ['2', '4', '6', '8', '12']) && await chosen() === '6', `${await numbers()}`);
await paper('portrait');
ok('on upright paper', eq(await numbers(), ['2', '3', '4', '6', '8', '9', '12']) && await chosen() === '6', `${await numbers()}`);
await page.check('#per-page [value="3"]');
await paper('landscape');
ok('three become four on wide paper', await chosen() === '4' && eq(await numbers(), ['2', '4', '6', '8', '12']));
await paper('portrait');
ok('and stay four', await chosen() === '4');
const places = (name) => page.locator(`#paper label:has([value="${name}"]) .places`).evaluate((path) => (path.getAttribute('d').match(/M/g) ?? []).length);
await page.check('#per-page [value="9"]');
await paper('landscape');
ok('nine become twelve on wide paper', await chosen() === '12' && eq(await numbers(), ['2', '4', '6', '8', '12']));
await paper('portrait');
await page.check('#per-page [value="9"]');
ok('the symbols show nine, and twelve on wide paper', await places('portrait') === 9 && await places('landscape') === 12);
await page.check('#per-page [value="12"]');
ok('the symbols show twelve', await places('portrait') === 12 && await places('landscape') === 12);
await page.check('#per-page [value="3"]');
ok('the other paper shows what it would be', await places('portrait') === 3 && await places('landscape') === 4);

// An older report can have a number that is not there any more. It stays for as long as nothing else is chosen.
await page.waitForTimeout(550);
await page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open('site-report');
  request.onsuccess = () => {
    const store = request.result.transaction('draft', 'readwrite').objectStore('draft');
    const get = store.get('current');
    get.onsuccess = () => { store.put({ ...get.result, perPage: '9', paper: 'landscape' }, 'current').onsuccess = () => { request.result.close(); resolve(); }; };
  };
}));
await page.reload();
await page.waitForSelector('#groups label');
ok('nine on wide paper stay in an older report', await chosen() === '9' && eq(await numbers(), ['2', '4', '6', '8', '9', '12']) && await places('portrait') === 9 && await places('landscape') === 9, `${await numbers()}`);
await page.check('#per-page [value="6"]');
ok('until another number is chosen', eq(await numbers(), ['2', '4', '6', '8', '12']));

// ---- With a keyboard on a computer ----

const computer = await openApp({ width: 1440, height: 900, mouse: true });
const desk = computer.page;
await desk.waitForSelector('#groups label');
await desk.click('#project');
await desk.keyboard.type('tow');
const marked = () => desk.locator('#names [aria-selected="true"] .name').allTextContents();
ok('nothing is marked at first', eq(await marked(), []));
await desk.keyboard.press('ArrowDown');
ok('the arrows mark a name', eq(await marked(), ['Riverside Tower']) && await desk.getAttribute('#project', 'aria-activedescendant') === 'names-0');
await desk.keyboard.press('Escape');
ok('Escape closes the list only', !(await desk.locator('#names').isVisible()) && await desk.inputValue('#project') === 'tow' && await desk.locator('#form').isVisible());
await desk.keyboard.type('e');
await desk.keyboard.press('ArrowUp');
await desk.keyboard.press('Enter');
await desk.waitForFunction(() => /Check the name/.test(document.querySelector('#status').textContent));
ok('Enter takes the marked one', await desk.inputValue('#project') === 'Riverside Tower' && await desk.inputValue('#location') === 'Street 12');
await desk.click('#project');
await desk.keyboard.press('ControlOrMeta+a');
await desk.keyboard.type('Tower Riv');
await desk.keyboard.press('Enter');
ok('without a mark, Enter keeps what was typed', await desk.inputValue('#project') === 'Tower Riv' && !(await desk.locator('#names').isVisible()));

ok('nothing went to Telegram for this', !sent.some(({ method }) => method === 'sendDocument'));
ok('no errors', !phone.errors.length && !computer.errors.length, [...phone.errors, ...computer.errors].join());
await phone.close();
await computer.close();
summary();
