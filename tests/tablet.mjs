// The app on a tablet: Telegram opens it in a window as small as a phone, and it asks for the full screen by itself
import { ok, summary } from './common.mjs';
import { openApp } from './app.mjs';

const SMALL = { width: 390, height: 614 }; // Telegram's window on an iPad
const FULL = { width: 820, height: 1180 };
const BUTTONS = 84; // Telegram's own buttons and the clock, over the page
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Telegram makes the window larger when the app asks for it, and says how much of the page its buttons take.
async function tablet(options = {}) {
  const app = await openApp({ ...SMALL, screen: FULL, ...options });
  const device = await app.page.context().newCDPSession(app.page); // Playwright's own way would make the whole screen small
  app.window = () => app.page.evaluate(() => [window.Telegram.WebApp.isFullscreen, localStorage.getItem('full-screen')]);
  app.fit = async () => {
    const isFull = (await app.window())[0];
    await device.send('Emulation.setDeviceMetricsOverride', { ...(isFull ? FULL : SMALL), deviceScaleFactor: 2, mobile: true, screenWidth: FULL.width, screenHeight: FULL.height });
    await app.page.evaluate((top) => document.documentElement.style.setProperty('--tg-content-safe-area-inset-top', `${top}px`), isFull ? BUTTONS : 0);
    await app.page.waitForTimeout(100);
  };
  return app;
}

const { page, errors, close, window: state, fit } = await tablet();
ok('the full screen at once, without a tap', eq(await state(), [true, 'yes']), JSON.stringify(await state()));
await page.fill('#title', 'Rebar at column C4 on the second floor, beside the stairs and the lift, before the concrete comes');
const height = () => page.locator('#title').evaluate((el) => [el.clientHeight, el.scrollHeight]);
const low = await height();
await fit();
const [is, needs] = await height();
ok('the title keeps all its lines in the new width', is >= needs && low[0] >= low[1], `${low} ${is} ${needs}`);
const place = (selector) => page.locator(selector).evaluate((el) => { const { left, right, top } = el.getBoundingClientRect(); return { left, right, top }; });
const [title, photos, head] = [await place('#title'), await place('.photos'), await place('#form > header')];
ok('the photos are beside the details', photos.left > title.right && photos.right > FULL.width - 40, JSON.stringify([title, photos]));
ok('nothing is under the buttons of Telegram', head.top >= BUTTONS, head.top);
ok('it says tablet, not phone', (await page.locator('footer p').textContent()) === 'Saved on this tablet', await page.locator('footer p').textContent());
await page.check('[value=km]');
ok('also in Khmer', (await page.locator('footer p').textContent()).includes('ថេប្លេត'));
await page.check('[value=en]');

// ---- What is scrolled up ----
await page.evaluate(() => scrollTo(0, 200));
const seen = await page.evaluate(() => { const { height: tall, position } = getComputedStyle(document.body, '::before'); return [parseFloat(tall), position, document.elementFromPoint(100, 130) !== null]; });
ok('a strip behind the buttons hides what is scrolled up', eq(seen, [BUTTONS, 'fixed', true]), JSON.stringify(seen));
await page.evaluate(() => scrollTo(0, 0));

// ---- The small window, for someone who wants it ----
ok('the button makes it small', (await page.locator('#full-screen').isVisible()) && (await page.locator('#full-screen').getAttribute('title')) === 'Small window');
await page.click('#full-screen');
await page.waitForTimeout(500);
ok('small now', eq(await state(), [false, 'no']), JSON.stringify(await state()));
await fit();
await page.reload();
await page.waitForSelector('#form:visible');
ok('and it stays small the next time', eq(await state(), [false, 'no']), JSON.stringify(await state()));
await page.click('#full-screen');
ok('until the button is used again', eq(await state(), [true, 'yes']), JSON.stringify(await state()));
await page.reload();
await page.waitForSelector('#form:visible');
ok('and then it is full again', (await state())[0] === true);
ok('no errors', !errors.length, errors.join());
await close();

// ---- Others ----
const sideways = await openApp({ width: 390, height: 614, screen: { width: 1180, height: 820 } });
ok('a tablet held sideways too', await sideways.page.evaluate(() => window.Telegram.WebApp.isFullscreen));
await sideways.close();
const old = await tablet({ version: 7 });
ok('an older Telegram is not asked', !(await old.window())[0] && !(await old.page.locator('#full-screen').isVisible()) && !old.errors.length, old.errors.join());
await old.close();
const phone = await openApp();
ok('a phone keeps its window', await phone.page.evaluate(() => !window.Telegram.WebApp.isFullscreen && document.querySelector('#full-screen').hidden));
ok('and is called a phone', (await phone.page.locator('footer p').textContent()) === 'Saved on this phone');
await phone.close();
summary();
