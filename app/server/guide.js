import { telegram } from "./telegram.js";

// The guides in Khmer, all of them in public/guide/: a report in three steps for beginners, as a film and on one page, and a
// book with every screen of the app and a finished report. tools/guide makes them.
const FILM = { file: "film.mp4", width: 720, height: 1280, duration: 23 };
export const STEPS = ["steps.jpg"];
export const BOOK = ["guide.jpg", "report.jpg"];

async function load(env, file, type, origin) {
  const found = await env.ASSETS.fetch(new URL(`/guide/${file}`, origin));
  if (!found.ok) throw new Error(`no ${file}: ${found.status}`);
  return new Blob([await found.arrayBuffer()], { type });
}

// Shows someone new the film, with words and buttons below it. It plays by itself, without sound. If that does not
// work, they get the page with the same steps.
export async function sendFilm(env, chatId, words, buttons, origin) {
  try {
    const { file, ...size } = FILM;
    const form = new FormData();
    for (const [key, value] of Object.entries({ chat_id: chatId, caption: words, reply_markup: JSON.stringify(buttons), ...size })) form.set(key, String(value));
    form.set("animation", await load(env, file, "video/mp4", origin), file);
    await telegram(env, "sendAnimation", form);
  } catch (err) {
    console.error("film not sent", err);
    await sendGuide(env, chatId, STEPS, words, buttons, origin);
  }
}

// Sends the pages of a guide, with words and buttons below them. Without the pictures, just those.
// Telegram shows two pages beside each other, but cannot put buttons below them.
export async function sendGuide(env, chatId, pages, words, buttons, origin) {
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
