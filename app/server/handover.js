import { DRAFT_START } from "../shared/draft-file.js";
import { captionOf, storedFile, telegram } from "./telegram.js";
import { readUpload } from "./upload.js";

// An unfinished report goes to the user's own chat as a file, and the button below it opens it on another device.
// Nothing of it is kept here: the address of the button says which file it is, signed for this user.
export async function handover(request, env, user, pathname, origin) {
  if (pathname === "/api/draft") return toChat(request, env, user, origin);
  if (pathname === "/api/draft/open") return fromChat(request, env, user);
  return new Response("Not found", { status: 404 });
}

const HOW = "To go on with it on another device, open this chat there and tap the button.\n" +
  "ដើម្បីធ្វើបន្តនៅលើឧបករណ៍ផ្សេង សូមបើកការជជែកនេះនៅទីនោះ រួចចុចប៊ូតុង។";

async function toChat(request, env, user, origin) {
  const { refused, info, file } = await readUpload(request, DRAFT_START);
  if (refused) return refused;
  if (!file) return new Response("That is not a report.", { status: 400 });
  const text = (key, max) => String(info?.[key] ?? "").trim().slice(0, max);
  const form = new FormData();
  form.set("chat_id", String(user.id));
  form.set("document", new Blob([file], { type: "application/octet-stream" }), "unfinished-report.data");
  form.set("disable_content_type_detection", "true");
  form.set("caption", ["Unfinished report / របាយការណ៍មិនទាន់រួច", captionOf(text("title", 200), text("project", 100)), "", HOW].join("\n"));
  let sent;
  try {
    sent = await telegram(env, "sendDocument", form);
    const query = new URLSearchParams({ continue: sent.document.file_id, key: await signatureOf(env, user, sent.document.file_id) });
    await telegram(env, "editMessageReplyMarkup", {
      chat_id: user.id, message_id: sent.message_id,
      reply_markup: { inline_keyboard: [[{ text: "Go on / ធ្វើបន្ត", web_app: { url: `${origin}/?${query}` } }]] },
    });
  } catch (err) {
    console.error("unfinished report not sent", err);
    // Without its button, the file is of no use.
    if (sent) await telegram(env, "deleteMessage", { chat_id: user.id, message_id: sent.message_id }).catch(() => {});
    return new Response("Telegram did not accept the report.", { status: 502 });
  }
  return new Response("{}", { headers: { "content-type": "application/json" } });
}

async function fromChat(request, env, user) {
  const { file, key } = await request.json().catch(() => ({}));
  if (!file || !(await isSigned(env, user, String(file), String(key)))) return new Response("Report not found.", { status: 404 });
  return storedFile(env, String(file), "application/octet-stream");
}

// ---- The signature, which only fits this file and this user ----

const encode = (text) => new TextEncoder().encode(text);
const keyFor = (env, usage) =>
  crypto.subtle.importKey("raw", encode(`unfinished report ${env.TELEGRAM_BOT_TOKEN}`), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

async function signatureOf(env, user, fileId) {
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", await keyFor(env, "sign"), encode(`${user.id} ${fileId}`)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function isSigned(env, user, fileId, key) {
  if (!/^[0-9a-f]{64}$/.test(key)) return false;
  const bytes = Uint8Array.from(key.match(/../g), (hex) => parseInt(hex, 16));
  return crypto.subtle.verify("HMAC", await keyFor(env, "verify"), bytes, encode(`${user.id} ${fileId}`));
}
