import { DurableObject } from "cloudflare:workers";

// One shared object that remembers which groups the bot is in and which report
// numbers are taken. Numbers are counted per scope: a group, or one user's own chat.
export class Directory extends DurableObject {
  store = this.ctx.storage;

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
}
