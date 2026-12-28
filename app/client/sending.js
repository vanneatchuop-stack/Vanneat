import { upload } from "./api.js";

// Sends a PDF, and goes on by itself when the connection breaks.
const PAUSES = [3, 6, 12, 24]; // seconds before the next try, and then the last one again and again
const SEEN = 700; // milliseconds that a try takes at least, so that the user sees it
const NOT_THERE = 404;
const STILL_BUSY = 425; // it has arrived before, and the server is still passing it on

// Waits for some seconds, or until the phone is online or taken up again. onWait gets a function that ends this too.
function pause(seconds, signal, onWait) {
  return new Promise((resolve, reject) => {
    const over = new AbortController();
    const end = (settle) => {
      clearTimeout(timer);
      over.abort();
      settle();
    };
    const tryNow = () => end(resolve);
    const timer = setTimeout(tryNow, seconds * 1000);
    addEventListener("online", tryNow, { signal: over.signal });
    document.addEventListener("visibilitychange", () => document.hidden || tryNow(), { signal: over.signal });
    signal?.addEventListener("abort", () => end(() => reject(new Error("stopped"))), { signal: over.signal });
    onWait?.(tryNow);
  });
}

// info has a key that belongs to this PDF, so that the server knows it again. isAgain says that it may have arrived when
// the app was open before. onTry() is called at every try, onProgress(percent) during the upload, and onWait(tryNow) when
// there is no connection. This resolves to the server's answer, and fails if the server refuses the PDF or signal stops it.
export async function sendPdf(path, info, pdf, { onTry, onProgress, onWait, signal, isAgain = false }) {
  for (let tries = 0; ; tries++) {
    const began = Date.now();
    let isBusy = false;
    onTry?.();
    try {
      if (tries || isAgain) {
        const answer = await upload(path, info, null, { signal }).catch((err) => {
          if (err.status !== NOT_THERE) throw err;
        });
        if (answer) return answer;
      }
      return await upload(path, info, pdf, { onProgress, signal });
    } catch (err) {
      isBusy = err.status === STILL_BUSY;
      if (signal?.aborted || (err.status && !isBusy)) throw err;
      console.warn("not sent yet", err);
    }
    await pause((SEEN - (Date.now() - began)) / 1000, signal);
    await pause(PAUSES[Math.min(tries, PAUSES.length - 1)], signal, isBusy ? undefined : onWait);
  }
}
