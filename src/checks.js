import { fileName } from "../shared/file-name.js";
import { directory } from "./directory.js";
import { signButton } from "./reminders.js";
import { captionOf, pdfFile, post, storedPdf, telegram } from "./telegram.js";
import { readUpload } from "./upload.js";

// Reports that someone else on the team checks and signs, on their own phone.
const MAX_NOTE = 300;

// Whether this person has started the bot and not blocked it. They notice nothing of this.
export async function canReach(env, userId) {
  try {
    await telegram(env, "sendChatAction", { chat_id: userId, action: "upload_document" });
    return true;
  } catch (err) {
    console.error("person not reached", err);
    return false;
  }
}

// Sends the person a report with a button that opens it in the app. Returns the id of the message.
export async function askToSign(env, userId, fileId, words, author, id, origin) {
  const { message_id } = await telegram(env, "sendDocument", {
    chat_id: userId, document: fileId,
    caption: `${words}\n\n${author} asks you to check and sign this report.\n${author} សុំឱ្យអ្នកពិនិត្យ និងចុះហត្ថលេខាលើរបាយការណ៍នេះ។`,
    reply_markup: signButton(origin, id),
  });
  return message_id;
}

// Takes the button away from an earlier request to sign this report, if it is still waiting.
export async function withdraw(env, id) {
  const check = await directory(env).check(id);
  if (!check) return;
  await directory(env).dropCheck(id);
  await telegram(env, "editMessageCaption", {
    chat_id: check.user_id, message_id: check.message_id,
    caption: "There is a newer version of this report.\nមានកំណែថ្មីនៃរបាយការណ៍នេះ។",
  }).catch((err) => console.error("request not withdrawn", err));
}

// The person who was asked opens the report. They sign it and send it on, or send it back with a note.
export async function checkedReport(request, env, ctx, user, pathname) {
  if (pathname === "/api/check/sign") {
    const { refused, info, pdf } = await readUpload(request);
    if (refused) return refused;
    const answer = signed(env, user, info, pdf);
    ctx?.waitUntil(answer); // also if the app is closed meanwhile
    return answer;
  }
  const { id, version, note } = await request.json().catch(() => ({}));
  if (pathname === "/api/check/return") return sendBack(env, user, { id, version, note }, new URL(request.url).origin);
  const check = id ? await directory(env).check(String(id)) : null;
  const found = check?.user_id === user.id && (await directory(env).report(check.report_id));
  if (!found) return new Response("There is nothing to sign.", { status: 404 });
  if (pathname === "/api/check/pdf") return storedPdf(env, found.file_id);
  if (pathname !== "/api/check/details") return new Response("Not found", { status: 404 });
  const titles = new Map((await directory(env).groups()).map((g) => [g.id, g.title]));
  const { language, logos, author, signature, at, suffix } = JSON.parse(check.data);
  const { number, title, date, details } = found;
  return Response.json({
    ...JSON.parse(details), id: found.id, number, title, date, author, language, logos, suffix,
    from: found.author, // the author's name, also if it is not in the report
    signatures: { author: signature && { strokes: signature, at } },
    version: check.asked_at, groups: check.groups.map((group) => titles.get(group)).filter(Boolean),
  });
}

const ALREADY = "This is signed already, or there is a newer version.";

// The author gets the note, with a button that opens the report. It is only sent back if they could be told.
async function sendBack(env, user, { id, version, note }, origin) {
  const wanted = String(note ?? "").trim().slice(0, MAX_NOTE);
  if (!wanted) return new Response("The note says what to change.", { status: 400 });
  const check = await directory(env).holdCheck(String(id), user.id, Number(version));
  if (!check) return new Response(ALREADY, { status: 409 });
  const { user_id, number, title, details } = await directory(env).report(check.report_id);
  const words = captionOf(title, JSON.parse(details).project, number);
  try {
    await telegram(env, "sendMessage", {
      chat_id: user_id,
      text: `${words}\n\n${check.name} sent this report back:\n${check.name} បានបញ្ជូនរបាយការណ៍នេះត្រឡប់មកវិញ៖\n\n“${wanted}”`,
      reply_markup: {
        inline_keyboard: [[{ text: "Correct it / កែរបាយការណ៍", web_app: { url: `${origin}/?edit=${encodeURIComponent(check.report_id)}` } }]],
      },
    });
  } catch (err) {
    console.error("author not told", err);
    await directory(env).releaseCheck(check.report_id);
    return new Response("The bot cannot write to the person who made the report.", { status: 424 });
  }
  await directory(env).returnCheck(check.report_id, wanted);
  await telegram(env, "editMessageCaption", {
    chat_id: check.user_id, message_id: check.message_id,
    caption: `${words}\n\nYou sent this report back:\nអ្នកបានបញ្ជូនរបាយការណ៍នេះត្រឡប់៖\n\n“${wanted}”`,
  }).catch((err) => console.error("request not updated", err));
  return Response.json({});
}

// The signed PDF takes the place of the request, and then goes to the groups and to the author.
async function signed(env, user, { id, version }, pdf) {
  const check = await directory(env).holdCheck(String(id), user.id, Number(version));
  if (!check) return new Response(ALREADY, { status: 409 });
  const { user_id, number, title, date, details } = await directory(env).report(check.report_id);
  const { project, checker } = JSON.parse(details);
  const words = captionOf(title, project, number);
  const name = fileName({ date, project, title, number }, JSON.parse(check.data).suffix);
  let fileId;
  try {
    fileId = await replaceRequest(env, check, pdf, name, `${words}\n\nYou signed this report.\nអ្នកបានចុះហត្ថលេខាលើរបាយការណ៍នេះ។`);
  } catch (err) {
    console.error("signed report not sent", err);
    await directory(env).releaseCheck(check.report_id);
    return new Response("Telegram did not accept the report. Send /start to the bot, then try again.", { status: 502 });
  }
  const signer = checker || check.name;
  const posted = await post(env, check.groups, fileId, `${words}\nChecked by ${signer} / ពិនិត្យដោយ ${signer}`);
  await directory(env).finishCheck(check.report_id, fileId, posted);
  const titles = new Map((await directory(env).groups()).map((g) => [g.id, g.title]));
  const missed = check.groups.filter((group) => !posted.includes(group)).map((group) => titles.get(group) ?? group);
  const names = missed.join(", ");
  const failed = names && `\n\nIt could not be posted in ${names}.\nមិនអាចផ្ញើទៅ ${names} បានទេ។`;
  await telegram(env, "sendDocument", {
    chat_id: user_id, document: fileId, caption: `${words}\n\nSigned by ${check.name}.\n${check.name} បានចុះហត្ថលេខា។${failed}`,
  }).catch((err) => console.error("author not told", err));
  return Response.json({ missed });
}

// Puts the signed PDF in the message with the request, or in a new one if that is gone. Returns its file_id.
async function replaceRequest(env, { user_id, message_id }, pdf, name, words) {
  const form = new FormData();
  form.set("chat_id", String(user_id));
  form.set("message_id", String(message_id));
  form.set("media", JSON.stringify({ type: "document", media: "attach://file", caption: words }));
  form.set("file", pdfFile(pdf), name);
  try {
    return (await telegram(env, "editMessageMedia", form)).document.file_id;
  } catch (err) {
    console.error("request not replaced", err);
  }
  const again = new FormData();
  again.set("chat_id", String(user_id));
  again.set("caption", words);
  again.set("document", pdfFile(pdf), name);
  return (await telegram(env, "sendDocument", again)).document.file_id;
}
