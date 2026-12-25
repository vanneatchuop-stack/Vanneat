export { Directory } from "./directory.js";

const MAX_PDF_BYTES = 20 * 1024 * 1024;
const LOGIN_MAX_AGE = 24 * 60 * 60; // seconds
const MAX_GROUP_CHECKS = 40; // Cloudflare's free plan allows 50 outgoing calls per request

// Everything in public/ (the mini app) is served before this code runs.
export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (request.method === "POST" && pathname === "/webhook") return webhook(request, env, origin);
    if (request.method === "POST" && pathname.startsWith("/api/")) {
      if (!env.TELEGRAM_BOT_TOKEN) return new Response("The bot is not set up yet.", { status: 503 });
      const user = await verifyUser(request.headers.get("x-init-data"), env.TELEGRAM_BOT_TOKEN);
      if (!user) {
        return new Response("Your session has expired. Close this and open it again from the chat.", { status: 401 });
      }
      if (pathname === "/api/setup") return setup(env, user);
      if (pathname === "/api/report") return report(request, env, user);
    }
    return new Response("Not found", { status: 404 });
  },
};

const directory = (env) => env.DIRECTORY.getByName("main");

// ---- Messages from Telegram ----

async function webhook(request, env, origin) {
  if (
    !env.WEBHOOK_SECRET ||
    request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = await request.json();
  try {
    if (update.my_chat_member) await membershipChanged(env, update.my_chat_member);
    else if (update.message?.chat.type === "private") await greet(env, update.message, origin);
    else if (update.message) await groupMessage(env, update.message);
  } catch (err) {
    console.error("update failed", err);
  }
  return new Response("ok");
}

const isGroup = (chat) => chat.type === "group" || chat.type === "supergroup";
const isPresent = (member) =>
  ["creator", "administrator", "member"].includes(member.status) ||
  (member.status === "restricted" && member.is_member);

// The bot was added to a group or removed from one.
async function membershipChanged(env, { chat, new_chat_member }) {
  if (!isGroup(chat)) return;
  if (isPresent(new_chat_member)) await directory(env).setGroup(chat.id, chat.title);
  else await directory(env).removeGroup(chat.id);
}

async function greet(env, message, origin) {
  await telegram(env, "sendMessage", {
    chat_id: message.chat.id,
    text: "Tap the button to create a site report.\nសូមចុចប៊ូតុងដើម្បីបង្កើតរបាយការណ៍ការដ្ឋាន។",
    reply_markup: {
      inline_keyboard: [[{ text: "Create report / បង្កើតរបាយការណ៍", web_app: { url: `${origin}/` } }]],
    },
  });
}

async function groupMessage(env, message) {
  const { chat } = message;
  if (!isGroup(chat)) return;
  if (message.migrate_to_chat_id) {
    await directory(env).moveGroup(chat.id, message.migrate_to_chat_id, chat.title);
    return;
  }
  await directory(env).setGroup(chat.id, chat.title); // also picks up a new title
  if (message.text?.startsWith("/start")) {
    await telegram(env, "sendMessage", {
      chat_id: chat.id,
      text: "This group can now receive site reports. Choose it under “Also send to group” in the app.\n" +
        "ក្រុមនេះអាចទទួលរបាយការណ៍ការដ្ឋានបានហើយ។ សូមជ្រើសរើសក្រុមនេះនៅក្នុងកម្មវិធី។",
      reply_markup: {
        inline_keyboard: [[{ text: "Open the bot / បើក bot", url: `https://t.me/${await botName(env)}` }]],
      },
    });
  }
}

// ---- Requests from the mini app ----

// What the app needs when it opens: the user's groups and the last report numbers.
async function setup(env, user) {
  const known = (await directory(env).groups()).slice(0, MAX_GROUP_CHECKS);
  const allowed = await Promise.all(known.map((group) => isMember(env, group.id, user.id)));
  const groups = await Promise.all(known.filter((_, i) => allowed[i]).map(async (group) => ({
    ...group,
    last: await directory(env).last(`group:${group.id}`),
  })));
  return Response.json({
    bot: await botName(env),
    last: await directory(env).last(`user:${user.id}`),
    groups: groups.sort((a, b) => a.title.localeCompare(b.title)),
  });
}

async function isMember(env, chatId, userId) {
  try {
    return isPresent(await telegram(env, "getChatMember", { chat_id: chatId, user_id: userId }));
  } catch {
    return false; // Telegram would not say, so do not show the group
  }
}

// Receives the finished PDF, sends it to the user's own chat and then to their group.
async function report(request, env, user) {
  if (Number(request.headers.get("content-length")) > MAX_PDF_BYTES) return tooLarge();
  const pdf = await request.arrayBuffer();
  if (pdf.byteLength > MAX_PDF_BYTES) return tooLarge();
  const info = readInfo(request.headers.get("x-report"));
  if (!info || new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") {
    return new Response("That is not a report.", { status: 400 });
  }
  const { id, number, title, date, group } = info;
  if (group && !(await isMember(env, group, user.id))) {
    return new Response("You are not in that group.", { status: 403 });
  }
  const scope = group ? `group:${group}` : `user:${user.id}`;
  if (number && !(await directory(env).claim(scope, number, id))) {
    return Response.json({ last: await directory(env).last(scope) }, { status: 409 });
  }

  const form = new FormData();
  form.set("chat_id", String(user.id));
  form.set("document", new Blob([pdf], { type: "application/pdf" }), fileName([number, title, date]));
  let message;
  try {
    message = await telegram(env, "sendDocument", form);
  } catch (err) {
    console.error("send failed", err);
    return new Response("Telegram did not accept the report. Send /start to the bot, then try again.", { status: 502 });
  }

  let posted = false;
  if (group) {
    try {
      await telegram(env, "sendDocument", {
        chat_id: group,
        document: message.document.file_id,
        caption: [title, number].filter(Boolean).join("\n"),
      });
      posted = true;
    } catch (err) {
      console.error("group post failed", err);
    }
  }
  return Response.json({ posted, last: await directory(env).last(scope) });
}

const tooLarge = () => new Response("The report is too large. Use fewer photos.", { status: 413 });

// The report's details travel in a header, next to the PDF itself.
function readInfo(header) {
  try {
    const info = JSON.parse(decodeURIComponent(header));
    const text = (key, max) => String(info[key] ?? "").trim().slice(0, max);
    return {
      id: text("id", 64), number: text("number", 40), title: text("title", 200),
      date: text("date", 10), group: text("group", 32),
    };
  } catch {
    return null;
  }
}

function fileName(parts) {
  const name = parts.filter(Boolean).join(" ").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").trim();
  return `${[...name].slice(0, 80).join("") || "site_report"}.pdf`;
}

// Checks Telegram's signature on the mini app's launch data.
// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
async function verifyUser(initData, token) {
  const params = new URLSearchParams(initData ?? "");
  const hash = params.get("hash") ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete("hash");
  const age = Date.now() / 1000 - Number(params.get("auth_date"));
  if (!(age < LOGIN_MAX_AGE)) return null;

  const encode = (s) => new TextEncoder().encode(s);
  const hmacKey = (raw, usage) =>
    crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, [usage]);
  const secret = await crypto.subtle.sign("HMAC", await hmacKey(encode("WebAppData"), "sign"), encode(token));
  const signed = [...params].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const signature = Uint8Array.from(hash.match(/../g), (h) => parseInt(h, 16));
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), signature, encode(signed));
  return valid ? JSON.parse(params.get("user") ?? "null") : null;
}

// ---- Telegram ----

const botNames = new Map(); // token -> username, kept while this Worker instance lives
async function botName(env) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!botNames.has(token)) botNames.set(token, (await telegram(env, "getMe", {})).username);
  return botNames.get(token);
}

async function telegram(env, method, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "content-type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}
