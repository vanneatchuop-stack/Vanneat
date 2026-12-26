const MAX_POSTS = 15; // Cloudflare's free plan allows 50 outgoing calls per request

export async function telegram(env, method, body) {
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

const botNames = new Map(); // token -> username, kept while this Worker instance lives
export async function botName(env) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!botNames.has(token)) botNames.set(token, (await telegram(env, "getMe", {})).username);
  return botNames.get(token);
}

export const fullName = (user) => [user.first_name, user.last_name].filter(Boolean).join(" ");

// What stands below a report in a chat
export const captionOf = (title, project, number) =>
  [title, [project, number].filter(Boolean).join("  |  ")].filter(Boolean).join("\n");

export const pdfFile = (pdf) => new Blob([pdf], { type: "application/pdf" });

// Posts a PDF in groups, and returns the ones where it worked.
export async function post(env, groups, fileId, words) {
  const posted = await Promise.all(groups.map(async (group, i) => {
    if (i >= MAX_POSTS) return false;
    try {
      await telegram(env, "sendDocument", { chat_id: group, document: fileId, caption: words });
      return true;
    } catch (err) {
      console.error("group post failed", err);
      return false;
    }
  }));
  return groups.filter((_, i) => posted[i]);
}

// A file that Telegram keeps
export const storedPdf = (env, fileId) => storedFile(env, fileId, "application/pdf");
export async function storedFile(env, fileId, type) {
  try {
    const { file_path } = await telegram(env, "getFile", { file_id: fileId });
    const file = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${file_path}`);
    if (!file.ok) throw new Error(`file download failed: ${file.status}`);
    return new Response(file.body, { headers: { "content-type": type } });
  } catch (err) {
    console.error("no file", err);
    return new Response("Telegram could not provide the file.", { status: 502 });
  }
}
