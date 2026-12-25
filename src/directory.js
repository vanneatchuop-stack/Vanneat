import { DurableObject } from "cloudflare:workers";

// One shared object that remembers the bot's owner, the groups the owner connected
// (their members are the team), which report numbers are taken and what was sent.
// Numbers are counted per scope: a group, or one user's own chat.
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
    this.sql.exec("CREATE INDEX IF NOT EXISTS reports_by_group ON reports (group_id, sent_at)");
  }

  async owner() {
    return this.store.get("owner");
  }

  // Each code works once. A new code lets someone else take over as owner.
  async claimOwner(userId, code) {
    if ((await this.store.get("ownerCode")) === code) return false;
    await this.store.put("ownerCode", code);
    await this.store.put("owner", userId);
    return true;
  }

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
    this.sql.exec("UPDATE reports SET group_id = ? WHERE group_id = ?", String(to), String(from));
  }

  async groups() {
    const found = await this.store.list({ prefix: "group:" });
    return [...found].map(([key, title]) => ({ id: key.slice("group:".length), title }));
  }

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

  // ---- Sent reports ----

  async saveReport(r) {
    this.sql.exec(
      `INSERT OR REPLACE INTO reports (id, user_id, group_id, sent_at, number, title, date, author, file_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id, r.userId, r.group, Date.now(), r.number, r.title, r.date, r.author, r.fileId, r.details,
    );
  }

  async report(id) {
    return this.sql.exec("SELECT * FROM reports WHERE id = ?", id).toArray()[0] ?? null;
  }

  // The user's own reports and those posted in their groups, newest first.
  async reports(userId, groupIds, before, limit) {
    const marks = groupIds.map(() => "?").join(", ");
    return this.sql.exec(
      `SELECT id, user_id, group_id, sent_at, number, title, date, author FROM reports
       WHERE (user_id = ? OR group_id IN (${marks})) AND sent_at < ? ORDER BY sent_at DESC LIMIT ?`,
      userId, ...groupIds, before, limit,
    ).toArray();
  }
}
