import { api } from "./api.js";

const tg = window.Telegram?.WebApp;

export const canShare = () => Boolean(tg?.isVersionAtLeast?.("8.0"));

// Opens Telegram's own list of chats, where the user picks a person or group that gets a sent report.
export async function shareReport(id) {
  const message = await (await api("history/share", { id })).json();
  tg.shareMessage(message.id);
}
