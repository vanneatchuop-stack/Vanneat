import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { lineName, setText, short, t, translate } from "./i18n.js";
import { joinReports, weeksOf } from "./join.js";
import { localTime } from "./photo.js";
import { canShare, shareReport } from "./share.js";
import { fetchReport } from "./stored.js";

const $ = (id) => document.getElementById(id);
const list = $("reports");
let busy;
let oldest; // when the last report in the list was sent
let handlers; // { open(report, asNew, message), makeEnglish(id, load, onStep), tookBack(id, message), confirmed(...), refused(), onLayer(), maxPhotos }
let busyJoining;
const picked = new Map(); // the reports to join, by their id

export function setUpHistory(callbacks) {
  handlers = callbacks;
  busy = busyPage($("history"), $("history-status"), { ...callbacks, errors: { 429: "aiUsedUp" } });
  busyJoining = busyPage($("history"), $("join-status"), callbacks);
}

export async function loadHistory() {
  clearTimeout(searchTimer);
  onlyWeek = false;
  list.replaceChildren();
  $("older").hidden = true;
  $("search").value = "";
  $("search-clear").hidden = true;
  pick(false);
  await loadPage({ fresh: true });
  $("search-row").hidden = !list.children.length;
  $("join").hidden = $("weekly").hidden = list.children.length < 2;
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
  if (!on && onlyWeek) return loadHistory(); // shows all of them again
  picked.clear();
  $("history").classList.toggle("picking", on);
  $("join").setAttribute("aria-pressed", on);
  $("join-note").hidden = $("join-bar").hidden = !on;
  for (const details of list.querySelectorAll("details")) details.open = false;
  for (const box of list.querySelectorAll("input")) box.checked = false;
  showPicked();
  handlers.onLayer();
}
$("join").addEventListener("click", () => pick(!isPicking()));

const photosIn = (reports) => reports.reduce((sum, report) => sum + report.photos, 0);

function showPicked() {
  const photos = photosIn([...picked.values()]);
  const tooMany = photos > handlers.maxPhotos;
  if (!picked.size) $("join-status").replaceChildren();
  else if (tooMany) setText($("join-status"), "joinTooMany", photos, handlers.maxPhotos);
  else setText($("join-status"), "joinCount", picked.size, photos, handlers.maxPhotos);
  $("join-status").classList.toggle("error", tooMany);
  $("make-one").disabled = picked.size < 2 || tooMany;
}

const DAY = 24 * 60 * 60 * 1000;
const day = (date) => t("longDate", ...date.split("-").map(Number));

// Opens these reports as a new one. status is where the page says how far it is.
async function openJoined(wanted, status) {
  const reports = [];
  const sorted = [...wanted].sort((a, b) => a.sentAt - b.sentAt);
  for (const [i, { id }] of sorted.entries()) { // one at a time, because each can have 20 MB
    setText(status, "joining", i + 1, wanted.length);
    reports.push(await fetchReport("history", id));
  }
  const dates = reports.map(({ date }) => date).filter(Date.parse).sort();
  const isWeek = Date.parse(dates.at(-1)) - Date.parse(dates[0]) < 7 * DAY;
  const [first, last] = [dates[0], dates.at(-1)].map((date) => date?.split("-").slice(1).reverse().join("/"));
  const message = isWeek && first !== last ? ["weekJoined", reports.length, first, last] : "joined";
  await handlers.open(joinReports(reports, { title: t(isWeek ? "weekly" : "heading"), day, lineName }), true, message);
}

$("make-one").addEventListener("click", () => {
  const wanted = [...picked.values()];
  busyJoining(["joining", 1, wanted.length], () => openJoined(wanted, $("join-status")));
});

// ---- A weekly report, without ticking any ----

const weekDialog = $("week");
let onlyWeek = false; // the list has only the reports of one week

$("weekly").addEventListener("click", () => busy("loading", async () => {
  const { reports } = await (await api("history", { since: Date.now() - 15 * DAY })).json();
  const weeks = weeksOf(reports, localTime(new Date()).slice(0, 10));
  if (!weeks.length) return "noWeek";
  if (weeks.length === 1) return makeWeek(weeks[0]);
  $("week-list").replaceChildren(...weeks.map(weekRow));
  weekDialog.showModal();
  handlers.onLayer();
  return null;
}));

async function makeWeek(reports) {
  if (photosIn(reports) <= handlers.maxPhotos) return openJoined(reports, $("history-status"));
  // More than one report can hold, so the user says which ones to leave out.
  pick(true);
  onlyWeek = true;
  for (const report of reports) picked.set(report.id, report);
  list.replaceChildren(...reports.map(row));
  $("search-row").hidden = $("older").hidden = true;
  showPicked();
}

function weekRow(reports) {
  const item = $("project-row").content.firstElementChild.cloneNode(true);
  const part = (kind) => item.querySelector(`.${kind}`);
  const name = reports[0].project || t("noProject");
  part("avatar").textContent = [...name][0].toUpperCase();
  part("name").textContent = name;
  setText(part("about"), "weekAbout", reports.length, photosIn(reports));
  for (const kind of ["lines", "remove"]) part(kind).remove();
  part("use").addEventListener("click", () => {
    weekDialog.close();
    busy("loading", () => makeWeek(reports));
  });
  return item;
}

$("week-close").addEventListener("click", () => weekDialog.close());
weekDialog.addEventListener("click", (event) => {
  if (event.target === weekDialog && event.clientY < weekDialog.getBoundingClientRect().top) weekDialog.close(); // tapped outside
});

function reopen({ id }, asNew) {
  return busy("loading", async () => handlers.open(await fetchReport("history", id), asNew));
}

$("older").addEventListener("click", () => loadPage());
