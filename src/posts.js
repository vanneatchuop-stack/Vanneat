import { telegram } from "./telegram.js";

// Messages with a report that no longer counts. The bot takes them out of the chat, but Telegram only lets it do that
// for two days. After that, the words below the report say what happened.
export const NEWER = "There is a newer version of this report.\nមានកំណែថ្មីនៃរបាយការណ៍នេះ។";
export const TAKEN_BACK = "The author took this report back.\nអ្នករៀបចំបានដករបាយការណ៍នេះមកវិញ។";
export const YOU_TOOK_BACK = "You took this report back.\nអ្នកបានដករបាយការណ៍នេះមកវិញ។";

// Resolves to whether the message is still in the chat. With remove = 0, that is meant to be so.
export async function clearPost(env, { chat_id, message_id, words, note, remove }) {
  try {
    if (remove) {
      await telegram(env, "deleteMessage", { chat_id, message_id });
      return false;
    }
  } catch (err) {
    if (/message to delete not found/i.test(err.message)) return false; // someone else has deleted it
    console.error("message not deleted", err);
  }
  await telegram(env, "editMessageCaption", { chat_id, message_id, caption: [words, note].filter(Boolean).join("\n\n") })
    .catch((err) => console.error("message not marked", err));
  return true;
}
