import { directory } from "./directory.js";
import { storedFile, telegram } from "./telegram.js";

// Photos that someone sends to the bot. They wait here until they are put in a report. Only their ids are kept:
// the photos themselves stay in Telegram.
const MAX_BYTES = 20 * 1024 * 1024; // Telegram gives a bot no larger files

// The photo in a message, sent as a photo or as a file: { fileId, bytes }, or null
export function imageIn({ photo, document }) {
  const image = photo?.length ? photo.at(-1) : /^image\//.test(document?.mime_type ?? "") ? document : null; // the last size is the largest
  return image && { fileId: image.file_id, bytes: image.file_size ?? 0 };
}

export async function collect(env, { chat, from, message_id, caption }, { fileId, bytes }, origin) {
  if (bytes > MAX_BYTES) {
    await telegram(env, "sendMessage", {
      chat_id: chat.id, text: "This file is too large. A photo can have up to 20 MB.\nឯកសារនេះធំពេក។ រូបថតមួយអាចមានទំហំដល់ 20 MB។",
      reply_parameters: { message_id, allow_sending_without_reply: true },
    });
    return;
  }
  await directory(env).addPhoto({ userId: from.id, messageId: message_id, fileId, caption: caption ?? "", origin });
}

const answer = (env, userId, messageId, text) =>
  telegram(env, "editMessageText", { chat_id: userId, message_id: messageId, text }).catch((err) => console.error("question not updated", err));

// The button "Do not use them"
export async function forget(env, { from, message }) {
  await directory(env).dropPhotos(from.id);
  if (message) await answer(env, from.id, message.message_id, "The photos are not used.\nមិនបានប្រើរូបថតទាំងនេះទេ។");
}

// The app takes the photos: a list of them, then one after the other, and says which ones are in the report.
export async function inbox(request, env, user, pathname) {
  const body = await request.json().catch(() => ({}));
  if (pathname === "/api/inbox") {
    const project = body.project ? await directory(env).project(Number(body.project)) : null;
    return Response.json({
      photos: (await directory(env).photosOf(user.id)).map(({ message_id, caption }) => ({ id: message_id, caption })),
      title: project ? await directory(env).lastTitle(user.id, project.name) : "",
    });
  }
  if (pathname === "/api/inbox/photo") {
    const found = (await directory(env).photosOf(user.id)).find(({ message_id }) => message_id === Number(body.id));
    return found ? storedFile(env, found.file_id, "image/jpeg") : new Response("Photo not found.", { status: 404 });
  }
  if (pathname === "/api/inbox/done") {
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number);
    const question = await directory(env).usePhotos(user.id, ids);
    const count = ids.length;
    if (question && count) await answer(env, user.id, question, `✅ ${count === 1 ? "1 photo is" : `${count} photos are`} in your report.\nរូបថត ${count} នៅក្នុងរបាយការណ៍របស់អ្នកហើយ។`);
    return Response.json({});
  }
  return new Response("Not found", { status: 404 });
}
