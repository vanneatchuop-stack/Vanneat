import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { setText, short, t, translate } from "./i18n.js";
import { joinReports } from "./join.js";
import { canShare, shareReport } from "./share.js";
import { fetchReport } from "./stored.js";

const $ = (id) => document.getElementById(id);
const list = $("reports");
let busy;
let oldest; // when the last report in the list was sent
let handlers; // { open(report, asNew, message), makeEnglish(id, load, onStep), tookBack(id, message), confirmed(...), refused(), onPick(), maxPhotos }
let busyJoining;
const picked = new Map(); // the reports to join, by their id

export function setUpHistory(callbacks) {
  handlers = callbacks;
  busy = busyPage($("history"), $("history-status"), { ...callbacks, errors: { 429: "aiUsedUp" } });
  busyJoining = busyPage($("history"), $("join-status"), callbacks);
}

export async function loadHistory() {
  clearTimeout(searchTimer);
  list.replaceChildren();
  $("older").hidden = true;
  $("search").value = "";
  $("search-clear").hidden = true;
  pick(false);
  await loadPage({ fresh: true });
  $("search-row").hidden = !list.children.length;
  $("join").hidden = list.children.length < 2;
}

// Adds older reports to the list, or starts it again with the ones that match the search.
function loadPage({ fresh = false, typing = false } = {}) {
  const search = $("search").value.trim();
  return busy(typing ? null : "loading", async (isLatest) => {
    const { reports, more } = await (await api("history", { before: fresh ? undefined : oldest, search })).json();
    if (!isLatest()) return null;
    if (fresh) list.replaceChildren();
    list.append(...reports.map(row));
    oldest = reports.at(-1)?.sentAt;
    $("older").hidden = !more;
    if (list.children.length) return null;
    return search ? ["noMatch", search] : "noHistory";
  }, { typing });
}

let searchTimer;
function searchSoon(wait) {
  $("search-clear").hidden = !$("search").value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadPage({ fresh: true, typing: true }), wait);
}
$("search").addEventListener("input", () => searchSoon(300));
$("search").addEventListener("keydown", (event) => {
  if (event.key === "Enter") event.target.blur(); // closes the keyboard
});
$("search-clear").addEventListener("click", () => {
  $("search").value = "";
  $("search").focus();
  searchSoon(0);
});

function row(report) {
  const item = $("report-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const part = (name) => item.querySelector(`.${name}`);
  part("number").textContent = report.number;
  part("number").hidden = !report.number;
  part("copied").hidden = !report.isCopy;
  part("name").textContent = report.title;
  part("about").textContent = [report.project, report.date.split("-").reverse().join("/"), report.author, ...report.groups]
    .filter(Boolean).join("  |  ");
  const { waiting, returned } = report;
  part("awaited").textContent = waiting ? t("waitingFor", waiting) : returned ? t("returnedBy", returned.name, returned.note) : "";
  part("edit").hidden = !report.mine; // a correction keeps the number, so only its author may make one
  part("edit").addEventListener("click", () => reopen(report, false));
  part("copy").addEventListener("click", () => reopen(report, true));
  part("send").addEventListener("click", () => busy("sending", async () => {
    await api("history/send", { id: report.id });
    return "resent";
  }));
  const isSigned = !waiting && !returned; // or nobody had to sign it
  part("share").hidden = !canShare() || !isSigned;
  part("share").addEventListener("click", () => busy("loading", () => shareReport(report.id)));
  part("english").hidden = !report.hasKhmer || report.isCopy || !isSigned;
  part("english").addEventListener("click", () => busy("loading", () =>
    handlers.makeEnglish(report.id, () => fetchReport("history", report.id), (i, n) => setText($("history-status"), "translating", i, n))));
  part("take-back").hidden = !report.canTakeBack;
  part("take-back").addEventListener("click", () => takeBack(report, item));
  const box = item.querySelector("input");
  box.setAttribute("aria-label", report.title);
  box.checked = picked.has(report.id);
  box.addEventListener("change", () => {
    if (box.checked) picked.set(report.id, report);
    else picked.delete(report.id);
    showPicked();
  });
  return item;
}

async function takeBack(report, item) {
  if (!(await handlers.confirmed("confirmTakeBack", short(report.title)))) return;
  busy("loading", async () => {
    const { left } = await (await api("history/takeback", { id: report.id })).json();
    const message = left ? "takenBackLate" : "takenBack";
    item.replaceWith(row({ ...report, groups: [], waiting: "", canTakeBack: false }));
    handlers.tookBack(report.id, message);
    return message;
  });
}

// ---- One report from several ----

export const isPicking = () => $("history").classList.contains("picking");

// Lets the user tick reports, instead of opening them.
export function pick(on) {
  picked.clear();
  $("history").classList.toggle("picking", on);
  $("join").setAttribute("aria-pressed", on);
  $("join-note").hidden = $("join-bar").hidden = !on;
  for (const details of list.querySelectorAll("details")) details.open = false;
  for (const box of list.querySelectorAll("input")) box.checked = false;
  showPicked();
  handlers.onPick();
}
$("join").addEventListener("click", () => pick(!isPicking()));

function showPicked() {
  const photos = [...picked.values()].reduce((sum, report) => sum + report.photos, 0);
  const tooMany = photos > handlers.maxPhotos;
  if (!picked.size) $("join-status").replaceChildren();
  else if (tooMany) setText($("join-status"), "joinTooMany", photos, handlers.maxPhotos);
  else setText($("join-status"), "joinCount", picked.size, photos, handlers.maxPhotos);
  $("join-status").classList.toggle("error", tooMany);
  $("make-one").disabled = picked.size < 2 || tooMany;
}

const DAY = 24 * 60 * 60 * 1000;
const day = (date) => t("longDate", ...date.split("-").map(Number));

$("make-one").addEventListener("click", () => {
  const wanted = [...picked.values()].sort((a, b) => a.sentAt - b.sentAt);
  busyJoining(["joining", 1, wanted.length], async () => {
    const reports = [];
    for (const [i, { id }] of wanted.entries()) { // one at a time, because each can have 20 MB
      setText($("join-status"), "joining", i + 1, wanted.length);
      reports.push(await fetchReport("history", id));
    }
    const dates = reports.map(({ date }) => Date.parse(date)).filter(Boolean);
    const isWeek = Math.max(...dates) - Math.min(...dates) < 7 * DAY;
    await handlers.open(joinReports(reports, { title: t(isWeek ? "weekly" : "heading"), day }), true, "joined");
    return null;
  });
});

function reopen({ id }, asNew) {
  return busy("loading", async () => handlers.open(await fetchReport("history", id), asNew));
}

$("older").addEventListener("click", () => loadPage());
