import { telegram } from "./telegram.js";

// Sends the guide in Khmer, public/guide.jpg, with words and buttons below it. Without the picture, just those.
export async function sendGuide(env, chatId, words, buttons, origin) {
  try {
    const picture = await env.ASSETS.fetch(new URL("/guide.jpg", origin));
    if (!picture.ok) throw new Error(`no picture: ${picture.status}`);
    const form = new FormData();
    form.set("chat_id", String(chatId));
    form.set("caption", words);
    form.set("reply_markup", JSON.stringify(buttons));
    form.set("photo", new Blob([await picture.arrayBuffer()], { type: "image/jpeg" }), "guide.jpg");
    await telegram(env, "sendPhoto", form);
  } catch (err) {
    console.error("guide not sent", err);
    await telegram(env, "sendMessage", { chat_id: chatId, text: words, reply_markup: buttons });
  }
}
