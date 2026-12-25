import { api } from "./api.js";
import { setText, translate } from "./i18n.js";
import { readPhotos } from "./pdf.js";

const $ = (id) => document.getElementById(id);
const list = $("reports");
let oldest; // when the last report in the list was sent
let handlers; // { open(report, asNew), refused() }

export function setUpHistory(callbacks) {
  handlers = callbacks;
}

function say(key, isError = false) {
  if (key) setText($("history-status"), key);
  else $("history-status").replaceChildren();
  $("history-status").classList.toggle("error", isError);
}

// Runs one request at a time and explains a failure.
async function busy(message, action) {
  $("history").inert = true;
  say(message);
  try {
    say(await action());
  } catch (err) {
    console.error(err);
    if (err.status === 403) handlers.refused();
    say("historyFailed", true);
  }
  $("history").inert = false;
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
  part("name").textContent = [report.number, report.title].filter(Boolean).join("  ");
  part("about").textContent = [report.date.split("-").reverse().join("/"), report.author, report.group]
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
