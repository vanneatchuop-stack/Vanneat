import { directory } from "./directory.js";

// Cloudflare's own AI. It neither keeps what it is asked nor learns from it.
const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const WAIT = 20_000; // ms for one answer
// Cloudflare counts units for each token. 10,000 units a day are free for all bots of the account together, and more would
// be charged. The bot stops before that, so that its AI never costs anything.
const FREE = 9_000;
const [ASKED, ANSWERED] = [0.009091, 0.027273]; // units for a token
const UNKNOWN = 20; // units, if no answer came. That is more than a photo takes.
const usedUp = () => new Response("The free AI for today is used up.", { status: 429 });

// Asks it, at most twice, and returns the answer for the app. read(text) makes that from what the AI says, or throws
// if it is of no use.
export async function askAI(env, content, { tokens, read }) {
  const question = {
    max_completion_tokens: tokens, temperature: 0.2, chat_template_kwargs: { enable_thinking: false }, messages: [{ role: "user", content }],
  };
  for (let tries = 2; tries; tries--) {
    if ((await directory(env).aiUsed()) >= FREE) return usedUp();
    let units = UNKNOWN;
    try {
      const { choices, usage } = await within(WAIT, env.AI.run(MODEL, question));
      if (usage) units = usage.prompt_tokens * ASKED + usage.completion_tokens * ANSWERED;
      return Response.json(read(choices[0].message.content));
    } catch (err) {
      console.error("no use of the AI", err);
      if (/\b(3036|4006)\b|free allocation/i.test(err)) return usedUp();
    } finally {
      await directory(env).useAI(units).catch((err) => console.error("use of the AI not counted", err));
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
