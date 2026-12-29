import { busyPage, showProgress } from "./busy.js";
import { dropOther, listOthers } from "./draft.js";
import { setText, short, t, translate } from "./i18n.js";

// The page with all unfinished reports on this phone: the one on the screen first, then the others.
const $ = (id) => document.getElementById(id);
const list = $("draft-list");
let busy;
// { confirmed(key, ...args), refused(), current(), open(id), passOn(id, onProgress), onLayer() }, where current() is an
// entry of the list, or null, and the id of the report on the screen is null
let handlers;

export function setUpDrafts(callbacks) {
  handlers = callbacks;
  busy = busyPage($("drafts"), $("drafts-status"), { refused: callbacks.refused, errors: { 413: "error413", 502: "error502" } });
}

// The other reports. One that is on the screen again can still be in the list, if the app was closed at that moment.
export async function othersThan(id) {
  return (await listOthers()).filter((other) => other.id !== id);
}

// The button that opens the page says how many others there are.
export async function showHowMany(id) {
  const { length } = await othersThan(id);
  $("other-count").textContent = length || "";
}

export async function loadDrafts(id) {
  clear();
  $("drafts-status").replaceChildren();
  const [current, others] = await Promise.all([handlers.current(), othersThan(id)]);
  clear(); // the page can have been opened again meanwhile
  list.replaceChildren(...[...(current ? [current] : []), ...others].map((entry) => row(entry, entry === current, id)));
  if (!list.children.length) setText($("drafts-status"), "noDrafts");
}

function clear() {
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
}

// Sends a report to the user's chat, from where it can be opened on another device.
async function passOn(id, currentId) {
  const status = $("drafts-status");
  const sent = busy("sending", async () => {
    status.scrollIntoView({ block: "nearest" });
    handlers.onLayer(); // there is no way back until it is sent
    await handlers.passOn(id, showProgress(status));
    await loadDrafts(currentId);
    return "passedOn";
  });
  await sent;
  handlers.onLayer();
}

function row({ id, title, project, date, photos, picture, passed }, isCurrent, currentId) {
  const item = $("draft-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const part = (kind) => item.querySelector(`.${kind}`);
  const name = title || t("noTitle");
  if (picture) {
    const img = new Image();
    img.alt = "";
    img.src = URL.createObjectURL(new Blob([picture], { type: "image/jpeg" }));
    part("avatar").replaceChildren(img);
  }
  part("name").textContent = name;
  part("about").textContent = [project, date.split("-").reverse().join("/"), photos && t("photoCount", photos), passed && t("inChat")].filter(Boolean).join("  |  ");
  part("use").setAttribute("aria-pressed", isCurrent);
  part("use").addEventListener("click", () => handlers.open(isCurrent ? null : id));
  part("pass").addEventListener("click", () => passOn(isCurrent ? null : id, currentId));
  part("remove").hidden = isCurrent; // that one is cleared below the report itself
  part("remove").addEventListener("click", async () => {
    if (!(await handlers.confirmed("confirmDraft", short(name)))) return;
    if (!(await dropOther(id))) return setText($("drafts-status"), "didNotWork");
    item.remove();
    setText($("drafts-status"), "draftRemoved");
    if (!list.children.length) setText($("drafts-status"), "noDrafts");
  });
  return item;
}
