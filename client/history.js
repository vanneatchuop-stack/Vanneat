import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { t, translate } from "./i18n.js";
import { canShare, shareReport } from "./share.js";
import { fetchReport } from "./stored.js";

const $ = (id) => document.getElementById(id);
const list = $("reports");
let busy;
let oldest; // when the last report in the list was sent
let handlers; // { open(report, asNew), refused() }

export function setUpHistory(callbacks) {
  handlers = callbacks;
  busy = busyPage($("history"), $("history-status"), callbacks);
}

export async function loadHistory() {
  clearTimeout(searchTimer);
  list.replaceChildren();
  $("older").hidden = true;
  $("search").value = "";
  $("search-clear").hidden = true;
  await loadPage({ fresh: true });
  $("search-box").hidden = !list.children.length;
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
  part("name").textContent = report.title;
  part("about").textContent = [report.project, report.date.split("-").reverse().join("/"), report.author, ...report.groups]
    .filter(Boolean).join("  |  ");
  part("awaited").textContent = report.waiting ? t("waitingFor", report.waiting) : "";
  part("edit").hidden = !report.mine; // a correction keeps the number, so only its author may make one
  part("edit").addEventListener("click", () => reopen(report, false));
  part("copy").addEventListener("click", () => reopen(report, true));
  part("send").addEventListener("click", () => busy("sending", async () => {
    await api("history/send", { id: report.id });
    return "resent";
  }));
  part("share").hidden = !canShare() || Boolean(report.waiting); // only once it is signed
  part("share").addEventListener("click", () => busy("loading", () => shareReport(report.id)));
  return item;
}

function reopen({ id }, asNew) {
  return busy("loading", async () => handlers.open(await fetchReport("history", id), asNew));
}

$("older").addEventListener("click", () => loadPage());
