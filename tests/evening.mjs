// The list of new reports that the owner gets each day
import { call, env, hook, keptBy, login, makeEnv, ok, pack, sent, state, summary } from './common.mjs';
import { openApp } from './app.mjs';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [OWNER, DARA] = [42, 7000000001];
const [HOUR, DAY] = [3600e3, 86400e3];
const TEAM = '-1001234567890'; // a large group, with addresses for its messages
const hourOf = (at) => new Date(at).toISOString().slice(11, 16);

// ---- When it comes ----
const started = async (kept) => { state.alarm = undefined; makeEnv(kept); await new Promise((resolve) => setTimeout(resolve, 20)); };
await started({});
ok('from the start it is planned for 18:00 in Cambodia', hourOf(state.alarm) === '11:00' && state.alarm > Date.now() && state.alarm - Date.now() <= DAY, new Date(state.alarm).toISOString());
await started({ evening: null });
ok('and not when it is switched off', state.alarm === undefined);

const app = await openApp({ zone: 'Asia/Phnom_Penh' }); // also makes 42 the owner
const { page, errors, close } = app;
const [me, asDara] = [login(OWNER), login(DARA, 'Dara')];
await env.dir.addMember(DARA, null);
const post = (path, body, who = me) => call(`/api/${path}`, { 'x-init-data': who }, JSON.stringify(body ?? {}));
const planned = () => env.m.get('eveningDue');
ok('only the owner can change it', (await post('members/evening', { at: 60 }, asDara)).status === 404 && env.m.get('evening') === null);
ok('only to a time', eq(await Promise.all([undefined, '660', -1, 1440, 1.5].map(async (at) => (await post('members/evening', { at })).status)), [400, 400, 400, 400, 400]));
ok('the page gets the time', (await (await post('members')).json()).evening === null && (await (await post('members/evening', { at: 660 })).json()).evening === 660);
ok('then it is planned', hourOf(planned()) === '11:00' && state.alarm === planned());

// ---- What it says ----
state.members = { [TEAM]: { [OWNER]: 'member', [DARA]: 'member' }, '-5': { [OWNER]: 'member', [DARA]: 'member' }, '-6': { [DARA]: 'member' } };
for (const [id, title] of [[TEAM, 'Site team'], ['-5', 'Small group'], ['-6', 'Not the owner']]) await env.dir.setGroup(id, title);
const send = async (id, title, { who = me, project = '', number = '', groups = [], photos = 1, ...more } = {}) => {
  const info = { id, title, number, project, groups, date: '2026-12-28', author: who === me ? 'Test' : 'Dara <b>', details: { photos: Array(photos).fill({}), ...more.details }, check: more.check };
  const [headers, body] = pack(info, `%PDF-1.7 ${id}`);
  const res = await call('/api/report', { 'x-init-data': who, ...headers }, body);
  if (res.status !== 200) throw new Error(`${id}: ${res.status} ${await res.text()}`);
};
// Lets the time of the list come. Returns the messages that it brings.
const evening = async () => {
  await new Promise((resolve) => setTimeout(resolve, 2)); // a report of this very moment comes the next time
  env.m.set('eveningDue', Date.now() - 1);
  const before = sent.length;
  await env.dir.alarm();
  return sent.slice(before);
};
const plain = ({ text }) => text.replace(/<[^>]*>/g, '');

ok('nothing on a day without reports', eq(await evening(), []) && planned() > Date.now());
await send('old', 'From another day');
env.db.prepare('UPDATE reports SET sent_at = sent_at - ? WHERE id = ?').run(2 * DAY, 'old');
await send('own', 'My <own> & "only"', { project: 'Riverside  Tower', number: '001', photos: 12 });
await send('team', 'Columns', { who: asDara, project: 'riverside tower', number: '002', groups: [TEAM], photos: 3 });
await send('small', 'ចាក់បេតុង', { who: asDara, groups: ['-5'] });
await send('secret', 'Only for Dara', { who: asDara });
await send('elsewhere', 'In a group without the owner', { who: asDara, groups: ['-6'] });
await send('copy', 'An English copy', { details: { copy: { of: 'own' } } });
await post('setup', {}, asDara);
const dara = (await env.dir.members()).find((m) => m.userId === DARA).id;
await send('asked', 'Roof', { project: 'Annex', check: { who: dara, data: {} } });
const messages = await evening();
const [list] = messages;
const post2 = sent.find((m) => m.method === 'sendDocument' && m.chat_id === TEAM);
ok('one message to the owner', messages.length === 1 && list.method === 'sendMessage' && list.chat_id === OWNER && list.parse_mode === 'HTML', JSON.stringify(messages).slice(0, 200));
ok('by project, with those without one at the end', plain(list) === `New reports: 4
របាយការណ៍ថ្មី៖ 4

Riverside  Tower
001  My &lt;own&gt; &amp; &quot;only&quot;
Test  |  📷 12

002  Columns
Dara &lt;b&gt;  |  📷 3

Annex
Roof
Test  |  📷 1
Waiting for Dara User to sign / រង់ចាំ Dara User ចុះហត្ថលេខា

No project / គ្មានគម្រោង
ចាក់បេតុង
Dara &lt;b&gt;  |  📷 1`, plain(list));
ok('a tap opens the report in a large group', eq(list.text.match(/<a href="[^"]*">[^<]*<\/a>/g), [`<a href="https://t.me/c/1234567890/${post2.message_id}">002  Columns</a>`]), list.text.match(/<a.*?<\/a>/g)?.join());
ok('a button opens all of them', eq(list.reply_markup.inline_keyboard[0][0].web_app, { url: 'https://bot.example/?history=1' }));
ok('nothing is told twice', eq(await evening(), []));
await send('team', 'Columns', { who: asDara, project: 'Riverside Tower', number: '002', groups: [TEAM], photos: 4 });
ok('a corrected report is new', plain((await evening())[0]) === 'New reports: 1\nរបាយការណ៍ថ្មី៖ 1\n\nRiverside Tower\n002  Columns\nDara &lt;b&gt;  |  📷 4');

// ---- When something is in the way ----
await send('more', 'One more');
env.db.prepare("UPDATE reminders SET due_at = 1").run();
const [alone, ...others] = await evening();
ok('anything else waits for the next alarm', alone.text.includes('One more') && !others.length && state.alarm === 1);
const before = sent.length;
await env.dir.alarm();
ok('which comes at once', sent[before].chat_id === DARA && sent[before].text.includes('still waits') && state.alarm === planned(), JSON.stringify(sent.slice(before).map((m) => m.text)));
await send('blocked', 'Blocked');
state.fail = (m) => m.chat_id === OWNER;
ok('the owner has blocked the bot', eq(await evening(), []) && planned() > Date.now() && state.alarm === planned());
state.fail = null;
for (let i = 1; i <= 120; i++) await env.dir.saveReport({ id: `many${i}`, userId: OWNER, number: String(i), title: `${i} ${'ចំណងជើង '.repeat(22)}`.slice(0, 200), date: '2026-12-28', fileId: 'F', details: JSON.stringify({ project: `P${i}${'x'.repeat(95)}`, photos: [] }), groups: [], author: 'A'.repeat(80), origin: 'https://bot.example' });
const [long, ...none] = await evening();
const shown = long.text.match(/📷/g).length;
ok('a long list is cut before Telegram refuses it', !none.length && plain(long).length <= 4096 && plain(long).startsWith('New reports: 120') && plain(long).endsWith(`and ${120 - shown} more / និង ${120 - shown} ទៀត`) && shown > 5, `${plain(long).length} characters, ${shown} reports`);
await post('members/evening', { at: null });
ok('switched off', planned() === undefined && !env.m.has('eveningTold') && (await env.dir.evening()) === null);
await send('meanwhile', 'Meanwhile');
await post('members/evening', { at: 30 });
ok('switched on again, it has only the last day', hourOf(planned()) === '00:30' && !plain((await evening())[0]).includes('From another day'));

// ---- The switch on the owner's page ----
await page.reload();
await page.click('#open-members');
await page.waitForSelector('#evening:visible');
const note = () => page.textContent('#evening-note');
ok('the page shows the time of the phone', (await page.inputValue('#evening-time')) === '07:30' && (await note()) === 'The bot sends it to you at 07:30.', await note());
await page.fill('#evening-time', '17:15');
await page.waitForFunction(() => document.querySelector('#evening-note').textContent.includes('17:15'));
ok('another time', (await env.dir.evening()) === 10 * 60 + 15);
await page.locator('#evening-on').click();
await page.waitForFunction(() => document.querySelector('#evening-note').textContent.includes('does not'));
ok('off', (await env.dir.evening()) === null && !(await page.locator('#evening-when').isVisible()));
await page.locator('#evening-on').click();
await page.waitForFunction(() => document.querySelector('#evening-note').textContent.includes('sends it'));
ok('on again, at the same time', (await env.dir.evening()) === 10 * 60 + 15 && (await page.locator('#evening-when').isVisible()));
await page.route('**/api/members/evening', (route) => route.abort());
await page.locator('#evening-on').click();
await page.waitForSelector('#evening-note.error');
ok('no connection', (await note()).startsWith('That did not work'), await note());
await page.unroute('**/api/members/evening');

// ---- The button below the list ----
await page.goto(page.url().replace(/\/?$/, '/?history=1'));
await page.waitForSelector('#history:visible li');
ok('the button opens the sent reports', (await page.locator('#history h1').textContent()) === 'Sent reports' && (await page.locator('#reports li').count()) > 5);

ok('no PDF in the storage', !/%PDF|JVBERi0/.test(keptBy(env)) && keptBy(env).includes('Columns'));
ok('no errors on the page', !errors.length, errors.join());
await close();
summary();
