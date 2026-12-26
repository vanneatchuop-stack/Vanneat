import { captionOf, telegram } from "./telegram.js";

// What the bot says by itself, when an alarm rings.
const MAX_BUTTONS = 8;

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
