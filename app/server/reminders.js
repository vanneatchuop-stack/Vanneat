import { projectKey } from "../shared/project.js";
import { captionOf, telegram } from "./telegram.js";

// What the bot says by itself, when an alarm rings.
const MAX_BUTTONS = 8;
const MAX_TEXT = 3400; // characters. Telegram takes 4096, and one more report can have up to 600.
const MAX_MISSING = 10; // projects without a new report

// The button below a report that opens it in the app, to check and sign it.
export const signButton = (origin, id) => ({
  inline_keyboard: [[{ text: "Check and sign / ពិនិត្យ និងចុះហត្ថលេខា", web_app: { url: `${origin}/?check=${encodeURIComponent(id)}` } }]],
});

// Tells the person who was asked to sign a report that it still waits for them, as an answer to the first message.
export async function remind(env, { user_id, message_id }, { id, number, title, details }, origin) {
  const words = captionOf(title, JSON.parse(details).project, number);
  await telegram(env, "sendMessage", {
    chat_id: user_id, text: `${words}\n\nThis report still waits for your signature.\nរបាយការណ៍នេះនៅរង់ចាំហត្ថលេខារបស់អ្នក។`,
    reply_parameters: { message_id, allow_sending_without_reply: true }, reply_markup: signButton(origin, id),
  }).catch((err) => console.error("not reminded", err));
}

// Asks once for the project of all photos that have arrived. earlier is the id of the same question from before, which
// this one replaces. Returns the id of the message.
export async function askForProject(env, userId, { count, projects, earlier, origin }) {
  if (earlier) await telegram(env, "deleteMessage", { chat_id: userId, message_id: earlier }).catch((err) => console.error("question not removed", err));
  const button = (text, project) => [{ text, web_app: { url: `${origin}/?photos=1${project === undefined ? "" : `&project=${project}`}` } }];
  const photos = count === 1 ? "1 photo is" : `${count} photos are`;
  const { message_id } = await telegram(env, "sendMessage", {
    chat_id: userId,
    text: projects.length
      ? `${photos} ready. For which project is the report?\nរូបថត ${count} រួចរាល់ហើយ។ តើរបាយការណ៍សម្រាប់គម្រោងណា?`
      : `${photos} ready for a report.\nរូបថត ${count} រួចរាល់សម្រាប់របាយការណ៍។`,
    reply_markup: {
      inline_keyboard: [
        ...projects.slice(0, MAX_BUTTONS).map(({ id, name }) => button(name, id)),
        projects.length ? button("Another project / គម្រោងផ្សេង", 0) : button("Make the report / បង្កើតរបាយការណ៍"),
        [{ text: "Do not use them / មិនប្រើទេ", callback_data: "forget" }],
      ],
    },
  });
  return message_id;
}

const safe = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const lengthOf = (parts) => parts.join("\n\n").replace(/<[^>]*>/g, "").length;

const more = (count) => `and ${count} more / និង ${count} ទៀត`;

// A list of new reports for the owner, by project: [{ number, title, project, author, photos, waiting, link }]. Below it
// are the projects that had none: [{ project, date }], with the date of the last one.
export async function tellReports(env, owner, reports, missing, origin) {
  const projects = Map.groupBy(reports.toReversed(), ({ project }) => projectKey(project)); // the first one of the day comes first
  const none = projects.get("");
  projects.delete("");
  if (none) projects.set("", none); // reports without a project come last
  const parts = [`<b>New reports: ${reports.length}\nរបាយការណ៍ថ្មី៖ ${reports.length}</b>`];
  const end = missing.length ? [[
    "<b>No new report since / គ្មានរបាយការណ៍ថ្មី ចាប់តាំងពី</b>",
    ...missing.slice(0, MAX_MISSING).map(({ project, date }) => [date.split("-").reverse().join("/"), safe(project)].filter(Boolean).join("  ")),
    missing.length > MAX_MISSING && more(missing.length - MAX_MISSING),
  ].filter(Boolean).join("\n")] : [];
  const isFull = () => lengthOf([...parts, ...end]) > MAX_TEXT;
  let left = reports.length;
  for (const [key, found] of projects) {
    const name = `<b>${key ? safe(found[0].project) : "No project / គ្មានគម្រោង"}</b>\n`;
    for (const [i, { number, title, author, photos, waiting, link }] of found.entries()) {
      const words = safe([number, title].filter(Boolean).join("  "));
      parts.push([
        (i ? "" : name) + (link ? `<a href="${link}">${words}</a>` : words),
        [safe(author), `📷 ${photos}`].filter(Boolean).join("  |  "),
        waiting && safe(`Waiting for ${waiting} to sign / រង់ចាំ ${waiting} ចុះហត្ថលេខា`),
      ].filter(Boolean).join("\n"));
      left--;
      if (isFull()) break;
    }
    if (isFull()) break;
  }
  if (left) parts.push(more(left));
  await telegram(env, "sendMessage", {
    chat_id: owner, text: [...parts, ...end].join("\n\n"), parse_mode: "HTML", link_preview_options: { is_disabled: true },
    reply_markup: origin && { inline_keyboard: [[{ text: "Sent reports / របាយការណ៍ដែលបានផ្ញើ", web_app: { url: `${origin}/?history=1` } }]] },
  });
}
