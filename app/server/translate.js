import { askAI } from "./ai.js";

const MAX_TEXTS = 20;
const MAX_LETTERS = 3000; // of all texts together

// Translates some texts of a report from Khmer into English, for its English copy.
export async function translate(request, env) {
  const { texts } = await request.json().catch(() => ({}));
  const areTexts = Array.isArray(texts) && texts.length > 0 && texts.length <= MAX_TEXTS && texts.every((text) => typeof text === "string" && text.trim());
  if (!areTexts || texts.join("").length > MAX_LETTERS) return new Response("That cannot be translated.", { status: 400 });
  const text = "These are texts from one photo report, in Khmer. Translate each of them into plain, natural English, as someone would write " +
    "it in a photo report. If a text is about building work, use the usual words of the trade. Add nothing and leave nothing out. Keep " +
    "numbers, codes, English words and line breaks as they are, with the digits 0 to 9. Write the names of people, places and projects in " +
    `Latin letters. Answer only with a JSON list of ${texts.length} texts, in the same order.\n\n${JSON.stringify(texts)}`;
  return askAI(env, [{ type: "text", text }], {
    tokens: 3000,
    read(answer) {
      const found = JSON.parse(answer.slice(answer.indexOf("["), answer.lastIndexOf("]") + 1));
      const isWhole = found.length === texts.length && found.every((words) => typeof words === "string" && words.trim());
      if (!isWhole) throw new Error(`${found.length} translations for ${texts.length} texts`);
      return { texts: found.map((words) => words.trim()) };
    },
  });
}
