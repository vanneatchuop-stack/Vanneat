import { DurableObject } from "cloudflare:workers";
import { createPdf } from "./pdf.js";

const PHOTO_COUNT = 6;

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/webhook") {
      return new Response("Site report bot is running.");
    }
    if (
      request.method !== "POST" ||
      !env.WEBHOOK_SECRET ||
      request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET
    ) {
      return new Response("Forbidden", { status: 403 });
    }
    const update = await request.json();
    const msg = update.message;
    if (msg?.from) {
      // One conversation per user per chat.
      await env.CONVERSATION.getByName(`${msg.chat.id}:${msg.from.id}`).handle(update);
    }
    return new Response("ok");
  },
};

export class Conversation extends DurableObject {
  queue = Promise.resolve();

  // Messages are handled one at a time, in arrival order.
  handle(update) {
    const run = this.queue.then(() => this.process(update));
    this.queue = run.catch(() => {});
    return run;
  }

  async process({ update_id, message }) {
    const store = this.ctx.storage;
    // Telegram resends an update when a reply is slow; skip repeats.
    if ((await store.get("lastUpdate")) === update_id) return;
    await store.put("lastUpdate", update_id);
    try {
      await this.step(message);
    } catch (err) {
      console.error("update failed", err);
      await this.reply(message, "Something went wrong. Please send that again.");
    }
  }

  async step(msg) {
    const store = this.ctx.storage;
    const command = msg.text?.match(/^\/(\w+)/)?.[1];
    const s = await store.get("state");

    if (command === "start" && !s) {
      await this.reply(msg, "Enter report title:");
      await store.put("state", { step: "title", photos: [], captions: [] });
      return;
    }
    if (!s) return;
    if (command === "cancel") {
      await store.delete("state");
      await this.reply(msg, "Cancelled.");
      return;
    }

    if (s.step === "title" && msg.text && !command) {
      s.title = msg.text;
      s.step = "photo";
      await this.reply(msg, "Send Photo 1");
    } else if (s.step === "photo" && msg.photo) {
      s.photos.push(msg.photo.at(-1).file_id);
      s.step = "caption";
      await this.reply(msg, `Send caption for Photo ${s.photos.length}`);
    } else if (s.step === "caption" && msg.text && !command) {
      s.captions.push(msg.text);
      if (s.photos.length === PHOTO_COUNT) {
        await this.sendReport(msg, s);
        await store.delete("state");
        await this.reply(msg, "PDF generated successfully.");
        return;
      }
      s.step = "photo";
      await this.reply(msg, `Send Photo ${s.photos.length + 1}`);
    } else {
      return;
    }
    await store.put("state", s);
  }

  async sendReport(msg, s) {
    const photos = await Promise.all(s.photos.map((id) => this.download(id)));
    const pdf = await createPdf(s.title, photos, s.captions);
    const form = new FormData();
    form.set("chat_id", String(msg.chat.id));
    form.set("document", new Blob([pdf], { type: "application/pdf" }), "site_report.pdf");
    await this.api("sendDocument", form);
  }

  async download(fileId) {
    const { file_path } = await this.api("getFile", { file_id: fileId });
    const res = await fetch(
      `https://api.telegram.org/file/bot${this.env.TELEGRAM_BOT_TOKEN}/${file_path}`,
    );
    if (!res.ok) throw new Error(`photo download failed: ${res.status}`);
    return res.arrayBuffer();
  }

  reply(msg, text) {
    return this.api("sendMessage", { chat_id: msg.chat.id, text });
  }

  async api(method, body) {
    const isForm = body instanceof FormData;
    const res = await fetch(
      `https://api.telegram.org/bot${this.env.TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: "POST",
        headers: isForm ? undefined : { "content-type": "application/json" },
        body: isForm ? body : JSON.stringify(body),
      },
    );
    const data = await res.json();
    if (!data.ok) throw new Error(`${method}: ${data.description}`);
    return data.result;
  }
}
