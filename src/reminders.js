import { captionOf, telegram } from "./telegram.js";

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
