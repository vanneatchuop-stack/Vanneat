const MAX_PDF_BYTES = 20 * 1024 * 1024;
const LOGIN_MAX_AGE = 24 * 60 * 60; // seconds

// Everything in public/ (the mini app) is served before this code runs.
export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (request.method === "POST" && pathname === "/webhook") return webhook(request, env, origin);
    if (request.method === "POST" && pathname === "/api/report") return report(request, env);
    return new Response("Not found", { status: 404 });
  },
};

// Telegram calls this for each message; the bot answers with a button that opens the app.
async function webhook(request, env, origin) {
  if (
    !env.WEBHOOK_SECRET ||
    request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  const { message } = await request.json();
  try {
    // Telegram only allows mini app buttons in private chats.
    if (message?.chat.type === "private") {
      await telegram(env, "sendMessage", {
        chat_id: message.chat.id,
        text: "Tap the button to create a site report.\nសូមចុចប៊ូតុងដើម្បីបង្កើតរបាយការណ៍ការដ្ឋាន។",
        reply_markup: {
          inline_keyboard: [[{ text: "Create report / បង្កើតរបាយការណ៍", web_app: { url: `${origin}/` } }]],
        },
      });
    } else if (message?.text?.startsWith("/start")) {
      await telegram(env, "sendMessage", {
        chat_id: message.chat.id,
        text: "Message me privately to create a report.\nសូមផ្ញើសារមកខ្ញុំដោយផ្ទាល់ដើម្បីបង្កើតរបាយការណ៍។",
      });
    }
  } catch (err) {
    console.error("reply failed", err);
  }
  return new Response("ok");
}

// Receives the finished PDF from the mini app and sends it to that user's chat.
async function report(request, env) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    return new Response("The bot is not set up yet.", { status: 503 });
  }
  const user = await verifyUser(request.headers.get("x-init-data"), env.TELEGRAM_BOT_TOKEN);
  if (!user) {
    return new Response("Your session has expired. Close this and open it again from the chat.", { status: 401 });
  }
  if (Number(request.headers.get("content-length")) > MAX_PDF_BYTES) {
    return new Response("The report is too large. Use fewer photos.", { status: 413 });
  }
  const pdf = await request.arrayBuffer();
  if (pdf.byteLength > MAX_PDF_BYTES) {
    return new Response("The report is too large. Use fewer photos.", { status: 413 });
  }
  if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") {
    return new Response("That is not a PDF.", { status: 400 });
  }

  const form = new FormData();
  form.set("chat_id", String(user.id));
  form.set("document", new Blob([pdf], { type: "application/pdf" }), fileName(request.headers.get("x-file-name")));
  try {
    await telegram(env, "sendDocument", form);
  } catch (err) {
    console.error("send failed", err);
    return new Response("Telegram did not accept the report. Send /start to the bot, then try again.", { status: 502 });
  }
  return new Response("ok");
}

function fileName(header) {
  let name = "";
  try {
    name = decodeURIComponent(header ?? "").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").trim();
  } catch {} // badly encoded: use the default name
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
