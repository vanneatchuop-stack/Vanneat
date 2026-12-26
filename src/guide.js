import { telegram } from "./telegram.js";

// The two guides in Khmer, with their files in public/: a report in three steps for beginners, and every screen of
// the app. guide/source makes them.
export const STEPS = "/steps.jpg";
export const ALL = "/guide.jpg";

// Sends one of them, with words and buttons below it. Without the picture, just those.
export async function sendGuide(env, chatId, file, words, buttons, origin) {
  try {
    const picture = await env.ASSETS.fetch(new URL(file, origin));
    if (!picture.ok) throw new Error(`no picture: ${picture.status}`);
    const form = new FormData();
    form.set("chat_id", String(chatId));
    form.set("caption", words);
    if (buttons) form.set("reply_markup", JSON.stringify(buttons));
    form.set("photo", new Blob([await picture.arrayBuffer()], { type: "image/jpeg" }), file.slice(1));
    await telegram(env, "sendPhoto", form);
  } catch (err) {
    console.error("guide not sent", err);
    await telegram(env, "sendMessage", { chat_id: chatId, text: words, reply_markup: buttons });
  }
}
