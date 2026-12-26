const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const MAX_PHOTO_TEXT = 1_000_000; // characters of base64
const WAIT = 20_000; // ms for one answer

// Looks at one photo and suggests a caption for it. Cloudflare's own AI does this. It neither keeps the
// photo nor learns from it.
export async function suggestCaption(request, env) {
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_TEXT + 1000) return new Response("The photo is too large.", { status: 413 });
  const { photo, language } = await request.json().catch(() => ({}));
  const isJpeg = typeof photo === "string" && photo.length <= MAX_PHOTO_TEXT && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo);
  if (!isJpeg) return new Response("That is not a photo.", { status: 400 });
  const isKhmer = language === "km";
  const text = `Write the caption for this photo in a photo report. Write in ${isKhmer ? "natural, everyday Khmer" : "plain English"}. ` +
    "Say only what is clearly visible, in at most 8 words, on one line. No full stop, no quotation marks, " +
    `${isKhmer ? "no English, " : ""}no guesses about the place, the cause or the purpose.`;
  const question = {
    max_completion_tokens: 400, temperature: 0.2, chat_template_kwargs: { enable_thinking: false },
    messages: [{ role: "user", content: [{ type: "text", text }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo}` } }] }],
  };
  for (let tries = 2; tries; tries--) {
    try {
      const answer = await within(WAIT, env.AI.run(MODEL, question));
      const words = cleanCaption(answer.choices[0].message.content);
      if (!words || (isKhmer && !/[\u1780-\u17ff]/.test(words))) throw new Error(`not a caption: ${words}`);
      return Response.json({ text: words });
    } catch (err) {
      console.error("no caption", err);
      if (/\b(3036|4006)\b|free allocation/i.test(err)) return new Response("The free AI for today is used up.", { status: 429 });
    }
  }
  return new Response("The AI did not answer.", { status: 502 });
}

async function within(ms, promise) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("no answer in time")), ms); });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

// One short line, without quotation marks around it or a full stop at its end
function cleanCaption(text) {
  const line = String(text ?? "").trim().split("\n")[0];
  return [...line].slice(0, 120).join("").replace(/^["'“”‘’«»\s]+|["'“”‘’«»\s.។]+$/g, "");
}
