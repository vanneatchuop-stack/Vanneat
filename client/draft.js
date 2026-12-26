// Keeps the unfinished report on the phone. Telegram can close a mini app at any
// time, for example when the camera opens. Storage may be blocked, so every
// failure here is ignored: the app still works, just without a saved draft.
function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("site-report", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("draft");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("draft", mode);
      const req = action(tx.objectStore("draft"));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    });
  } catch (err) {
    console.warn("draft storage unavailable", err);
  }
}

export const loadDraft = () => run("readonly", (store) => store.get("current"));
export const saveDraft = (draft) => run("readwrite", (store) => store.put(draft, "current"));

// The signature of someone who checks reports, for the next one they sign.
export const loadSignature = (userId) => run("readonly", (store) => store.get(`signature:${userId}`));
export const saveSignature = (userId, strokes) => run("readwrite", (store) => store.put(strokes, `signature:${userId}`));
