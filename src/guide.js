import { telegram } from "./telegram.js";

// The two guides in Khmer, with their pages in public/: a report in three steps for beginners, and a book with every
// screen of the app and a finished report. guide/source makes them.
export const STEPS = ["steps.jpg"];
export const BOOK = ["guide.jpg", "report.jpg"];

// Sends one of them, with words and buttons below it. Without the pictures, just those.
// Telegram shows two pages beside each other, but cannot put buttons below them.
export async function sendGuide(env, chatId, pages, words, buttons, origin) {
  try {
    const pictures = await Promise.all(pages.map(async (page) => {
      const picture = await env.ASSETS.fetch(new URL(`/${page}`, origin));
      if (!picture.ok) throw new Error(`no picture: ${picture.status}`);
      return new Blob([await picture.arrayBuffer()], { type: "image/jpeg" });
    }));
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
