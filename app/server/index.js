import { fileName } from "../shared/file-name.js";
import { projectKey, scopeOf } from "../shared/project.js";
import { suggestCaption } from "./caption.js";
import { askToSign, canReach, checkedReport } from "./checks.js";
import { directory } from "./directory.js";
import { sendBook, sendSteps } from "./guide.js";
import { handover } from "./handover.js";
import { collect, forget, imageIn, inbox } from "./inbox.js";
import { botName, captionOf, fullName, groupsWith, isMember, isPresent, pdfFile, post, storedPdf, telegram } from "./telegram.js";
import { translate } from "./translate.js";
import { receive } from "./upload.js";

export { Directory } from "./directory.js";

const LOGIN_MAX_AGE = 24 * 60 * 60; // seconds
const HISTORY_PAGE = 30;
const MOST_AT_ONCE = 200; // sent reports, when the app asks for all since a certain time
const MAX_LOGOS = 3;
const MAX_IMAGE_TEXT = 1_950_000; // characters of base64; a row in the database holds 2 MB
const MAX_LINES = 6; // of a project

// Everything in app/public/ (the mini app) is served before this code runs.
export default {
  async fetch(request, env, ctx) {
    const { pathname, origin } = new URL(request.url);
    if (request.method === "POST" && pathname === "/webhook") return webhook(request, env, origin);
    if (request.method === "POST" && pathname.startsWith("/api/")) {
      if (!env.TELEGRAM_BOT_TOKEN) return new Response("The bot is not set up yet.", { status: 503 });
      const user = await verifyUser(request.headers.get("x-init-data"), env.TELEGRAM_BOT_TOKEN);
      if (!user) {
        return new Response("Your session has expired. Close this and open it again from the chat.", { status: 401 });
      }
      if (!(await mayUse(env, user))) return new Response("This bot is for team members only.", { status: 403 });
      if (pathname === "/api/caption") return suggestCaption(request, env);
      if (pathname === "/api/translate") return translate(request, env);
      if (pathname === "/api/place") return placeName(request);
      if (pathname === "/api/team") return Response.json({ team: await directory(env).team(user.id) });
      if (pathname.startsWith("/api/inbox")) return inbox(request, env, user, pathname);
      if (pathname.startsWith("/api/draft")) return handover(request, env, user, pathname, origin);
      if (pathname.startsWith("/api/check/")) return checkedReport(request, env, ctx, user, pathname);
      if (pathname === "/api/history/takeback") return takeBack(request, env, user);
      const access = { owner: await isOwner(env, user), groups: await groupsOf(env, user) };
      if (pathname === "/api/setup") return setup(env, user, access);
      if (pathname.startsWith("/api/members") && access.owner) return members(request, env, pathname);
      if (pathname.startsWith("/api/projects")) return projects(request, env, user, access, pathname);
      if (pathname === "/api/report") return receive(request, env, ctx, user, (info, pdf) => report(env, user, access, readInfo(info), pdf, origin));
      if (pathname === "/api/history") return history(request, env, user, access);
      if (pathname.startsWith("/api/history/")) return pastReport(request, env, user, access, pathname);
    }
    return new Response("Not found", { status: 404 });
  },
};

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
    if (update.callback_query) await buttonTapped(env, update.callback_query, origin);
    else if (update.my_chat_member) await membershipChanged(env, update.my_chat_member);
    else if (update.message?.chat.type === "private") await greet(env, update.message, origin);
    else if (update.message) await groupMessage(env, update.message);
  } catch (err) {
    console.error("update failed", err);
  }
  return new Response("ok");
}

const isGroup = (chat) => chat.type === "group" || chat.type === "supergroup";

// The bot was added to a group or removed from one. Only the owner can connect a group.
async function membershipChanged(env, { chat, from, new_chat_member }) {
  if (!isGroup(chat)) return;
  if (!isPresent(new_chat_member)) await directory(env).removeGroup(chat.id);
  else if (await isOwner(env, from)) await directory(env).setGroup(chat.id, chat.title);
}

async function greet(env, message, origin) {
  const { chat, from, text } = message;
  const image = imageIn(message);
  if (image && (await mayUse(env, from))) return collect(env, message, image, origin);
  const code = /^\/start own-([\w-]+)$/.exec(text ?? "")?.[1];
  let reply = "Tap the button to create a photo report.\nសូមចុចប៊ូតុងដើម្បីបង្កើតរបាយការណ៍រូបថត។";
  if (code && env.OWNER_CODE && code === env.OWNER_CODE && (await directory(env).claimOwner(from.id, code))) {
    await dropOtherGroups(env, from.id);
    reply = "You are now the owner of this bot. Open the app and tap Members to add the people who may use it.\n" +
      "ឥឡូវនេះអ្នកជាម្ចាស់ bot នេះ។ សូមបើកកម្មវិធី រួចចុច សមាជិក ដើម្បីបន្ថែមអ្នកដែលអាចប្រើវាបាន។";
  } else if (!(await mayUse(env, from))) {
    await telegram(env, "sendMessage", { chat_id: chat.id, text: await askOwner(env, from) });
    return;
  }
  // Someone who starts sees how to make a report in three steps, and someone who asks for help sees everything.
  const [, command] = /^\/(start|help)\b/.exec(text ?? "") ?? [];
  if (command === "start") await sendSteps(env, chat.id, `${reply}\n\n${SEND_PHOTOS}`, appButtons(origin, true), origin);
  else if (command === "help") {
    await sendSteps(env, chat.id, "A report in three steps\nរបាយការណ៍ក្នុង ៣ ជំហាន", appButtons(origin), origin);
    await sendBook(env, chat.id, EVERYTHING, appButtons(origin), origin);
  } else await telegram(env, "sendMessage", { chat_id: chat.id, text: reply, reply_markup: appButtons(origin, true) });
}

const SEND_PHOTOS = "Or send your photos here, and the bot makes a report with them. /help shows more.\n" +
  "ឬផ្ញើរូបថតមកទីនេះ ហើយ bot នឹងបង្កើតរបាយការណ៍ជាមួយវា។ វាយ /help ដើម្បីមើលបន្ថែម។";
// Below the pages, and below the film
const EVERYTHING = [
  "Everything that the app can do, and a sample report\nមុខងារទាំងអស់របស់កម្មវិធី និងគំរូរបាយការណ៍",
  "How to use the app, as a film with sound\nរបៀបប្រើកម្មវិធី ជាវីដេអូមានសំឡេង",
];

const appButtons = (origin, withGuide = false) => ({
  inline_keyboard: [
    [{ text: "Create report / បង្កើតរបាយការណ៍", web_app: { url: `${origin}/` } }],
    ...(withGuide ? [[{ text: "Guide / របៀបប្រើ", callback_data: "guide" }]] : []),
  ],
});

async function buttonTapped(env, query, origin) {
  if (!["guide", "forget"].includes(query.data)) return ownerDecides(env, query, origin);
  if (query.data === "forget") await forget(env, query);
  else if (await mayUse(env, query.from)) await sendBook(env, query.from.id, EVERYTHING, appButtons(origin), origin);
  await telegram(env, "answerCallbackQuery", { callback_query_id: query.id });
}

const TEAM_ONLY = "This bot is for team members only.\nbot នេះសម្រាប់តែក្រុមការងារប៉ុណ្ណោះ។";

// Someone new wants to use the bot: asks the owner, and returns what to tell the person.
async function askOwner(env, user) {
  const owner = await directory(env).owner();
  if (!owner) {
    return "This bot has no owner yet. The owner has to open their own link first.\n" +
      "bot នេះមិនទាន់មានម្ចាស់ទេ។ ម្ចាស់ត្រូវបើកតំណរបស់ខ្លួនជាមុនសិន។";
  }
  const name = fullName(user);
  const state = await directory(env).askToJoin(user.id, user.username, name);
  if (state === "refused") return TEAM_ONLY;
  if (state === "new") {
    try {
      await telegram(env, "sendMessage", {
        chat_id: owner,
        text: `${name} wants to use this bot.\n${name} ចង់ប្រើ bot នេះ។\n\n` +
          [user.username && `@${user.username}`, `ID ${user.id}`].filter(Boolean).join("  |  "),
        reply_markup: {
          inline_keyboard: [[
            { text: "Approve / អនុម័ត", callback_data: `approve:${user.id}` },
            { text: "Reject / បដិសេធ", callback_data: `reject:${user.id}` },
          ]],
        },
      });
    } catch (err) {
      await directory(env).dropRequest(user.id); // so that the next try asks again
      throw err;
    }
  }
  return "Your request was sent to the person who manages this bot. You will get a message here when they answer.\n" +
    "សំណើរបស់អ្នកត្រូវបានផ្ញើទៅអ្នកគ្រប់គ្រង bot ហើយ។ អ្នកនឹងទទួលបានសារនៅទីនេះ ពេលគេឆ្លើយតប។";
}

// The owner tapped Approve or Reject.
async function ownerDecides(env, { id, from, data, message }, origin) {
  const [, answer, user] = /^(approve|reject):(\d+)$/.exec(data ?? "") ?? [];
  if (answer && (await isOwner(env, from))) {
    const userId = Number(user);
    const approved = answer === "approve";
    if (await directory(env).decide(userId, approved)) {
      if (approved) await welcome(env, userId, origin);
      else await telegram(env, "sendMessage", { chat_id: userId, text: TEAM_ONLY }).catch(() => {});
    }
    const result = approved
      ? "✅ Approved / បានអនុម័ត"
      : "❌ Rejected. To let them in later, add their ID under Members.\nបានបដិសេធ។ ដើម្បីអនុញ្ញាតពេលក្រោយ សូមបន្ថែម ID របស់គេនៅក្នុង សមាជិក។";
    // Without reply_markup, the buttons go away.
    await telegram(env, "editMessageText", {
      chat_id: message.chat.id, message_id: message.message_id, text: `${message.text ?? `ID ${userId}`}\n\n${result}`,
    }).catch((err) => console.error("alert not updated", err));
  }
  await telegram(env, "answerCallbackQuery", { callback_query_id: id });
}

// Groups connected before there was an owner only stay if the new owner is in them.
async function dropOtherGroups(env, ownerId) {
  for (const { id } of await directory(env).groups()) {
    if (!(await isMember(env, id, ownerId))) await directory(env).removeGroup(id);
  }
}

async function groupMessage(env, message) {
  const { chat, from, text } = message;
  if (!isGroup(chat)) return;
  const starting = text?.startsWith("/start");
  let connected = await directory(env).hasGroup(chat.id);
  if (connected && message.migrate_to_chat_id) {
    await directory(env).moveGroup(chat.id, message.migrate_to_chat_id, chat.title);
    return;
  }
  if (!connected && starting) connected = await isOwner(env, from);
  if (connected) await directory(env).setGroup(chat.id, chat.title); // also picks up a new title
  if (!starting) return;

  await telegram(env, "sendMessage", connected
    ? {
        chat_id: chat.id,
        text: "Photo reports can now be posted here. Tick this group under “Send to” in the app. The bot's owner decides who can make reports.\n" +
          "ឥឡូវនេះអាចផ្ញើរបាយការណ៍រូបថតមកទីនេះបានហើយ។ សូមជ្រើសរើសក្រុមនេះនៅក្នុងកម្មវិធី។ ម្ចាស់ bot ជាអ្នកកំណត់ថានរណាអាចបង្កើតរបាយការណ៍។",
        reply_markup: {
          inline_keyboard: [[{ text: "Open the bot / បើក bot", url: `https://t.me/${await botName(env)}` }]],
        },
      }
    : {
        chat_id: chat.id,
        text: "Only the bot's owner can connect this group, by sending /start here.\n" +
          "មានតែម្ចាស់ bot ទេដែលអាចភ្ជាប់ក្រុមនេះបាន ដោយផ្ញើ /start នៅទីនេះ។",
      });
}

// ---- Who may use the bot ----

const isOwner = async (env, user) => user !== undefined && user.id === (await directory(env).owner());

// The owner and the people the owner added.
const mayUse = async (env, user) =>
  (await isOwner(env, user)) ||
  directory(env).admit(user.id, user.username, fullName(user));

// The connected groups that this user is in, which they can post reports to.
const groupsOf = async (env, user) => groupsWith(env, user.id, await directory(env).groups());

// "@dara_sok", "t.me/dara_sok" or "123456789"
function readMember(text) {
  const who = String(text ?? "").replace(/\s/g, "").replace(/^(https?:\/\/)?t(elegram)?\.me\/|^@/i, "").replace(/\/$/, "");
  const isPhone = /^855\d{8,9}$/.test(who);
  if (/^[1-9]\d{4,12}$/.test(who) && !isPhone) return { userId: Number(who), username: null };
  if (/^[a-z]\w{3,31}$/i.test(who)) return { userId: null, username: who.toLowerCase() };
  return null;
}

// ---- Requests from the mini app ----

// What the app needs when it opens: the user's groups, the last report numbers, the names of the saved projects and what
// to fill in for each of them.
async function setup(env, user, { owner, groups }) {
  if (owner) await directory(env).nameOwner(fullName(user));
  const saved = await directory(env).projects();
  return Response.json({
    bot: await botName(env),
    owner,
    groups: groups.sort((a, b) => a.title.localeCompare(b.title)),
    numbers: await directory(env).numbers(user.id, groups.map((g) => g.id)),
    lines: saved.filter((p) => p.lines.length).map((p) => [projectKey(p.name), p.lines]),
    projects: saved.map(({ id, name, location }) => ({ id, name, location })),
    now: Date.now(),
  });
}

// The owner sees, adds and removes the people who may use the bot, and says when the list of new
// reports comes each day: so many minutes after midnight in UTC, or null for never.
async function members(request, env, pathname) {
  const { who, id, at } = await request.json().catch(() => ({}));
  if (pathname === "/api/members/add") {
    const member = readMember(who);
    if (!member) return new Response("That is not a username or ID.", { status: 400 });
    if (!(await directory(env).addMember(member.userId, member.username))) {
      return new Response("Already in the list.", { status: 409 });
    }
    if (member.userId) await welcome(env, member.userId, new URL(request.url).origin);
  }
  if (pathname === "/api/members/remove") await directory(env).removeMember(Number(id));
  if (pathname === "/api/members/evening") {
    if (at !== null && !(Number.isInteger(at) && at >= 0 && at < 24 * 60)) return new Response("That is not a time.", { status: 400 });
    await directory(env).setEvening(at);
  }
  return Response.json({ members: await directory(env).members(), evening: await directory(env).evening() });
}

// Telegram only allows this for someone who has already pressed Start.
async function welcome(env, userId, origin) {
  const text = "You can now make photo reports. Tap the button to start.\nឥឡូវនេះអ្នកអាចបង្កើតរបាយការណ៍រូបថតបានហើយ។ សូមចុចប៊ូតុងដើម្បីចាប់ផ្តើម។";
  await sendSteps(env, userId, `${text}\n\n${SEND_PHOTOS}`, appButtons(origin, true), origin).catch(() => {});
}

// The team's saved projects: lists them, returns one to fill in a report with, saves or removes one or sets its lines.
// A project may have groups that this user is not in. They are not told about those.
async function projects(request, env, user, { owner, groups }, pathname) {
  const body = await request.json().catch(() => ({}));
  const titles = new Map(groups.map((g) => [g.id, g.title]));
  if (pathname === "/api/projects/open") {
    const found = await directory(env).project(Number(body.id));
    if (!found) return new Response("Project not found.", { status: 404 });
    const { name, location, logos, plan, lines } = found;
    return Response.json({ name, location, logos, plan, lines, groups: found.groups.filter((id) => titles.has(id)) });
  }
  if (pathname === "/api/projects/save") {
    const project = readProject(body);
    if (!project) return new Response("That is not a project.", { status: 400 });
    if (!project.groups.every((id) => titles.has(id))) return new Response("You are not in one of the groups.", { status: 410 });
    if (!(await directory(env).saveProject(user.id, owner, project))) return new Response("Saved by someone else.", { status: 409 });
  }
  if (pathname === "/api/projects/lines") {
    const names = Array.isArray(body.lines) ? [...new Set(body.lines.map((name) => tidy(name, 40)).filter(Boolean))] : [];
    if (names.length > MAX_LINES) return new Response("Those are too many lines.", { status: 400 });
    if (!(await directory(env).setLines(user.id, owner, Number(body.id), names))) return new Response("Saved by someone else.", { status: 409 });
  }
  if (pathname === "/api/projects/remove" && !(await directory(env).removeProject(user.id, owner, Number(body.id)))) {
    return new Response("Saved by someone else.", { status: 409 });
  }
  return Response.json({
    projects: (await directory(env).projects()).map((p) => ({
      id: p.id, name: p.name, location: p.location, mine: owner || p.user_id === user.id,
      groups: p.groups.map((id) => titles.get(id)).filter(Boolean), lines: p.lines,
    })),
  });
}

// The ids of the groups that the user ticked, each of them once.
const readGroups = (ids) => (Array.isArray(ids) ? [...new Set(ids.map(String))] : []);

const tidy = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function readProject({ name, location, groups, logos = [], plan = null }) {
  const isImage = (value, start) => typeof value === "string" && value.length <= MAX_IMAGE_TEXT && value.startsWith(start) && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
  if (!tidy(name, 100) || !Array.isArray(logos) || logos.length > MAX_LOGOS) return null;
  if (!logos.every((png) => isImage(png, "iVBORw0KGgo")) || (plan !== null && !isImage(plan, "/9j/"))) return null;
  return { name: tidy(name, 100), location: tidy(location, 200), groups: readGroups(groups), logos, plan };
}

// Turns a position into the name of the place, using OpenStreetMap. It only gets the
// position, rounded to about 10 metres, and never who is asking.
const PLACE_PARTS = new Set([
  "road", "hamlet", "neighbourhood", "quarter", "village", "suburb", "city_district", "district",
  "town", "municipality", "city", "county", "state", "province",
]);

async function placeName(request) {
  const { lat, lon, language } = await request.json().catch(() => ({}));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return new Response("That is not a position.", { status: 400 });
  const query = new URLSearchParams({
    format: "jsonv2", zoom: "17", lat: Number(lat).toFixed(4), lon: Number(lon).toFixed(4),
    "accept-language": language === "km" ? "km,en" : "en",
  });
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, {
      headers: { "user-agent": "telegram-mini-app/1.0" },
      signal: AbortSignal.timeout(8000),
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 86400 } },
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const { address = {} } = await res.json();
    // The parts come in order, from the street up to the province.
    const parts = Object.entries(address).filter(([kind]) => PLACE_PARTS.has(kind)).map(([, name]) => name);
    return Response.json({ name: [...new Set(parts)].join(", ") });
  } catch (err) {
    console.error("place name not found", err);
    return new Response("The place name could not be found.", { status: 502 });
  }
}

// ---- New reports ----

// Receives the finished PDF, sends it to the user's own chat and then to the groups they ticked. If someone has
// to check and sign it first, that person gets it, and the groups get the signed one.
async function report(env, user, access, info, pdf, origin) {
  if (!info) return new Response("That is not a report.", { status: 400 });
  const { id, copyOf, project, number, title, date, author, groups, suffix, details, check, passed } = info; // copyOf is for an English copy
  if (!groups.every((group) => access.groups.some((g) => g.id === group))) {
    return new Response("You are not in one of the groups.", { status: 410 });
  }
  const earlier = await directory(env).report(id);
  if (earlier && earlier.user_id !== user.id) {
    return new Response("Only its author can change a report.", { status: 400 });
  }
  // This version went on to another device at that time, and a newer one was sent since.
  if (passed && earlier?.sent_at > passed) return Response.json({ at: earlier.sent_at }, { status: 412 });
  const checker = check && (await directory(env).person(check.who));
  if (check && (!checker || checker.userId === user.id || !(await canReach(env, checker.userId)))) {
    return new Response("The bot cannot write to the person who checks the report.", { status: 424 });
  }
  const scope = scopeOf(project, groups, user.id);
  // A corrected report can keep its number, and an English copy has the one of its original.
  const original = copyOf && (await visibleReport(env, user, access, copyOf));
  const isCorrected = projectKey(project) && earlier?.number === number && projectKey(JSON.parse(earlier.details).project) === projectKey(project);
  if (number && !isCorrected && original?.number !== number && !(await directory(env).claim(scope, number, id))) {
    return Response.json({ last: await directory(env).lastBefore(scope, number) }, { status: 409 });
  }

  const words = captionOf(title, project, number);
  const form = new FormData();
  form.set("chat_id", String(user.id));
  form.set("document", pdfFile(pdf), fileName(info, suffix));
  form.set("caption", checker ? `${words}\n\nWaiting for ${checker.name} to sign.\nរង់ចាំ ${checker.name} ចុះហត្ថលេខា។` : words);
  let own;
  try {
    own = await telegram(env, "sendDocument", form);
  } catch (err) {
    console.error("send failed", err);
    return new Response("Telegram did not accept the report. Send /start to the bot, then try again.", { status: 502 });
  }

  const fileId = own.document.file_id;
  const sent = [{ chat: user.id, message: own.message_id, words }];
  const earlierIn = await directory(env).chatsWith(id);
  let asked;
  let posted = [];
  if (checker) {
    try {
      const messageId = await askToSign(env, checker.userId, fileId, words, fullName(user), id, origin);
      asked = { id, userId: checker.userId, name: checker.name, messageId, groups, data: JSON.stringify({ ...check.data, suffix }), origin };
      sent.push({ chat: checker.userId, message: messageId, words });
    } catch (err) {
      console.error("checker not asked", err);
      return new Response("The bot cannot write to the person who checks the report.", { status: 424 });
    }
  } else {
    const inGroups = await post(env, groups, fileId, words, earlierIn);
    posted = inGroups.map(({ chat }) => chat);
    sent.push(...inGroups);
  }
  let at = Date.now();
  try {
    at = await directory(env).saveReport({
      id, userId: user.id, number, title, date, fileId, details,
      groups: posted, // a team only sees what was really posted
      author: author || user.first_name || "", origin,
    });
    if (asked) await directory(env).askCheck(asked);
    else await directory(env).dropCheck(id);
    await directory(env).replacePosts(id, sent, !asked);
  } catch (err) {
    console.error("history not saved", err); // the report itself has been sent
  }
  return Response.json({
    failed: asked ? [] : groups.filter((group) => !posted.includes(group)),
    replaces: !asked && earlierIn.length > 0, last: await directory(env).last(scope), at,
  });
}

function readInfo(info) {
  const text = (key, max) => String(info?.[key] ?? "").trim().slice(0, max);
  if (!text("id", 64)) return null;
  const project = text("project", 100);
  return {
    id: text("id", 64), copyOf: String(info.details?.copy?.of ?? ""), project, number: text("number", 40), title: text("title", 200), date: text("date", 10),
    author: text("author", 80), groups: readGroups(info.groups), suffix: text("suffix", 40),
    details: JSON.stringify({ ...info.details, project }),
    check: info.check ? { who: Number(info.check.who), data: info.check.data } : null, passed: Number(info.passed) || 0,
  };
}

// ---- Sent reports ----

async function history(request, env, user, { groups }) {
  const { before, search, since } = await request.json().catch(() => ({}));
  const most = since ? MOST_AT_ONCE : HISTORY_PAGE;
  // Every word has to be somewhere in the report. Phones can put invisible spaces between Khmer words.
  const words = String(search ?? "").slice(0, 80).replaceAll("\u200b", "").split(/\s+/).filter(Boolean).slice(0, 8);
  const found = await directory(env).reports(
    user.id, groups.map((g) => g.id), Number(before) || Date.now() + 1, most + 1, words,
  );
  const titles = new Map(groups.map((g) => [g.id, g.title]));
  return Response.json({
    more: found.length > most,
    reports: found.slice(0, most).filter((r) => !(r.sent_at < since)).map((r) => ({
      id: r.id, project: r.project ?? "", number: r.number, title: r.title, date: r.date, author: r.author, sentAt: r.sent_at,
      groups: r.groups.map((id) => titles.get(id)).filter(Boolean), mine: r.user_id === user.id, photos: r.photos,
      waiting: r.waiting ?? "", returned: r.returned ? JSON.parse(r.returned) : undefined, // { name, note }
      canTakeBack: r.user_id === user.id && Boolean(r.elsewhere) && !r.returned, isCopy: Boolean(r.copy), isJoined: Boolean(r.joined),
      hasKhmer: Boolean(r.khmer),
    })),
  });
}

// A report that this user may see: their own, or one in a group of theirs. It then has only those groups.
async function visibleReport(env, user, access, id) {
  const found = id ? await directory(env).report(String(id)) : null;
  const groups = found?.groups.filter((group) => access.groups.some((g) => g.id === group));
  return found && (found.user_id === user.id || groups.length) ? { ...found, groups } : null;
}

// The author takes a report back that the bot has sent to others. Says whether it still stands there, with a note,
// because Telegram lets a bot remove messages only for two days.
async function takeBack(request, env, user) {
  const { id } = await request.json().catch(() => ({}));
  const found = id ? await directory(env).report(String(id)) : null;
  if (found?.user_id !== user.id) return new Response("Report not found.", { status: 404 });
  return Response.json({ left: await directory(env).takeBack(found.id) });
}

// Sends one earlier report to the user's chat again, prepares it for someone else, or returns
// what the app needs to open it.
async function pastReport(request, env, user, access, pathname) {
  const { id } = await request.json().catch(() => ({}));
  const found = await visibleReport(env, user, access, id);
  if (!found) return new Response("Report not found.", { status: 404 });
  const { number, title, date, author, groups, file_id } = found;
  const details = JSON.parse(found.details);
  const message = captionOf(title, details.project, number);
  if (pathname === "/api/history/details") {
    // While it waits for a signature, or was sent back without one, it is in no group yet.
    const returned = await directory(env).returned(found.id);
    const chosen = ((await directory(env).check(found.id)) ?? returned)?.groups.filter((group) => access.groups.some((g) => g.id === group));
    return Response.json({
      ...details, id: found.id, number, title, date, author, groups: chosen ?? groups, sentAt: found.sent_at,
      returned: returned ? { name: returned.name, note: returned.note } : undefined,
    });
  }
  if (pathname === "/api/history/pdf") return storedPdf(env, file_id);
  try {
    if (pathname === "/api/history/send") {
      const { message_id } = await telegram(env, "sendDocument", { chat_id: user.id, document: file_id, caption: message });
      await directory(env).addPost(found.id, { chat: user.id, message: message_id, words: message });
      return new Response("ok");
    }
    // Telegram keeps the message for a moment. The app then opens Telegram's own list of
    // chats, where the user picks the person or group that gets it.
    if (pathname === "/api/history/share") {
      const prepared = await telegram(env, "savePreparedInlineMessage", {
        user_id: user.id,
        result: { type: "document", id: "report", title: title || "PDF", document_file_id: file_id, caption: message },
        allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true,
      });
      return Response.json({ id: prepared.id });
    }
  } catch (err) {
    console.error("past report failed", err);
    return new Response("Telegram could not provide the report.", { status: 502 });
  }
  return new Response("Not found", { status: 404 });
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
