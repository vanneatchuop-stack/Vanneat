import { directory } from "./directory.js";
import { telegram } from "./telegram.js";

// The guides in Khmer, all of them in public/guide/: a report in three steps for beginners, and a book with every screen of
// the app and a finished report. The book is there as pages and as a film with a voice. tools/guide makes them.
const STEPS = ["steps.jpg"];
const BOOK = ["guide.jpg", "report.jpg"];
const FILM = { name: "film-guide", width: 720, height: 1280, duration: 153 };

async function find(env, file, origin, method = "GET") {
  const found = await env.ASSETS.fetch(new URL(`/guide/${file}`, origin), { method });
  if (!found.ok) throw new Error(`no ${file}: ${found.status}`);
  return found;
}

const load = async (env, file, type, origin) => new Blob([await (await find(env, file, origin)).arrayBuffer()], { type });

// Shows someone new how to make a report, with words and buttons below the page
export const sendSteps = (env, chatId, words, buttons, origin) => sendPages(env, chatId, STEPS, words, buttons, origin);

// Shows everything that the app can do: the pages, and then the same as a film
export async function sendBook(env, chatId, [words, filmWords], buttons, origin) {
  await sendPages(env, chatId, BOOK, words, buttons, origin);
  await sendFilm(env, chatId, filmWords, buttons, origin);
}

// Sends the film, with words and buttons below it. Telegram keeps the films it got, so the bot uploads it only once, and
// again after a change. Without the film, the pages have to do.
async function sendFilm(env, chatId, words, buttons, origin) {
  const { name, ...looks } = FILM;
  const file = `${name}.mp4`, message = { chat_id: chatId, caption: words, reply_markup: buttons };
  try {
    const version = (await find(env, file, origin, "HEAD")).headers.get("etag");
    const kept = await directory(env).film(name);
    if (version && kept?.version === version) {
      const sent = await telegram(env, "sendVideo", { ...message, video: kept.id }).catch((err) => console.error("film to upload again", err));
      if (sent) return;
    }
    const form = new FormData();
    const more = { ...looks, supports_streaming: true, reply_markup: JSON.stringify(buttons) };
    for (const [key, value] of Object.entries({ ...message, ...more })) form.set(key, String(value));
    form.set("video", await load(env, file, "video/mp4", origin), file);
    form.set("thumbnail", await load(env, `${name}.jpg`, "image/jpeg", origin), `${name}.jpg`);
    const { video } = await telegram(env, "sendVideo", form);
    if (version && video) await directory(env).keepFilm(name, version, video.file_id).catch((err) => console.error("film not kept", err));
  } catch (err) {
    console.error("film not sent", err);
  }
}

// Sends the pages of a guide, with words and buttons below them. Without the pictures, just those.
// Telegram shows two pages beside each other, but cannot put buttons below them.
async function sendPages(env, chatId, pages, words, buttons, origin) {
  try {
    const pictures = await Promise.all(pages.map((page) => load(env, page, "image/jpeg", origin)));
    const form = new FormData();
    form.set("chat_id", String(chatId));
    if (pages.length === 1) {
      form.set("caption", words);
      form.set("reply_markup", JSON.stringify(buttons));
      form.set("photo", pictures[0], pages[0]);
      await telegram(env, "sendPhoto", form);
    } else {
      form.set("media", JSON.stringify(pages.map((_, i) => ({ type: "photo", media: `attach://page${i}`, ...(!i && { caption: words }) }))));
      pictures.forEach((picture, i) => form.set(`page${i}`, picture, pages[i]));
      await telegram(env, "sendMediaGroup", form);
    }
  } catch (err) {
    console.error("guide not sent", err);
    await telegram(env, "sendMessage", { chat_id: chatId, text: words, reply_markup: buttons });
  }
}
