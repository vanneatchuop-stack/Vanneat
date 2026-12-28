import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { setText, t, translate } from "./i18n.js";

const $ = (id) => document.getElementById(id);
let busy;
let busyEvening; // the same for the list at the end of the page
let handlers; // { confirmed(key, ...args), refused(), botName() }

export function setUpMembers(callbacks) {
  handlers = callbacks;
  busy = busyPage($("members"), $("members-status"), {
    refused: callbacks.refused,
    errors: { 400: "whoInvalid", 409: "whoKnown" },
  });
  busyEvening = busyPage($("members"), $("evening-note"), { refused: callbacks.refused });
}

async function change(path, body) {
  const { members, evening } = await (await api(path, body)).json();
  $("member-list").replaceChildren(...members.map(row));
  showEvening(evening);
  return members;
}

export function loadMembers() {
  $("member-list").replaceChildren();
  $("evening").hidden = true;
  return busy("loading", async () => ((await change("members")).length ? null : "noMembers"));
}

function row({ id, userId, username, name }) {
  const item = $("member-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const handle = username && `@${username}`;
  const label = name || handle || `ID ${userId}`;
  item.querySelector(".name").textContent = label;
  item.querySelector(".avatar").textContent = name || username ? [...(name || username)][0].toUpperCase() : "#";
  item.classList.toggle("waiting", !name);
  // The bot only learns someone's name when they first open it.
  item.querySelector(".about").textContent = name
    ? [handle, `ID ${userId}`].filter(Boolean).join("  |  ")
    : t("notOpened");
  item.querySelector(".remove").addEventListener("click", async () => {
    if (!(await handlers.confirmed("confirmRemove", [...label].slice(0, 30).join("")))) return;
    busy("loading", async () => {
      await change("members/remove", { id });
      return ["memberRemoved", label];
    });
  });
  return item;
}

$("add-member").addEventListener("submit", (event) => {
  event.preventDefault();
  $("who").blur();
  busy("loading", async () => {
    await change("members/add", { who: $("who").value });
    $("who").value = "";
    return ["memberAdded", handlers.botName()];
  });
});

// ---- The list of new reports that the bot sends each day ----

// The server knows the time in minutes after midnight in UTC, and this page shows the one of the user's own clock.
const DAY = 24 * 60;
const pad = (n) => String(n).padStart(2, "0");
const toClock = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const shifted = (minutes, by) => (minutes + by + DAY) % DAY;
const fromUtc = (minutes) => toClock(shifted(minutes, -new Date().getTimezoneOffset()));
const toUtc = (clock) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return shifted(hours * 60 + minutes, new Date().getTimezoneOffset());
};
const USUAL = "18:00";

function showEvening(at) {
  $("evening").hidden = false;
  $("evening-on").checked = at !== null;
  $("evening-when").hidden = at === null;
  if (at === null) $("evening-time").value ||= USUAL;
  else if (document.activeElement !== $("evening-time")) $("evening-time").value = fromUtc(at);
  setText($("evening-note"), ...eveningNote(at === null ? null : fromUtc(at)));
}
const eveningNote = (clock) => (clock ? ["eveningAt", clock] : ["eveningOff"]);

function saveEvening() {
  const clock = $("evening-on").checked ? $("evening-time").value : null;
  if (clock === "") return; // still being typed
  $("evening-when").hidden = !clock;
  busyEvening("loading", async () => {
    await change("members/evening", { at: clock && toUtc(clock) });
    return eveningNote(clock);
  }, { typing: true });
}

let timer;
$("evening-on").addEventListener("change", saveEvening);
$("evening-time").addEventListener("input", () => { // on a computer it changes with every digit
  clearTimeout(timer);
  timer = setTimeout(saveEvening, 700);
});
