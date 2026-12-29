import { DurableObject } from "cloudflare:workers";
import { nextNumber } from "../shared/number.js";
import { projectKey, scopeOf } from "../shared/project.js";
import { clearPost, NEWER, TAKEN_BACK, YOU_TOOK_BACK } from "./posts.js";
import { askForProject, remind, tellReports } from "./reminders.js";
import { groupsWith } from "./telegram.js";

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
// Cloudflare's free plan allows 50 outgoing calls at a time. A question takes two of them, and so can an old message.
const REMINDERS_AT_ONCE = 10;
const QUESTIONS_AT_ONCE = 8;
const POSTS_AT_ONCE = 11;
const QUIET = 2500; // milliseconds without another photo before the bot asks what to do with them
const PHOTOS_KEPT = 30 * DAY;
const UPLOADS_KEPT = 30 * DAY;
const UPLOAD_TIME = 2 * MINUTE; // after this long without an answer, the bot no longer works on an upload
const MAX_PHOTOS = 80; // in a report
const EVENING = 11 * 60; // minutes after midnight in UTC, which is 18:00 in Cambodia
const MAX_OF_DAY = 200; // new reports, far more than the list can show

// What a search looks through. A date can be typed as 2026-01-05, 05/01/2026 or 5/1/2026.
// (This is instr and not LIKE because Cloudflare allows LIKE only 50 bytes, or 16 Khmer letters.)
const [YEAR, MONTH, DATE] = ["substr(date, 1, 4)", "substr(date, 6, 2)", "substr(date, 9, 2)"];
const SEARCHED = `lower(replace(number || char(10) || title || char(10) || author || char(10) || date || char(10) ||
  coalesce(details ->> 'project', '') || char(10) || coalesce(details ->> 'location', '') || char(10) ||
  ${DATE} || '/' || ${MONTH} || '/' || ${YEAR} || char(10) ||
  ltrim(${DATE}, '0') || '/' || ltrim(${MONTH}, '0') || '/' || ${YEAR}, char(8203), ''))`;

// In a report or project, group_id holds the ids of all its groups, with commas between them.
const IN_GROUP = "instr(',' || group_id || ',', ',' || ? || ',')";
const seenBy = (groupIds) => `(user_id = ? ${groupIds.map(() => `OR ${IN_GROUP}`).join(" ")})`; // a user's own reports, and those in their groups
const withGroups = ({ group_id, ...row }) => ({ ...row, groups: group_id.split(",").filter(Boolean) });
const withLines = ({ line_names, ...project }) => ({ ...withGroups(project), lines: JSON.parse(line_names ?? "[]") });
const PROJECTS = "SELECT projects.*, line_names FROM projects LEFT JOIN project_lines ON project_id = id";

// When it is so many minutes after midnight the next time, in UTC
function nextTime(minutes) {
  const today = Math.floor(Date.now() / DAY) * DAY + minutes * MINUTE;
  return today > Date.now() ? today : today + DAY;
}

export const directory = (env) => env.DIRECTORY.getByName("main");

// One shared object that remembers the bot's owner, the people and groups the owner
// added, which report numbers are taken and what was sent.
export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = ctx.storage;
    this.sql = ctx.storage.sql;
    // details is the JSON needed to open a report again; its photos are in the PDF,
    // which Telegram keeps under file_id.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, group_id TEXT NOT NULL, sent_at INTEGER NOT NULL,
      number TEXT NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, author TEXT NOT NULL,
      file_id TEXT NOT NULL, details TEXT NOT NULL
    )`);
    this.sql.exec("CREATE INDEX IF NOT EXISTS reports_by_user ON reports (user_id, sent_at)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS reports_by_time ON reports (sent_at)");
    this.sql.exec("DROP INDEX IF EXISTS reports_by_group"); // from when a report had only one group
    // Someone added by username has no user_id until they first open the bot.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, username TEXT, name TEXT NOT NULL DEFAULT ''
    )`);
    // People who asked to use the bot and are waiting for the owner, or were refused.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS requests (
      user_id INTEGER PRIMARY KEY, username TEXT, name TEXT NOT NULL, asked_at INTEGER NOT NULL, refused INTEGER NOT NULL
    )`);
    // Projects that everyone on the team can fill in a report with. user_id saved it first.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      location TEXT NOT NULL, group_id TEXT NOT NULL
    )`);
    // Each logo is a PNG in base64, in a row of its own because a row holds at most 2 MB.
    this.sql.exec("CREATE TABLE IF NOT EXISTS project_logos (project_id INTEGER NOT NULL, png TEXT NOT NULL)");
    // The plan of a project, a JPEG in base64
    this.sql.exec("CREATE TABLE IF NOT EXISTS project_plans (project_id INTEGER PRIMARY KEY, jpeg TEXT NOT NULL)");
    // What the team also fills in for a project, such as the weather: the names of the lines, as JSON
    this.sql.exec("CREATE TABLE IF NOT EXISTS project_lines (project_id INTEGER PRIMARY KEY, line_names TEXT NOT NULL)");
    // Reports that wait for the signature of someone else, user_id. group_id has the groups that get the signed one,
    // and data is the JSON needed to make the PDF again, with the author's signature. A row goes once it is signed.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS checks (
      report_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, message_id INTEGER NOT NULL, group_id TEXT NOT NULL,
      asked_at INTEGER NOT NULL, held_at INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL
    )`);
    // When to remind that person, once. origin is the address of the app.
    this.sql.exec("CREATE TABLE IF NOT EXISTS reminders (report_id TEXT PRIMARY KEY, due_at INTEGER NOT NULL, origin TEXT NOT NULL)");
    // Photos that someone sent to the bot and that are not in a report yet, by the id of their message
    this.sql.exec(`CREATE TABLE IF NOT EXISTS inbox (
      user_id INTEGER NOT NULL, message_id INTEGER NOT NULL, file_id TEXT NOT NULL, caption TEXT NOT NULL, sent_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, message_id)
    )`);
    // The question for the project of those photos: when to ask it, and the message with the last one
    this.sql.exec("CREATE TABLE IF NOT EXISTS questions (user_id INTEGER PRIMARY KEY, due_at INTEGER, message_id INTEGER, origin TEXT NOT NULL)");
    // Reports that the person did not sign but sent back with a note, until there is a newer version.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS returned (
      report_id TEXT PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL, group_id TEXT NOT NULL
    )`);
    // The messages with each report. When one no longer counts, it is removed at due_at, or gets a note below its words.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS posts (
      chat_id TEXT NOT NULL, message_id INTEGER NOT NULL, report_id TEXT NOT NULL, words TEXT NOT NULL,
      note TEXT, remove INTEGER NOT NULL DEFAULT 0, due_at INTEGER, PRIMARY KEY (chat_id, message_id)
    )`);
    this.sql.exec("CREATE INDEX IF NOT EXISTS posts_by_report ON posts (report_id)");
    // The PDFs that have arrived, and what the phone was answered: it may have lost the connection before it got that.
    this.sql.exec("CREATE TABLE IF NOT EXISTS uploads (key TEXT PRIMARY KEY, at INTEGER NOT NULL, answer TEXT)");
    ctx.blockConcurrencyWhile(() => this.countProjects().catch((err) => console.error("projects not counted", err)));
    ctx.blockConcurrencyWhile(() => this.planEvening().catch((err) => console.error("evening not planned", err)));
  }

  async owner() {
    return this.store.get("owner");
  }

  // Each code works once. A new code lets someone else take over as owner.
  async claimOwner(userId, code) {
    if ((await this.store.get("ownerCode")) === code) return false;
    await this.store.put("ownerCode", code);
    await this.store.put("owner", userId);
    await this.store.delete("ownerName");
    return true;
  }

  // The bot only learns the owner's name when they open the app.
  async nameOwner(name) {
    if ((await this.store.get("ownerName")) !== name) await this.store.put("ownerName", name);
  }

  // ---- Members ----

  async members() {
    return this.sql.exec("SELECT id, user_id AS userId, username, name FROM members ORDER BY id DESC").toArray();
  }

  // Everyone who has opened the app, the owner included: { id, userId, username, name }. The owner's id is 0.
  async people() {
    const [userId, name] = [await this.owner(), await this.store.get("ownerName")];
    const members = this.sql.exec(
      "SELECT id, user_id AS userId, username, name FROM members WHERE user_id IS NOT NULL AND name != '' ORDER BY name COLLATE NOCASE",
    ).toArray().filter((member) => member.userId !== userId);
    return [...(userId && name ? [{ id: 0, userId, username: null, name }] : []), ...members];
  }

  async person(id) {
    return (await this.people()).find((person) => person.id === id) ?? null;
  }

  // The others on the team, without their Telegram ids
  async team(userId) {
    return (await this.people()).filter((person) => person.userId !== userId).map(({ id, username, name }) => ({ id, username, name }));
  }

  // Either userId or username is null. Returns false for someone who is already in the list.
  async addMember(userId, username) {
    if (this.sql.exec("SELECT id FROM members WHERE user_id = ? OR username = ?", userId, username).toArray().length) return false;
    this.sql.exec("INSERT INTO members (user_id, username) VALUES (?, ?)", userId, username);
    this.dropRequest(userId);
    return true;
  }

  async removeMember(id) {
    this.sql.exec("DELETE FROM members WHERE id = ?", id);
  }

  // Whether this Telegram user was added. A username can later pass to someone else, so
  // it only counts until its first use. From then on the entry belongs to that user's id.
  async admit(userId, username, name) {
    username = username?.toLowerCase() ?? null;
    const found = this.sql.exec(
      "SELECT * FROM members WHERE user_id = ? OR (user_id IS NULL AND username = ?) ORDER BY user_id IS NULL", userId, username,
    ).toArray();
    if (!found.length) return false;
    const [member, ...others] = found;
    for (const { id } of others) await this.removeMember(id); // added twice, by id and by username
    if (member.user_id !== userId || member.username !== username || member.name !== name) {
      this.sql.exec("UPDATE members SET user_id = ?, username = ?, name = ? WHERE id = ?", userId, username, name, member.id);
      this.dropRequest(userId);
    }
    return true;
  }

  // Returns "new" when the owner should be asked, else "waiting" or "refused". The owner
  // is reminded of someone who asks again a day later, but never of someone they refused.
  async askToJoin(userId, username, name) {
    const [earlier] = this.sql.exec("SELECT asked_at, refused FROM requests WHERE user_id = ?", userId).toArray();
    if (earlier?.refused) return "refused";
    if (earlier && Date.now() - earlier.asked_at < DAY) return "waiting";
    this.sql.exec(
      "INSERT OR REPLACE INTO requests (user_id, username, name, asked_at, refused) VALUES (?, ?, ?, ?, 0)",
      userId, username?.toLowerCase() ?? null, name, Date.now(),
    );
    return "new";
  }

  async dropRequest(userId) {
    this.sql.exec("DELETE FROM requests WHERE user_id = ?", userId);
  }

  // The owner's answer. The latest one counts, and false means that it changes nothing.
  async decide(userId, approved) {
    const [request] = this.sql.exec("SELECT username, name, refused FROM requests WHERE user_id = ?", userId).toArray();
    const isMember = this.sql.exec("SELECT id FROM members WHERE user_id = ?", userId).toArray().length > 0;
    if (approved ? isMember : request?.refused) return false;
    const username = request?.username ?? null;
    const name = request?.name ?? "";
    this.sql.exec("DELETE FROM members WHERE user_id = ? OR (user_id IS NULL AND username = ?)", userId, username);
    if (approved) {
      this.sql.exec("INSERT INTO members (user_id, username, name) VALUES (?, ?, ?)", userId, username, name);
      this.dropRequest(userId);
    } else {
      this.sql.exec(
        "INSERT OR REPLACE INTO requests (user_id, username, name, asked_at, refused) VALUES (?, ?, ?, ?, 1)",
        userId, username, name, Date.now(),
      );
    }
    return true;
  }

  // ---- The AI ----

  // How much of it was used today. Cloudflare's day begins at midnight in UTC, which is 7:00 in Cambodia.
  async aiUsed() {
    const { day, units } = (await this.store.get("ai")) ?? {};
    return day === Math.floor(Date.now() / DAY) ? units : 0;
  }

  async useAI(units) {
    await this.store.put("ai", { day: Math.floor(Date.now() / DAY), units: (await this.aiUsed()) + units });
  }

  // ---- The films of the guides ----

  // Under which id Telegram keeps a film: { version, id }
  async film(name) {
    return this.store.get(`film:${name}`);
  }

  async keepFilm(name, version, id) {
    await this.store.put(`film:${name}`, { version, id });
  }

  // ---- The list of new reports each day ----

  // When the owner gets it, in minutes after midnight (UTC), or null for never
  async evening() {
    const at = await this.store.get("evening");
    return at === undefined ? EVENING : at;
  }

  async setEvening(at) {
    await this.store.put("evening", at);
    await this.store.delete("eveningDue");
    if (at === null) await this.store.delete("eveningTold"); // else it would all come at once, when they want it again
    await this.planEvening();
  }

  // From the first time on, each message plans the next one.
  async planEvening() {
    const at = await this.evening();
    if (at === null || (await this.store.get("eveningDue"))) return;
    await this.store.put("eveningDue", nextTime(at));
    await this.setNextAlarm();
  }

  // Tells the owner about the reports since the last time that they may see: their own, and those in their groups. It also
  // names the projects without a new one. Nothing comes on a day without any.
  async tellOwner() {
    const [owner, now] = [await this.owner(), Date.now()];
    const since = (await this.store.get("eveningTold")) ?? now - DAY;
    await this.store.put("eveningTold", now); // before it is sent, so that nothing is told twice
    await this.store.put("eveningDue", nextTime(await this.evening()));
    if (!owner || !this.sql.exec("SELECT 1 FROM reports WHERE sent_at >= ? LIMIT 1", since).toArray().length) return;
    const groups = (await groupsWith(this.env, owner, await this.groups())).map(({ id }) => id);
    const found = (await this.reports(owner, groups, now, MAX_OF_DAY)).filter((report) => report.sent_at >= since && !report.copy);
    if (found.length) {
      const reports = found.map((report) => ({ ...report, link: this.linkTo(report.id, groups) }));
      await tellReports(this.env, owner, reports, this.projectsWithoutNew(owner, groups, since), await this.store.get("origin"));
    }
  }

  // The projects that had a report in the week before this time and none since, those without one the longest first:
  // [{ project, date }], with the date of the last one. A new report counts even if this user may not see it.
  projectsWithoutNew(userId, groupIds, since) {
    const reports = this.sql.exec(
      `SELECT details ->> 'project' AS project, date, sent_at, ${seenBy(groupIds)} AS seen FROM reports
       WHERE sent_at >= ? AND details ->> '$.copy' IS NULL ORDER BY sent_at DESC`, userId, ...groupIds, since - 7 * DAY,
    ).toArray();
    const last = new Map(); // the last report of each project, or null if it is new
    for (const report of reports) {
      const key = projectKey(report.project);
      if (report.sent_at >= since) last.set(key, null);
      else if (key && report.seen && !last.has(key)) last.set(key, report);
    }
    return [...last.values()].filter(Boolean).reverse();
  }

  // The address of a message with this report in one of the groups. Only large groups, whose ids start with -100, have one.
  linkTo(id, groups) {
    const posts = this.sql.exec("SELECT chat_id, message_id FROM posts WHERE report_id = ? AND remove = 0", id).toArray();
    const post = posts.find(({ chat_id: chat }) => chat.startsWith("-100") && groups.includes(chat));
    return post && `https://t.me/c/${post.chat_id.slice(4)}/${post.message_id}`;
  }

  // ---- Groups ----

  async hasGroup(id) {
    return (await this.store.get(`group:${id}`)) !== undefined;
  }

  async setGroup(id, title) {
    if ((await this.store.get(`group:${id}`)) !== title) await this.store.put(`group:${id}`, title);
  }

  async removeGroup(id) {
    await this.store.delete(`group:${id}`);
  }

  // Telegram gives a group a new id when it becomes a supergroup.
  async moveGroup(from, to, title) {
    await this.removeGroup(from);
    await this.setGroup(to, title);
    for (const kind of ["last", "number"]) {
      const old = `${kind}:group:${from}`;
      for (const [key, value] of await this.store.list({ prefix: old })) {
        await this.store.put(`${kind}:group:${to}${key.slice(old.length)}`, value);
        await this.store.delete(key);
      }
    }
    this.sql.exec("DELETE FROM posts WHERE chat_id = ?", String(from)); // its messages have other ids now
    for (const table of ["reports", "projects", "checks", "returned"]) {
      this.sql.exec(
        `UPDATE ${table} SET group_id = trim(replace(',' || group_id || ',', ?, ?), ',') WHERE ${IN_GROUP}`,
        `,${from},`, `,${to},`, String(from),
      );
    }
  }

  async groups() {
    const found = await this.store.list({ prefix: "group:" });
    return [...found].map(([key, title]) => ({ id: key.slice("group:".length), title }));
  }

  // ---- Saved projects ----

  async projects() {
    return this.sql.exec(`${PROJECTS} ORDER BY name COLLATE NOCASE`).toArray().map(withLines);
  }

  async project(id) {
    const [project] = this.sql.exec(`${PROJECTS} WHERE id = ?`, id).toArray();
    if (!project) return null;
    const logos = this.sql.exec("SELECT png FROM project_logos WHERE project_id = ? ORDER BY rowid", id).toArray();
    const [plan] = this.sql.exec("SELECT jpeg FROM project_plans WHERE project_id = ?", id).toArray();
    return { ...withLines(project), logos: logos.map(({ png }) => png), plan: plan?.jpeg ?? null };
  }

  // Saving a name that is already there changes that project. Only the person who saved it
  // and the owner may do that, choose its lines or remove it; these return false for anyone else.
  async saveProject(userId, isOwner, { name, location, groups, logos, plan }) {
    const find = () => this.sql.exec("SELECT id, user_id FROM projects WHERE name = ?", name).toArray()[0];
    const earlier = find();
    if (earlier && earlier.user_id !== userId && !isOwner) return false;
    if (earlier) {
      this.sql.exec("UPDATE projects SET name = ?, location = ?, group_id = ? WHERE id = ?", name, location, groups.join(","), earlier.id);
      this.dropImages(earlier.id);
    } else {
      this.sql.exec("INSERT INTO projects (user_id, name, location, group_id) VALUES (?, ?, ?, ?)", userId, name, location, groups.join(","));
    }
    const { id } = find();
    for (const png of logos) this.sql.exec("INSERT INTO project_logos (project_id, png) VALUES (?, ?)", id, png);
    if (plan) this.sql.exec("INSERT INTO project_plans (project_id, jpeg) VALUES (?, ?)", id, plan);
    return true;
  }

  dropImages(projectId) {
    for (const table of ["project_logos", "project_plans"]) this.sql.exec(`DELETE FROM ${table} WHERE project_id = ?`, projectId);
  }

  async setLines(userId, isOwner, id, names) {
    if (!this.mayChange(userId, isOwner, id)) return false;
    this.sql.exec("INSERT OR REPLACE INTO project_lines (project_id, line_names) SELECT id, ? FROM projects WHERE id = ?", JSON.stringify(names), id);
    return true;
  }

  async removeProject(userId, isOwner, id) {
    if (!this.mayChange(userId, isOwner, id)) return false;
    this.sql.exec("DELETE FROM projects WHERE id = ?", id);
    this.sql.exec("DELETE FROM project_lines WHERE project_id = ?", id);
    this.dropImages(id);
    return true;
  }

  // Also true for a project that is gone
  mayChange(userId, isOwner, id) {
    const [project] = this.sql.exec("SELECT user_id FROM projects WHERE id = ?", id).toArray();
    return !project || project.user_id === userId || isOwner;
  }

  // ---- Report numbers ----

  async last(scope) {
    return (await this.store.get(`last:${scope}`)) ?? "";
  }

  // Reserves a number for one report. A corrected report may use its number again.
  async claim(scope, number, reportId) {
    const key = `number:${scope}:${number}`;
    const owner = await this.store.get(key);
    if (owner === undefined) {
      await this.store.put(key, reportId);
      await this.store.put(`last:${scope}`, number);
    }
    return owner === undefined || owner === reportId;
  }

  // The number before the next free one, when this one is taken
  async lastBefore(scope, number) {
    for (;;) {
      const next = nextNumber(number);
      if (next === number || (await this.store.get(`number:${scope}:${next}`)) === undefined) return number;
      number = next;
    }
  }

  // The last number of everything that counts this user's reports, also of each project that they know: [scope, last]
  async numbers(userId, groupIds) {
    const names = this.sql.exec(
      `SELECT name FROM projects UNION SELECT details ->> 'project' FROM reports WHERE ${seenBy(groupIds)}`,
      userId, ...groupIds,
    ).toArray().map(({ name }) => name).filter(projectKey);
    const scopes = [...names.map((name) => scopeOf(name)), ...groupIds.map((id) => scopeOf("", [id])), scopeOf("", [], userId)];
    const found = await this.store.list({ prefix: "last:" });
    return [...new Set(scopes)].map((scope) => [scope, found.get(`last:${scope}`)]).filter(([, last]) => last);
  }

  // Projects have their own numbers since the end of 2026. Once, this counts the reports from before, so that every
  // project goes on from there.
  async countProjects() {
    if (await this.store.get("projectsCounted")) return;
    const reports = this.sql.exec("SELECT id, number, details ->> 'project' AS project FROM reports WHERE number != '' ORDER BY sent_at").toArray();
    const inOrder = (a, b) => a.number.localeCompare(b.number, "en", { numeric: true });
    for (const { id, number, project } of reports.sort(inOrder)) {
      if (projectKey(project)) await this.claim(scopeOf(project), number, id);
    }
    await this.store.put("projectsCounted", true);
  }

  // ---- Uploads ----

  // What is known about an upload: { answer }, or { isBusy } while the bot works on it. For a new one, the work can start.
  async upload(key, isNew) {
    const [known] = this.sql.exec("SELECT at, answer FROM uploads WHERE key = ?", key).toArray();
    if (known?.answer) return { answer: known.answer };
    if (known && Date.now() - known.at < UPLOAD_TIME) return { isBusy: true };
    if (isNew) this.sql.exec("INSERT OR REPLACE INTO uploads (key, at) VALUES (?, ?)", key, Date.now());
    return {};
  }

  // Without an answer the work has failed, and the same upload can be tried again.
  async answerUpload(key, answer) {
    if (answer) this.sql.exec("UPDATE uploads SET answer = ? WHERE key = ?", answer, key);
    else this.sql.exec("DELETE FROM uploads WHERE key = ?", key);
    this.sql.exec("DELETE FROM uploads WHERE at < ?", Date.now() - UPLOADS_KEPT);
  }

  // ---- Sent reports ----

  // Returns when that was.
  async saveReport(r) {
    const now = Date.now();
    this.sql.exec(
      `INSERT OR REPLACE INTO reports (id, user_id, group_id, sent_at, number, title, date, author, file_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id, r.userId, r.groups.join(","), now, r.number, r.title, r.date, r.author, r.fileId, r.details,
    );
    this.sql.exec("DELETE FROM returned WHERE report_id = ?", r.id);
    if ((await this.store.get("origin")) !== r.origin) await this.store.put("origin", r.origin); // the address of the app
    return now;
  }

  async report(id) {
    return this.sql.exec("SELECT * FROM reports WHERE id = ?", id).toArray().map(withGroups)[0] ?? null;
  }

  // ---- The messages with a report ----

  async addPost(id, { chat, message, words }) {
    this.sql.exec("INSERT OR REPLACE INTO posts (chat_id, message_id, report_id, words) VALUES (?, ?, ?, ?)", String(chat), message, id, words);
  }

  // The chats where a report stands
  async chatsWith(id) {
    return this.sql.exec("SELECT DISTINCT chat_id FROM posts WHERE report_id = ?", id).toArray().map(({ chat_id }) => chat_id);
  }

  // A new version was sent: [{ chat, message, words }]. The earlier ones go from those chats, and get a note in all
  // others. In groups they stay as they are while someone still has to sign the new one. (Ids of groups start with "-".)
  async replacePosts(id, sent, isSigned) {
    for (const { chat_id: chat, message_id: message, note, remove } of this.sql.exec("SELECT * FROM posts WHERE report_id = ?", id).toArray()) {
      const here = sent.filter((post) => String(post.chat) === chat);
      if (remove || here.some((post) => post.message === message)) continue;
      if (!here.length && (note || (chat.startsWith("-") && !isSigned))) continue;
      this.sql.exec(
        "UPDATE posts SET note = ?, remove = ?, due_at = ? WHERE chat_id = ? AND message_id = ?", NEWER, here.length ? 1 : 0, Date.now(), chat, message,
      );
    }
    for (const post of sent) await this.addPost(id, post);
    await this.setNextAlarm();
  }

  // Its author takes a report back from everyone else, and keeps it. Resolves to whether it still stands in a chat.
  async takeBack(id) {
    const { user_id: author } = await this.report(id);
    const [own, now] = [String(author), Date.now()];
    this.sql.exec("UPDATE posts SET note = ?, due_at = ? WHERE report_id = ? AND chat_id = ?", YOU_TOOK_BACK, now, id, own);
    this.sql.exec("UPDATE posts SET note = ?, remove = 1, due_at = ? WHERE report_id = ? AND chat_id != ?", TAKEN_BACK, now, id, own);
    this.sql.exec("UPDATE reports SET group_id = '' WHERE id = ?", id);
    await this.dropCheck(id);
    const left = await this.clearPosts();
    await this.setNextAlarm();
    return left.some((post) => post.report_id === id && post.chat_id !== own);
  }

  // Resolves to the messages that are still there.
  async clearPosts() {
    const due = this.sql.exec("SELECT * FROM posts WHERE due_at <= ? ORDER BY remove DESC, due_at LIMIT ?", Date.now(), POSTS_AT_ONCE).toArray();
    for (const { chat_id, message_id, remove } of due) { // before it is done, so that it is not done twice
      this.sql.exec(`${remove ? "DELETE FROM posts" : "UPDATE posts SET due_at = NULL"} WHERE chat_id = ? AND message_id = ?`, chat_id, message_id);
    }
    const left = await Promise.all(due.map((post) => clearPost(this.env, post)));
    return due.filter((_, i) => left[i]);
  }

  // ---- Reports that wait for a signature ----

  async askCheck({ id, userId, name, messageId, groups, data, origin }) {
    this.sql.exec(
      "INSERT OR REPLACE INTO checks (report_id, user_id, name, message_id, group_id, asked_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id, userId, name, messageId, groups.join(","), Date.now(), data,
    );
    this.sql.exec("INSERT OR REPLACE INTO reminders (report_id, due_at, origin) VALUES (?, ?, ?)", id, Date.now() + DAY, origin);
    await this.setNextAlarm();
  }

  async setNextAlarm() {
    const [{ next }] = this.sql.exec(
      "SELECT min(due_at) AS next FROM (SELECT due_at FROM reminders UNION ALL SELECT due_at FROM questions UNION ALL SELECT due_at FROM posts)",
    ).toArray();
    const evening = await this.store.get("eveningDue");
    if (next || evening) await this.store.setAlarm(Math.min(next ?? evening, evening ?? next));
  }

  // Cloudflare calls this at the time of the alarm.
  async alarm() {
    if ((await this.store.get("eveningDue")) <= Date.now()) {
      await this.tellOwner().catch((err) => console.error("owner not told", err));
      await this.setNextAlarm(); // anything else comes in an alarm of its own, because this can take many calls
      return;
    }
    const due = this.sql.exec("SELECT * FROM reminders WHERE due_at <= ? ORDER BY due_at LIMIT ?", Date.now(), REMINDERS_AT_ONCE).toArray();
    for (const { report_id: id, origin } of due) {
      this.sql.exec("DELETE FROM reminders WHERE report_id = ?", id); // before it is sent, so that nobody is reminded twice
      const [check, report] = [await this.check(id), await this.report(id)];
      if (check && report) await remind(this.env, check, report, origin);
    }
    await this.askQuestions();
    await this.clearPosts();
    await this.setNextAlarm();
  }

  // ---- Photos from the chat ----

  // Each photo of an album comes on its own, so the bot waits until no more arrive.
  async addPhoto({ userId, messageId, fileId, caption, origin }) {
    const now = Date.now();
    this.sql.exec("DELETE FROM inbox WHERE sent_at < ?", now - PHOTOS_KEPT);
    // Telegram sends a message again if it had no answer in time.
    if (this.sql.exec("SELECT 1 FROM inbox WHERE user_id = ? AND message_id = ?", userId, messageId).toArray().length) return;
    this.sql.exec(
      "INSERT INTO inbox (user_id, message_id, file_id, caption, sent_at) VALUES (?, ?, ?, ?, ?)", userId, messageId, fileId, caption, now,
    );
    this.sql.exec(
      "INSERT INTO questions (user_id, due_at, origin) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET due_at = excluded.due_at, origin = excluded.origin",
      userId, now + QUIET, origin,
    );
    await this.setNextAlarm();
  }

  async askQuestions() {
    const due = this.sql.exec("SELECT * FROM questions WHERE due_at <= ? ORDER BY due_at LIMIT ?", Date.now(), QUESTIONS_AT_ONCE).toArray();
    for (const { user_id: userId, message_id: earlier, origin } of due) {
      this.sql.exec("UPDATE questions SET due_at = NULL, message_id = NULL WHERE user_id = ?", userId);
      const [{ count }] = this.sql.exec("SELECT count(*) AS count FROM inbox WHERE user_id = ?", userId).toArray();
      if (!count) continue;
      try {
        const asked = await askForProject(this.env, userId, { count, projects: await this.projectsFor(userId), earlier, origin });
        this.sql.exec("UPDATE questions SET message_id = ? WHERE user_id = ?", asked, userId);
      } catch (err) {
        console.error("question not asked", err);
      }
    }
  }

  // The saved projects, with those of the user's latest reports first
  async projectsFor(userId) {
    const used = this.sql.exec(
      "SELECT lower(details ->> 'project') AS name FROM reports WHERE user_id = ? GROUP BY name ORDER BY max(sent_at) DESC", userId,
    ).toArray().map(({ name }) => name);
    const place = ({ name }) => (used.includes(name.toLowerCase()) ? used.indexOf(name.toLowerCase()) : used.length);
    return (await this.projects()).sort((a, b) => place(a) - place(b));
  }

  async lastTitle(userId, project) {
    const [report] = this.sql.exec(
      `SELECT title FROM reports WHERE user_id = ? AND lower(details ->> 'project') = ? AND details ->> '$.copy' IS NULL
       ORDER BY sent_at DESC LIMIT 1`, userId, project.toLowerCase(),
    ).toArray();
    return report?.title ?? "";
  }

  async photosOf(userId) {
    return this.sql.exec("SELECT message_id, file_id, caption FROM inbox WHERE user_id = ? ORDER BY message_id LIMIT ?", userId, MAX_PHOTOS).toArray();
  }

  // These photos are in a report now. If there are more, the bot asks again. Returns the id of the last question.
  async usePhotos(userId, messageIds) {
    for (const id of messageIds.slice(0, MAX_PHOTOS)) this.sql.exec("DELETE FROM inbox WHERE user_id = ? AND message_id = ?", userId, id);
    const [question] = this.sql.exec("SELECT message_id FROM questions WHERE user_id = ?", userId).toArray();
    const [{ count }] = this.sql.exec("SELECT count(*) AS count FROM inbox WHERE user_id = ?", userId).toArray();
    this.sql.exec("UPDATE questions SET message_id = NULL, due_at = ? WHERE user_id = ?", count ? Date.now() + QUIET : null, userId);
    await this.setNextAlarm();
    return question?.message_id ?? null;
  }

  async dropPhotos(userId) {
    this.sql.exec("DELETE FROM inbox WHERE user_id = ?", userId);
    this.sql.exec("DELETE FROM questions WHERE user_id = ?", userId);
  }

  async check(id) {
    return this.sql.exec("SELECT * FROM checks WHERE report_id = ?", id).toArray().map(withGroups)[0] ?? null;
  }

  async dropCheck(id) {
    this.sql.exec("DELETE FROM checks WHERE report_id = ?", id);
    this.sql.exec("DELETE FROM reminders WHERE report_id = ?", id);
  }

  // The report was not signed: { name, note, groups } says who wants what changed, and where it was to go.
  async returnCheck(id, note) {
    const { name, groups } = await this.check(id);
    this.sql.exec("INSERT OR REPLACE INTO returned (report_id, name, note, group_id) VALUES (?, ?, ?, ?)", id, name, note, groups.join(","));
    await this.dropCheck(id);
  }

  async returned(id) {
    return this.sql.exec("SELECT name, note, group_id FROM returned WHERE report_id = ?", id).toArray().map(withGroups)[0] ?? null;
  }

  // Keeps a check for the request that sends the signed report, so that it cannot be sent twice. Returns null if
  // another one has it, or if the person signed another version than the latest.
  async holdCheck(id, userId, askedAt) {
    const check = await this.check(id);
    if (!check || check.user_id !== userId || check.asked_at !== askedAt || Date.now() - check.held_at < MINUTE) return null;
    this.sql.exec("UPDATE checks SET held_at = ? WHERE report_id = ?", Date.now(), id);
    return check;
  }

  async releaseCheck(id) {
    this.sql.exec("UPDATE checks SET held_at = 0 WHERE report_id = ?", id);
  }

  // The signed PDF takes the place of the one without the signature.
  async finishCheck(id, fileId, groups) {
    this.sql.exec("UPDATE reports SET file_id = ?, group_id = ?, sent_at = ? WHERE id = ?", fileId, groups.join(","), Date.now(), id);
    await this.dropCheck(id);
  }

  // The user's own reports and those posted in their groups, newest first. With words,
  // only the reports that have all of them.
  async reports(userId, groupIds, before, limit, words = []) {
    return this.sql.exec(
      `SELECT id, user_id, group_id, sent_at, number, title, date, author, details ->> 'project' AS project,
         coalesce(json_array_length(details, '$.photos'), 0) AS photos,
         (SELECT name FROM checks WHERE report_id = reports.id) AS waiting,
         (SELECT json_object('name', name, 'note', note) FROM returned WHERE report_id = reports.id) AS returned,
         EXISTS (SELECT 1 FROM posts WHERE report_id = reports.id AND chat_id != cast(reports.user_id AS TEXT)) AS elsewhere,
         details ->> '$.copy' IS NOT NULL AS copy, details ->> '$.joined' IS NOT NULL AS joined, title || author || details GLOB '*[\u1780-\u17ff]*' AS khmer FROM reports
       WHERE ${seenBy(groupIds)} AND sent_at < ?
       ${words.map(() => `AND instr(${SEARCHED}, lower(?)) > 0`).join(" ")} ORDER BY sent_at DESC LIMIT ?`,
      userId, ...groupIds, before, ...words, limit,
    ).toArray().map(withGroups);
  }
}
