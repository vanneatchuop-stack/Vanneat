import { api } from "./api.js";
import { toGlance } from "./photo.js";

const AT_ONCE = 4;
const ONLY_THIS_PHOTO = [400, 413, 502]; // after these answers, the other photos can still get a caption

// Lets the AI write a caption for each photo, a few at a time. onDone(i, text) gets them one by one, without a text
// if there is none for that photo. Whatever stops all of them, such as a lost connection, is thrown.
export async function describeAll(jpegs, { language, signal, onStart, onDone }) {
  const waiting = [...jpegs.entries()];
  const work = async () => {
    while (waiting.length) {
      const [i, jpeg] = waiting.shift();
      onStart(i);
      let text;
      try {
        ({ text } = await (await api("caption", { photo: await toGlance(jpeg), language }, { signal })).json());
      } catch (err) {
        if (!ONLY_THIS_PHOTO.includes(err.status)) {
          waiting.length = 0;
          throw err;
        }
        console.warn("no caption", err);
      }
      if (!signal.aborted) onDone(i, text);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}
