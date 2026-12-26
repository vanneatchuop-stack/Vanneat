import { dropOther, listOthers } from "./draft.js";
import { setText, t, translate } from "./i18n.js";

// The page with all unfinished reports on this phone: the one on the screen first, then the others.
const $ = (id) => document.getElementById(id);
const list = $("draft-list");
let handlers; // { confirmed(key, ...args), current(), open(id) }, where current() is an entry of the list, or null

export function setUpDrafts(callbacks) {
  handlers = callbacks;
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
  list.replaceChildren(...[...(current ? [current] : []), ...others].map((entry) => row(entry, entry === current)));
  if (!list.children.length) setText($("drafts-status"), "noDrafts");
}

function clear() {
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
}

const short = (name) => ([...name].length > 30 ? `${[...name].slice(0, 30).join("")}…` : name);

function row({ id, title, project, date, photos, picture }, isCurrent) {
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
  part("about").textContent = [project, date.split("-").reverse().join("/"), photos && t("photoCount", photos)].filter(Boolean).join("  |  ");
  part("use").setAttribute("aria-pressed", isCurrent);
  part("use").addEventListener("click", () => handlers.open(isCurrent ? null : id));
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
