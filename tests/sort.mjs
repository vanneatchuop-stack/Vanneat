// Sorting the photos by the time they were taken
import { readFileSync } from 'node:fs';
import { ok, pdfReader, sent, summary } from './common.mjs';
import { drawn, openApp, readPdf } from './app.mjs';

const { page, browser, errors, close } = await openApp();

const dated = readFileSync('dated.jpg');
// A photo that was taken at another time
const at = (time) => {
  const data = Buffer.from(dated);
  data.write(time, data.indexOf('2025:03:09 07:05:00'), 'latin1');
  return { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: data };
};
const without = { name: 'plain.jpg', mimeType: 'image/jpeg', buffer: readFileSync('plain.jpg') }; // no time
const rows = () => page.evaluate(() => [...document.querySelectorAll('#photos > li')].map((row) => (row.photo ? '' : '#') + row.querySelector('textarea').value).join(' '));
const message = () => page.textContent('#status');
const button = page.locator('#by-time');
const add = async (letters, ...files) => {
  const before = await page.locator('.thumb').count();
  await page.setInputFiles('#picker', files);
  await page.waitForFunction((n) => document.querySelectorAll('.thumb').length === n && !document.querySelector('#submit').disabled, before + files.length);
  for (const [i, letter] of [...letters].entries()) await page.locator('#photos .words textarea').nth(before + i).fill(letter);
};
const clear = async () => { await page.click('#select'); await page.click('#several-all'); await page.click('#several-remove'); };

await add('a', at('2026:12:28 16:30:00'));
ok('one photo needs no sorting', !(await button.isVisible()));
await add('bcd', at('2026:12:28 08:05:40'), at('2026:12:28 11:20:00'), at('2026:12:28 08:05:12'));
ok('photos that are not in the order of time can be sorted', (await button.isVisible()) && (await button.getAttribute('aria-label')) === 'Sort by the time they were taken');
await button.click();
ok('the earliest first, also within a minute', (await rows()) === 'd b c a' && (await message()) === 'The photos are in the order they were taken.', `${await rows()} | ${await message()}`);
ok('then there is nothing to sort', !(await button.isVisible()));
await page.click('#undo');
ok('undone', (await rows()) === 'a b c d' && (await button.isVisible()), await rows());

// ---- Photos without a time ----
await add('ef', without, at('2026:12:27 17:00:00'));
await button.click();
ok('one without a time keeps its place', (await rows()) === 'f d b c e a' && (await message()).endsWith(' 1 photo has no time and kept its place.'), `${await rows()} | ${await message()}`);
await clear();
await add('ab', without, without);
ok('without any times there is no button', !(await button.isVisible()));
await clear();

// ---- Headings, and before and after ----
await add('abcdef', ...['16:00:00', '09:00:00', '15:00:00', '10:00:00', '14:00:00', '08:00:00'].map((time) => at(`2026:12:28 ${time}`)));
await page.locator('#photos .title').nth(3).click();
await page.keyboard.insertText('Roof');
await button.click();
ok('each heading keeps its photos', (await rows()) === 'b c a #Roof f d e', await rows());
await clear();
await add('abcd', at('2026:12:01 07:00:00'), at('2026:12:28 12:00:00'), at('2026:12:28 13:00:00'), at('2026:12:28 09:00:00'));
await page.locator('#photos .join').first().click();
ok('a pair', (await page.locator('#photos .before textarea').inputValue()) === 'a' && (await page.locator('#photos .after textarea').inputValue()) === 'b');
await button.click();
ok('it stays together, by the time of the later photo', (await rows()) === 'd a b c' && (await page.locator('#photos .before textarea').inputValue()) === 'a', await rows());
await page.click('#undo');
ok('and is still one after Undo', (await rows()) === 'a b c d' && (await page.locator('#photos .after textarea').inputValue()) === 'b', await rows());
await button.click();

// ---- Kept, and in the report ----
await page.fill('#title', 'Sorted');
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
ok('the phone has kept the order', (await rows()) === 'd a b c' && !(await button.isVisible()), await rows());
await page.click('#submit');
await drawn(page);
await page.click('#send');
await page.waitForSelector('#done:visible');
const words = (await readPdf(await pdfReader(browser), sent.findLast((m) => m.method === 'sendDocument').buf)).flat().map(({ text }) => text);
ok('the report has them in this order', words.filter((text) => /^[a-d]$/.test(text)).join(' ') === 'd a b c', words.join(' | '));
ok('with the time in hours and minutes', words.some((text) => text.endsWith('28/12/2026 09:00')) && !words.some((text) => /\d\d:\d\d:\d\d/.test(text)), words.join(' | '));
await page.click('#again');
await page.click('#open-history');
await page.locator('#reports summary').first().click();
await page.locator('#reports .copy').first().click();
await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
ok('opened again, they are still sorted', (await rows()) === 'd a b c' && !(await button.isVisible()), await rows());
await page.locator('#photos .handle').last().press('ArrowUp');
ok('moved by hand, they can be sorted again', (await rows()) === 'd c a b' && (await button.isVisible()), await rows());
await page.check('[value=km]');
await button.click();
ok('also in Khmer', (await rows()) === 'd a b c' && (await message()) === 'បានតម្រៀបរូបថតតាមពេលវេលាថតហើយ។', `${await rows()} | ${await message()}`);
ok('no errors', !errors.length, errors.join());
await close();
summary();
