import { askAI } from "./ai.js";

const MAX_PHOTO_TEXT = 1_000_000; // characters of base64

// Looks at one photo and suggests a caption for it.
export async function suggestCaption(request, env) {
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_TEXT + 1000) return new Response("The photo is too large.", { status: 413 });
  const { photo, language } = await request.json().catch(() => ({}));
  const isJpeg = typeof photo === "string" && photo.length <= MAX_PHOTO_TEXT && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo);
  if (!isJpeg) return new Response("That is not a photo.", { status: 400 });
  const isKhmer = language === "km";
  const text = `Write the caption for this photo in a photo report. Write in ${isKhmer ? "natural, everyday Khmer" : "plain English"}. ` +
    "Say only what is clearly visible, in at most 8 words, on one line. No full stop, no quotation marks, " +
    `${isKhmer ? "no English, " : ""}no guesses about the place, the cause or the purpose.`;
  return askAI(env, [{ type: "text", text }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo}` } }], {
    tokens: 400,
    read(answer) {
      const words = cleanCaption(answer);
      if (!words || (isKhmer && !/[\u1780-\u17ff]/.test(words))) throw new Error(`not a caption: ${words}`);
      return { text: words };
    },
  });
}

// One short line, without quotation marks around it or a full stop at its end
function cleanCaption(text) {
  const line = String(text ?? "").trim().split("\n")[0];
  return [...line].slice(0, 120).join("").replace(/^["'“”‘’«»\s]+|["'“”‘’«»\s.។]+$/g, "");
}
