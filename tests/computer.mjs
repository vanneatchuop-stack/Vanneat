// The app on a computer: three columns, files dropped with the mouse or pasted, keys, and the full screen
import { readFileSync } from 'node:fs';
import { env, ok, state, summary } from './common.mjs';
import { openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
state.folded = true; // the parts of the form are as someone finds them who opens the app for the first time
const { page, errors, close } = await openApp({ width: 1440, height: 900, mouse: true });

// ---- The page ----
const open = () => page.evaluate(() => ['facts', 'more'].map((id) => document.getElementById(id).open).join());
const columns = () => page.evaluate(() => ['#facts', '.photos', '.rest'].map((part) => Math.round(document.querySelector(part).getBoundingClientRect().left)));
const [left, middle, right] = await columns();
ok('three columns, with all parts open', left < middle && middle < right && (await open()) === 'true,true', [left, middle, right].join());
await page.setViewportSize({ width: 1024, height: 700 });
await page.waitForTimeout(50);
const [first, , third] = await columns();
ok('two on a smaller window, with closed parts', first === third && (await open()) === 'false,false', `${await columns()} ${await open()}`);
await page.locator('#facts summary').click();
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(50);
ok('someone who has opened one finds them that way', (await open()) === 'true,false', await open());
ok('the words are about a computer', (await page.textContent('#hint')).includes('or drop them here') && !(await page.evaluate(() => document.querySelector('#form').innerText)).includes('phone'));
ok('icons say what they do', await page.evaluate(() => [...document.querySelectorAll('#form button')].filter((button) => !button.textContent.trim()).every((button) => button.title && button.getAttribute('aria-label') === button.title)));

// ---- Files dropped with the mouse, or pasted ----
const FILES = Object.fromEntries(['wide.jpg', 'tall.jpg', 'plan.png'].map((name) => [name, readFileSync(name).toString('base64')]));
FILES['words.txt'] = Buffer.from('no picture').toString('base64');
// Lets an event come with these files. Returns whether the browser keeps its hands off them, and whether the page says that they can be dropped.
const give = (event, names, target = 'body', text) => page.evaluate(([event, files, target, text]) => {
  const data = new DataTransfer();
  for (const [name, content] of files) data.items.add(new File([Uint8Array.from(atob(content), (c) => c.charCodeAt(0))], name, { type: { jpg: 'image/jpeg', png: 'image/png' }[name.split('.')[1]] ?? 'text/plain' }));
  if (text) data.setData('text/plain', text);
  const options = { bubbles: true, cancelable: true };
  const made = event === 'paste' ? new ClipboardEvent(event, { ...options, clipboardData: data }) : new DragEvent(event, { ...options, dataTransfer: data });
  const isOurs = !document.querySelector(target).dispatchEvent(made);
  return [isOurs, !document.querySelector('#drop-here').hidden];
}, [event, names.map((name) => [name, FILES[name]]), target, text]);
const photos = async (n) => { await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, n); return true; };
ok('the page shows that files can be dropped', eq(await give('dragover', ['wide.jpg']), [true, true]));
await page.waitForTimeout(600);
ok('until they are taken away again', !(await page.locator('#drop-here').isVisible()));
await give('dragover', ['wide.jpg']);
ok('two photos dropped', eq(await give('drop', ['wide.jpg', 'tall.jpg']), [true, false]) && (await photos(2)));
ok('one pasted', eq(await give('paste', ['wide.jpg']), [true, false]) && (await photos(3)));
ok('copied words with a picture of them are only words', eq(await give('paste', ['wide.jpg'], '#title', 'Words'), [false, false]) && (await photos(3)));
await give('drop', ['words.txt']);
await page.waitForSelector('#status.error');
ok('something else is refused', (await page.textContent('#status')).startsWith('One photo could not be opened') && (await photos(3)), await page.textContent('#status'));
await page.locator('#more summary').click();
await give('drop', ['plan.png'], '#plan-row');
await page.waitForSelector('#plan[open]');
ok('the plan, dropped on its row', (await photos(3)));
ok('nothing is taken while a window is open, and the browser does not open the file either', eq(await give('dragover', ['wide.jpg']), [true, false]) && eq(await give('drop', ['wide.jpg']), [true, false]) && (await photos(3)));
await page.click('#plan-done');
await page.waitForFunction(() => !document.querySelector('dialog[open]'));

// ---- Keys ----
await page.locator('.thumb').nth(0).click();
const number = async () => Number(/\d+/.exec(await page.textContent('#sheet-title')));
ok('the first photo', (await number()) === 1, await page.textContent('#sheet-title'));
await page.locator('#sheet').press('ArrowRight');
await page.keyboard.press('ArrowRight');
ok('the arrows show the next ones', (await number()) === 3, await number());
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowLeft');
ok('up to the last one, and back', (await number()) === 2, await number());
await page.locator('#sheet-caption').fill('ab');
await page.keyboard.press('ArrowLeft');
ok('but not while someone writes', (await number()) === 2 && (await page.inputValue('#sheet-caption')) === 'ab');
await page.keyboard.press('Escape');
ok('Escape closes the photo', !(await page.locator('#sheet').isVisible()) && (await page.locator('#form').isVisible()));
await page.click('#open-members');
await page.waitForFunction(() => !document.querySelector('#members').inert);
await page.keyboard.press('Escape');
ok('and leaves a page', (await page.locator('#form').isVisible()) && !(await page.locator('#members').isVisible()));

// ---- The full screen ----
const full = () => page.evaluate(() => [window.Telegram.WebApp.isFullscreen, document.querySelector('#full-screen').title, localStorage.getItem('full-screen')]);
ok('from the start a small window', eq(await full(), [false, 'Full screen', null]), JSON.stringify(await full()));
await page.click('#full-screen');
ok('the whole screen', eq(await full(), [true, 'Small window', 'yes']), JSON.stringify(await full()));
await page.waitForTimeout(600); // until the report is kept
await page.reload();
await photos(3);
ok('and the next time from the start', eq(await full(), [true, 'Small window', 'yes']), JSON.stringify(await full()));
await page.click('#full-screen');
await page.waitForTimeout(500);
ok('small again', eq(await full(), [false, 'Full screen', 'no']), JSON.stringify(await full()));
await page.reload();
await photos(3);
ok('and it stays small', (await full())[0] === false);
await page.evaluate(() => window.events_.fullscreenFailed({ error: 'UNSUPPORTED' }));
ok('no button where Telegram cannot do it', !(await page.locator('#full-screen').isVisible()));

ok('no errors', !errors.length, errors.join());
await close();
summary();
