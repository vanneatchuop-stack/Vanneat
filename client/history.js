import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { t, translate } from "./i18n.js";
import { readPhotos } from "./pdf.js";

const $ = (id) => document.getElementById(id);
const list = $("reports");
let busy;
let oldest; // when the last report in the list was sent
let handlers; // { open(report, asNew), refused() }

export function setUpHistory(callbacks) {
  handlers = callbacks;
  busy = busyPage($("history"), $("history-status"), callbacks);
}

export function loadHistory() {
  list.replaceChildren();
  oldest = undefined;
  $("older").hidden = true;
  return loadPage();
}

function loadPage() {
  return busy("loading", async () => {
    const { reports, more } = await (await api("history", { before: oldest })).json();
    list.append(...reports.map(row));
    oldest = reports.at(-1)?.sentAt ?? oldest;
    $("older").hidden = !more;
    return list.children.length ? null : "noHistory";
  });
}

function row(report) {
  const item = $("report-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const part = (name) => item.querySelector(`.${name}`);
  part("number").textContent = report.number;
  part("number").hidden = !report.number;
  // What still has to be fixed comes first.
  const { open, fixed } = report;
  part("status").hidden = !open && !fixed;
  part("status").dataset.status = open ? "open" : "fixed";
  part("status").textContent = open ? t("openCount", open) : t("fixedCount", fixed);
  part("name").textContent = report.title;
  part("about").textContent = [report.project, report.date.split("-").reverse().join("/"), report.author, report.group]
    .filter(Boolean).join("  |  ");
  part("edit").hidden = !report.mine; // a correction keeps the number, so only its author may make one
  part("edit").addEventListener("click", () => reopen(report, false));
  part("copy").addEventListener("click", () => reopen(report, true));
  part("send").addEventListener("click", () => busy("sending", async () => {
    await api("history/send", { id: report.id });
    return "resent";
  }));
  return item;
}

// The words come from the server, the photos from the PDF that Telegram keeps.
function reopen({ id }, asNew) {
  return busy("loading", async () => {
    const [details, jpegs] = await Promise.all([
      api("history/details", { id }).then((res) => res.json()),
      api("history/pdf", { id }).then((res) => res.arrayBuffer()).then(readPhotos),
    ]);
    if (jpegs.length !== details.photos.length) throw new Error("photos do not match the report");
    const photos = details.photos.map((photo, i) => ({ ...photo, jpeg: jpegs[i] }));
    await handlers.open({ ...details, photos }, asNew);
  });
}

$("older").addEventListener("click", loadPage);
