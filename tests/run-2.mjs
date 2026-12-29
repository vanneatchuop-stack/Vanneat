// The server: a newer version of a report takes the place of the earlier one, its author can take it back, each project
// has its own numbers, and an English copy.
import { ai, call, env, hook, login, makeEnv, ok, pack, sent, state, summary } from './common.mjs';
import { Directory } from './project/app/server/directory.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const [OWNER, DARA, ANN, BEN] = [42, 7000000001, 7000000002, 7000000003];
const [me, asDara, asAnn, asBen] = [login(OWNER), login(DARA, 'Dara'), login(ANN, 'Ann'), login(BEN, 'Ben')];
await hook({ message: { chat: { id: OWNER, type: 'private' }, from: { id: OWNER }, text: '/start own-code1' } });
state.members = { '-100': { [OWNER]: 'member', [ANN]: 'member' }, '-200': { [OWNER]: 'member' } };
await env.dir.setGroup('-100', 'Site team');
await env.dir.setGroup('-200', 'Client');
for (const id of [DARA, ANN, BEN]) await env.dir.addMember(id, null);
await env.dir.admit(DARA, 'dara_sok', 'Dara User');
await env.dir.admit(ANN, null, 'Ann User');
const [dara, ann] = [DARA, ANN].map((id) => env.dir.sql.exec('SELECT id FROM members WHERE user_id = ?', id).toArray()[0].id);

const post = (path, body, who = me) => call(`/api/${path}`, { 'x-init-data': who }, JSON.stringify(body ?? {}));
const upload = (path, info, who = me) => { const [headers, body] = pack(info); return call(`/api/${path}`, { 'x-init-data': who, ...headers }, body); };
const history = async (who = me) => (await (await post('history', {}, who)).json()).reports;
const rowOf = async (id, who) => (await history(who)).find((row) => row.id === id);
const report = (o = {}) => ({ id: 'r1', title: 'Rebar', number: '001', date: '2026-12-25', author: 'Test User', project: 'Tower', groups: ['-100', '-200'], details: { photos: [] }, ...o });
const send = async (o, who) => { const res = await upload('report', report(o), who); return res.ok ? res.json() : [res.status, await res.text()]; };
const since = async (action) => { const n = sent.length; const result = await action(); return [result, sent.slice(n)]; };

// What stands in a chat, going by what the bot has sent, changed and removed there
const chat = (id) => {
  const messages = new Map();
  for (const m of sent) {
    if (String(m.chat ?? m.chat_id) !== String(id)) continue;
    if (m.method === 'sendDocument' || m.method.startsWith('editMessage')) messages.set(Number(m.message_id), m.caption ?? m.text);
    if (m.method === 'deleteMessage') messages.delete(Number(m.message_id));
  }
  return [...messages.values()];
};
const later = () => env.dir.alarm(); // Cloudflare calls this right after
const WORDS = 'Rebar\nTower  |  001';
const NEW = `${WORDS}\n\nNew version of this report\nកំណែថ្មីនៃរបាយការណ៍នេះ`;
const OLD = `${WORDS}\n\nThere is a newer version of this report.\nមានកំណែថ្មីនៃរបាយការណ៍នេះ។`;
const BACK = `${WORDS}\n\nThe author took this report back.\nអ្នករៀបចំបានដករបាយការណ៍នេះមកវិញ។`;
const YOURS = `${WORDS}\n\nYou took this report back.\nអ្នកបានដករបាយការណ៍នេះមកវិញ។`;
const everywhere = (...ids) => ids.map(chat);

// ---- A newer version ----
let res = await send();
let news;
[, news] = await since(later);
ok('the first version', eq(res, { failed: [], replaces: false, last: '001', at: res.at }) && eq(everywhere(OWNER, -100, -200), [[WORDS], [WORDS], [WORDS]]) && !news.length, JSON.stringify(res));
res = await send();
ok('a corrected one says that it is new, but not to its author', res.replaces && eq(everywhere(OWNER, -100, -200), [[WORDS, WORDS], [WORDS, NEW], [WORDS, NEW]]), JSON.stringify(everywhere(OWNER, -100)));
ok('the alarm rings at once', state.alarm <= Date.now());
[, news] = await since(later);
ok('then the earlier one goes', eq(everywhere(OWNER, -100, -200), [[WORDS], [NEW], [NEW]]) && eq(news.map((m) => m.method), Array(3).fill('deleteMessage')), JSON.stringify(everywhere(OWNER, -100, -200)));
[, news] = await since(later);
ok('and nothing more', !news.length);
const late = (m) => m.method === 'deleteMessage' && "Bad Request: message can't be deleted";
await send();
state.fail = late;
await later();
state.fail = null;
ok('after two days it stays, with a note', eq(everywhere(OWNER, -100, -200), [[OLD, WORDS], [OLD, NEW], [OLD, NEW]]), JSON.stringify(everywhere(-100)));
sent.length = 0;
await send({ groups: ['-100'] });
await later();
ok('a group that does not get the new one gets a note', eq(everywhere(OWNER, -100), [[WORDS], [NEW]]) && eq(sent.filter((m) => m.chat_id === '-200').map((m) => [m.method, m.caption]), [['editMessageCaption', OLD]]), JSON.stringify(sent.filter((m) => m.chat_id === '-200')));
[, news] = await since(async () => { await send({ groups: ['-100'] }); await later(); });
ok('only once', !news.some((m) => m.chat_id === '-200'));
[, news] = await since(async () => { await send(); await later(); });
ok('until it gets one again', eq(news.filter((m) => m.chat_id === '-200').map((m) => m.method), ['sendDocument', 'deleteMessage']) && eq(everywhere(OWNER, -100, -200), [[WORDS], [NEW], [NEW]]), JSON.stringify(everywhere(OWNER, -100, -200)));
state.fail = (m) => m.method === 'sendDocument' && m.chat_id === '-200';
res = await send();
state.fail = null;
await later();
ok('or where it could not be posted', eq(res.failed, ['-200']) && eq(everywhere(-100, -200), [[NEW], [OLD]]), JSON.stringify(everywhere(-100, -200)));

// Copies that someone asked for in Sent reports
await post('history/send', { id: 'r1' });
await post('history/send', { id: 'r1' }, asAnn);
ok('copies in their own chats', eq(everywhere(OWNER, ANN), [[WORDS, WORDS], [WORDS]]));
await send();
await later();
ok('those are old then, too', eq(everywhere(OWNER, ANN), [[WORDS], [OLD]]), JSON.stringify(everywhere(OWNER, ANN)));

// ---- With someone who signs ----
const check = { who: dara, data: { language: 'en', author: 'Test User', logos: 0 } };
const signIt = async (id = 'r1') => { const { version } = await (await post('check/details', { id }, asDara)).json(); return (await upload('check/sign', { id, version }, asDara)).status; };
sent.length = 0;
await env.dir.sql.exec('DELETE FROM posts');
await send();
res = await send({ check });
await later();
const [waiting] = chat(OWNER);
ok('while it waits, the groups keep the earlier one', !res.replaces && chat(OWNER).length === 1 && waiting.includes('Waiting for Dara User') && eq(everywhere(-100, -200), [[WORDS], [WORDS]]) && chat(DARA).length === 1, JSON.stringify(everywhere(OWNER, -100, DARA)));
await send({ check });
await later();
ok('a newer request takes the place of the other', chat(DARA).length === 1 && chat(DARA)[0].includes('asks you to check and sign') && chat(OWNER).length === 1);
await send({ check: { ...check, who: ann } });
await later();
ok('someone else is asked: the first one gets a note', eq(chat(DARA), [OLD]) && chat(ANN)[0].includes('asks you to check'), JSON.stringify(everywhere(DARA, ANN)));
await send({ check });
await later();
ok('signed', await signIt() === 200);
await later();
const signed = `${WORDS}\nChecked by Dara User / ពិនិត្យដោយ Dara User\n\nNew version of this report\nកំណែថ្មីនៃរបាយការណ៍នេះ`;
ok('then the signed one is the only one everywhere', eq(everywhere(-100, -200), [[signed], [signed]]) && chat(OWNER).length === 1 && chat(OWNER)[0].includes('Signed by Dara User.') && chat(DARA).length === 1 && chat(DARA)[0].includes('You signed this report.'), JSON.stringify(everywhere(OWNER, -100, DARA)));
await send({ check });
const { version } = await (await post('check/details', { id: 'r1' }, asDara)).json();
await post('check/return', { id: 'r1', version, note: 'Photo 2' }, asDara);
await later();
const old = chat(DARA);
await send({ check });
await later();
ok('one that was sent back goes with the next', old.length === 1 && old[0].includes('You sent this report back') && chat(DARA).length === 1 && chat(DARA)[0].includes('asks you to check'), JSON.stringify([old, chat(DARA)]));

// ---- Taking it back ----
sent.length = 0;
env.dir.sql.exec('DELETE FROM posts');
await send();
await post('history/send', { id: 'r1' }, asAnn);
ok('only the author sees that it can be taken back', (await rowOf('r1')).canTakeBack && !(await rowOf('r1', asAnn)).canTakeBack);
const takeBack = async (id = 'r1', who) => { const answer = await post('history/takeback', { id }, who); return answer.ok ? answer.json() : answer.status; };
[res, news] = await since(async () => [await takeBack('r1', asAnn), await takeBack('r1', asBen), await takeBack('nope'), await takeBack(null), await takeBack('r1', login(555))]);
ok('nobody else may do it', eq(res, [404, 404, 404, 404, 403]) && !news.length, JSON.stringify(res));
state.calls = 0;
res = await takeBack();
ok('it goes from all chats but the author\'s own', eq(res, { left: false }) && eq(everywhere(OWNER, -100, -200, ANN), [[YOURS], [], [], []]) && state.calls === 4, JSON.stringify([res, everywhere(OWNER, -100, -200, ANN), state.calls]));
const row = await rowOf('r1');
ok('it stays in the author\'s list only', eq(row.groups, []) && !row.canTakeBack && !(await rowOf('r1', asAnn)) && eq((await (await post('history/details', { id: 'r1' })).json()).groups, []), JSON.stringify(row));
[, news] = await since(later);
ok('nothing is left to do', !news.length);
res = await send();
await later();
ok('sent again, it is not a newer version of anything', !chat(-100)[0].includes('New version') && eq(everywhere(OWNER, -100), [[WORDS], [WORDS]]), JSON.stringify(everywhere(OWNER, -100)));
state.fail = late;
res = await takeBack();
state.fail = null;
ok('after two days it says so', eq(res, { left: true }) && eq(everywhere(OWNER, -100, -200), [[YOURS], [BACK], [BACK]]), JSON.stringify([res, everywhere(-100)]));
sent.length = 0;
await send();
state.fail = (m) => m.method === 'deleteMessage' && 'Bad Request: message to delete not found';
res = await takeBack();
state.fail = null;
ok('someone had deleted it already', eq(res, { left: false }) && !sent.some((m) => m.method === 'editMessageCaption' && m.chat_id !== String(OWNER)));
await send({ id: 'r2', number: '002', check });
res = [(await rowOf('r2')).canTakeBack, await takeBack('r2')];
ok('also a request to sign', eq(res, [true, { left: false }]) && await env.dir.check('r2') === null && !(await rowOf('r2')).waiting && (await post('check/details', { id: 'r2' }, asDara)).status === 404 && !chat(DARA).length, JSON.stringify([res, chat(DARA)]));
await send({ id: 'r3', number: '003', groups: [] });
ok('a report for nobody else cannot be', !(await rowOf('r3')).canTakeBack && eq(await takeBack('r3'), { left: false }));

// Many chats, and what else is due at the same time
const many = Array.from({ length: 15 }, (_, i) => `-${300 + i}`);
for (const id of many) { await env.dir.setGroup(id, `G${id}`); state.members[id] = { [OWNER]: 'member' }; }
state.calls = 0;
await send({ id: 'r5', number: '005', groups: many });
ok('fifteen groups', many.every((id) => chat(id).length === 1) && state.calls <= 50, state.calls);
state.calls = 0;
state.fail = late;
res = await takeBack('r5');
ok('not too many at once', res.left && state.calls <= 50 && many.some((id) => !chat(id)[0].includes('took this report back')), state.calls);
for (let i = 0; i < 12; i++) await env.dir.saveReport({ id: `w${i}`, userId: OWNER, groups: [], number: '', title: `W${i}`, date: '', author: '', fileId: 'f', details: '{}' });
for (let i = 0; i < 12; i++) await env.dir.askCheck({ id: `w${i}`, userId: DARA, name: 'Dara User', messageId: 1, groups: [], data: '{}', origin: 'https://bot.example' });
env.dir.sql.exec('UPDATE reminders SET due_at = 1');
for (let i = 0; i < 9; i++) env.dir.sql.exec("INSERT INTO inbox (user_id, message_id, file_id, caption, sent_at) VALUES (?, 1, 'f', '', ?)", 9000 + i, Date.now());
for (let i = 0; i < 9; i++) env.dir.sql.exec("INSERT INTO questions (user_id, due_at, message_id, origin) VALUES (?, 1, 5, 'https://bot.example')", 9000 + i);
for (let i = 0; i < 30; i++) env.dir.sql.exec("INSERT INTO posts (chat_id, message_id, report_id, words, note, remove, due_at) VALUES ('-100', ?, 'x', 'w', 'n', 1, 1)", i + 1);
state.calls = 0;
await later();
const once = state.calls;
ok('nor in an alarm', once <= 50 && state.alarm <= Date.now(), once);
let most = once;
for (let i = 0; i < 6; i++) { state.calls = 0; await later(); most = Math.max(most, state.calls); }
state.fail = null;
ok('the rest follows', most <= 50 && !state.calls && many.every((id) => chat(id)[0].endsWith('អ្នករៀបចំបានដករបាយការណ៍នេះមកវិញ។')) && !env.dir.sql.exec('SELECT 1 FROM posts WHERE due_at IS NOT NULL').toArray().length, most);
for (let i = 0; i < 12; i++) await env.dir.dropCheck(`w${i}`);
for (const id of many) await env.dir.removeGroup(id);

// A group that becomes a supergroup
await send({ id: 'r6', number: '006', groups: ['-200'] });
await hook({ message: { chat: { id: -200, type: 'group', title: 'Client' }, from: { id: OWNER }, migrate_to_chat_id: -20099 } });
state.members['-20099'] = state.members['-200'];
[, news] = await since(async () => { await send({ id: 'r6', number: '006', groups: ['-20099'] }); await later(); });
ok('a group that moved: its old messages have other ids', !news.some((m) => m.chat_id === '-200' || (m.chat_id === '-20099' && m.method !== 'sendDocument')) && !news.some((m) => m.caption?.includes('New version')), JSON.stringify(news.map((m) => [m.method, m.chat_id])));

// ---- Numbers ----
const numbers = async (who = me) => new Map((await (await post('setup', {}, who)).json()).numbers);
await send({ id: 'n1', project: 'School', number: '001', groups: ['-100'] });
res = [(await numbers()).get('project:school'), (await numbers()).get('project:tower')];
ok('each project has its own', eq(res, ['001', '006']), JSON.stringify([...(await numbers())]));
const spaced = 'គម្រោង\u200bសាលា';
await send({ id: 'n2', project: 'គម្រោងសាលា', number: '001', groups: [] });
res = [];
for (const project of ['school', '  SCHOOL ', spaced]) res.push(await send({ id: 'n3', project, number: '001', groups: [] }));
ok('however it is written', eq(res.map(([status]) => status), [409, 409, 409]), JSON.stringify(res));
for (const number of ['002', '003', '005']) await send({ id: `n${number}`, project: 'School', number, groups: ['-100'] });
ok('a taken number says which one is free', eq(await send({ id: 'n4', project: 'School', number: '001', groups: [] }), [409, '{"last":"003"}']) && eq(await send({ id: 'n4', project: 'School', number: '005', groups: [] }), [409, '{"last":"005"}']));
await send({ id: 'n5', project: '', number: '001', groups: ['-100'] });
await send({ id: 'n6', project: '', number: '001', groups: [] });
await send({ id: 'n7', project: 'Secret', number: '009', groups: [] }, asBen);
await post('projects/save', { name: 'Saved', location: '', groups: [], logos: [] });
await send({ id: 'n8', project: 'saved', number: '004', groups: [] }, asBen);
const [mine, anns, bens] = [await numbers(), await numbers(asAnn), await numbers(asBen)];
ok('without a project, the group counts, or the person', mine.get('group:-100') === '001' && mine.get(`user:${OWNER}`) === '001' && !anns.has(`user:${OWNER}`) && anns.get('group:-100') === '001' && !bens.has('group:-100'));
ok('others are not told of projects that they do not know', bens.get('project:secret') === '009' && !mine.has('project:secret') && !anns.has('project:secret') && !anns.has('project:គម្រោងសាលា') && !bens.has('project:school') && anns.get('project:school') === '005', JSON.stringify([...anns]));
ok('but of the saved ones', [mine, anns, bens].every((n) => n.get('project:saved') === '004'));

// Once, the reports from before are counted for their projects.
const before = makeEnv();
const saveOld = (id, project, number) => before.dir.saveReport({ id, userId: OWNER, groups: ['-100'], number, title: id, date: '2026-12-01', author: '', fileId: 'f', details: JSON.stringify({ project }) });
for (const old of [['o2', 'Tower', '002'], ['o10', 'tower', '010'], ['o3', 'School', '003'], ['o1', 'Tower', '001'], ['twice', 'Tower', '002'], ['none', '', '011'], ['blank', 'Tower', '']]) await saveOld(...old);
await before.dir.store.delete('projectsCounted');
await before.dir.countProjects();
ok('from the highest number of each', await before.dir.last('project:tower') === '010' && await before.dir.last('project:school') === '003', await before.dir.last('project:tower'));
ok('they keep theirs', await before.dir.claim('project:tower', '002', 'o2') && !(await before.dir.claim('project:tower', '002', 'other')) && !(await before.dir.claim('project:tower', '001', 'other')));
await saveOld('o11', 'Tower', '020');
await before.dir.countProjects();
ok('only once', await before.dir.last('project:tower') === '010');
await before.dir.store.delete('projectsCounted');
before.dir.sql.exec("UPDATE reports SET details = '{' WHERE id = 'o3'");
let opened;
const again = new Directory({ storage: before.dir.store, blockConcurrencyWhile: (run) => { opened = run(); return opened; } }, before);
ok('if that fails, the bot still works, and tries again next time', await opened.then(() => true, () => false) && await again.last('project:tower') === '010' && !(await before.dir.store.get('projectsCounted')));
await env.dir.saveReport({ id: 'dup', userId: OWNER, groups: [], number: '001', title: 'Old', date: '2026-12-01', author: '', fileId: 'f', details: JSON.stringify({ project: 'School' }) });
ok('two old ones with the same number can both be corrected', (await send({ id: 'dup', project: 'school', number: '001', groups: [] })).last === '005');
ok('but not get the number of another project', (await send({ id: 'dup', project: 'Tower', number: '001', groups: [] }))[0] === 409);

// ---- Translating ----
const translate = async (body, who) => { const answer = await post('translate', body, who); return [answer.status, answer.ok ? (await answer.json()).texts : await answer.text()]; };
const texts = ['សសរ', 'ជាន់ទី ២\nរួចហើយ'];
const answers = (...list) => { let i = 0; ai.asked.length = 0; ai.english = () => { const answer = list[Math.min(i++, list.length - 1)]; if (answer instanceof Error) throw answer; return answer; }; };
answers('```json\n["Column", " Floor 2\\nDone "]\n```');
ok('texts in English', eq(await translate({ texts }), [200, ['Column', 'Floor 2\nDone']]) && ai.asked.length === 1 && eq(ai.asked[0].texts, texts) && ai.asked[0].text.includes('JSON list of 2 texts'), JSON.stringify(ai.asked));
answers('["Column"]', '["Column","Done"]');
ok('asked again if one is missing', eq(await translate({ texts }), [200, ['Column', 'Done']]) && ai.asked.length === 2);
answers('I cannot do that.');
ok('no use', eq(await translate({ texts }), [502, 'The AI did not answer.']) && ai.asked.length === 2);
answers('["Column",""]', '["Column",5]');
ok('nor half of it', (await translate({ texts }))[0] === 502);
answers(new Error('4006: you have used up your daily free allocation of 10,000 neurons'));
ok('used up for today', eq(await translate({ texts }), [429, 'The free AI for today is used up.']) && ai.asked.length === 1);
answers('["x"]');
res = [];
for (const wrong of [undefined, [], 'សសរ', [''], [' '], [5], [null], Array(21).fill('ក'), ['ក'.repeat(3001)]]) res.push((await translate({ texts: wrong }))[0]);
ok('only texts', res.every((status) => status === 400) && !ai.asked.length, res.join());
ok('not for strangers', (await translate({ texts }, login(555)))[0] === 403 && !ai.asked.length);

// ---- An English copy ----
const original = { id: 'k1', project: 'គម្រោងសាលារៀន', title: 'សសរ', number: '001', groups: ['-100'], details: { photos: [{ caption: 'សសរ' }], logos: 2 } };
await send(original);
const copy = (o = {}, who, id = OWNER) => send({ id: `k1-en-${id}`, project: 'School project', title: 'Columns', number: '001', groups: [], details: { photos: [{ caption: 'Columns' }], copy: { of: 'k1', names: { project: 'គម្រោងសាលារៀន' } } }, ...o }, who);
res = await copy();
ok('it has the same number, which does not count', eq(res, { failed: [], replaces: false, last: '', at: res.at }) && !(await numbers()).has('project:school project') && (await numbers()).get('project:គម្រោងសាលារៀន') === '001', JSON.stringify(res));
ok('Sent reports knows which is which', (await rowOf('k1-en-42')).isCopy && !(await rowOf('k1')).isCopy && (await rowOf('k1')).hasKhmer && !(await rowOf('n1')).hasKhmer && (await rowOf('n2')).hasKhmer, JSON.stringify((await history()).slice(0, 2)));
const details = await (await post('history/details', { id: 'k1-en-42' })).json();
ok('it opens as a copy', details.copy.of === 'k1' && details.copy.names.project === 'គម្រោងសាលារៀន' && (await (await post('history/details', { id: 'k1' })).json()).logos === 2);
await copy({ groups: ['-100'] });
await copy({ groups: ['-100'] });
await later();
ok('another copy takes the place of the first', chat(-100).filter((words) => words.startsWith('Columns')).length === 1 && chat(-100).filter((words) => words.startsWith('សសរ')).length === 1, JSON.stringify(chat(-100)));
ok('a colleague can make their own', (await copy({}, asAnn, ANN)).failed.length === 0 && (await rowOf('k1-en-7000000002', asAnn)).isCopy);
ok('others count it as a report of their own', (await copy({}, asBen, BEN)).last === '001' && (await copy({ id: 'k2-en' }, asBen))[0] === 409);
await send({ id: 'k3', project: 'Tower', title: 'សសរ', number: '030', groups: [] });
await send({ id: 'k3-en-42', project: 'Tower', title: 'Columns', number: '030', groups: [], details: { photos: [], copy: { of: 'k3', names: {} } } });
ok('the next report from the chat has the words of the original', await env.dir.lastTitle(OWNER, 'Tower') === 'សសរ' && await env.dir.last('project:tower') === '030');
await copy({ number: '777' });
ok('another number than the original has counts', (await numbers()).get('project:school project') === '777');

summary();
