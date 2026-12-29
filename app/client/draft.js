// Keeps the unfinished reports on the phone: "current" is the one on the screen. Telegram can close a mini app at any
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

// The other unfinished reports. "others" lists them, newest first, as { id, title, project, date, photos, picture }
// with the number of photos and a small copy of the first one, and with passed if it is in the user's chat too. The whole
// reports are under "other:<id>".
export const listOthers = async () => (await run("readonly", (store) => store.get("others"))) ?? [];
export const loadOther = (id) => run("readonly", (store) => store.get(`other:${id}`));

// Changes the list and one of the reports together. Resolves to true once both are kept.
async function changeOthers(id, change, entry) {
  const others = (await listOthers()).filter((other) => other.id !== id);
  return (await run("readwrite", (store) => {
    change(store);
    return store.put(entry ? [entry, ...others] : others, "others");
  })) !== undefined;
}
export const keepOther = (entry, draft) => changeOthers(entry.id, (store) => store.put(draft, `other:${entry.id}`), entry);
export const dropOther = (id) => changeOthers(id, (store) => store.delete(`other:${id}`));

// Changes one of them without moving it to the top of the list: change is what is new in both its entry and the report.
export async function changeOther(id, change) {
  const [others, draft] = await Promise.all([listOthers(), loadOther(id)]);
  if (!draft) return;
  await run("readwrite", (store) => {
    store.put({ ...draft, ...change }, `other:${id}`);
    return store.put(others.map((other) => (other.id === id ? { ...other, ...change } : other)), "others");
  });
}

// The English for names in Khmer, as the user last sent them in an English copy: [[khmer, english], ...]
export const loadNames = async () => (await run("readonly", (store) => store.get("names"))) ?? [];
export const saveNames = (names) => run("readwrite", (store) => store.put(names, "names"));

// The signature of someone who checks reports, for the next one they sign.
export const loadSignature = (userId) => run("readonly", (store) => store.get(`signature:${userId}`));
export const saveSignature = (userId, strokes) => run("readwrite", (store) => store.put(strokes, `signature:${userId}`));
