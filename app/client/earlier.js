import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { showMarks } from "./marks.js";
import { fetchReport } from "./stored.js";

// Picks a photo from a report that was sent, to stand beside a new one as "before".
const $ = (id) => document.getElementById(id);
const dialog = $("earlier");
const list = $("earlier-reports");
const search = $("earlier-search");
let busy;
let handlers; // { choose(photo), refused() }
let current; // the id of the report on the screen, which is not an earlier one
let oldest; // when the last report in the list was sent
let latest = null; // { id, project, photos } of the report that was opened last, so that its next photo is quick to reach

export function setUpEarlier({ choose, refused }) {
  handlers = { choose };
  busy = busyPage(dialog, $("earlier-status"), {
    refused() {
      dialog.close();
      refused();
    },
  });
}

// Shows the reports of this project first, if there are any.
export async function openEarlier(project, id) {
  current = id;
  dialog.showModal();
  if (latest?.project === project && latest.id !== id) return showPhotos(latest.photos);
  search.value = project;
  await showReports();
  if (project && search.value === project && !list.children.length && dialog.open) {
    search.value = "";
    await showReports();
  }
}

const showsPhotos = () => !$("earlier-photos").hidden;

function show(photos) {
  $("earlier-photos").hidden = !photos;
  $("earlier-box").hidden = list.hidden = photos;
  if (photos) $("earlier-older").hidden = true;
}

// Back to the reports, or out of the list
export function leaveEarlier() {
  if (showsPhotos()) showReports();
  else dialog.close();
}

// More of them come below the others, else the list starts again. All this can be left while it is loading.
function showReports(more = false) {
  if (!more) {
    clearPhotos();
    show(false);
  }
  $("earlier-clear").hidden = !search.value;
  return busy("loading", async (isLatest) => {
    const found = await (await api("history", { before: more ? oldest : undefined, search: search.value.trim() })).json();
    if (!isLatest() || showsPhotos()) return null;
    if (!more) list.replaceChildren();
    list.append(...found.reports.filter(({ id, photos, isCopy }) => photos && !isCopy && id !== current).map(row));
    oldest = found.reports.at(-1)?.sentAt;
    $("earlier-older").hidden = !found.more;
    return list.children.length ? null : "noEarlier";
  }, { typing: true });
}
$("earlier-older").addEventListener("click", () => showReports(true));

let timer;
function searchSoon(wait) {
  clearTimeout(timer);
  timer = setTimeout(() => dialog.open && !showsPhotos() && showReports(), wait);
}
search.addEventListener("input", () => searchSoon(300));
search.addEventListener("keydown", (event) => {
  if (event.key === "Enter") event.target.blur(); // closes the keyboard
});
$("earlier-clear").addEventListener("click", () => {
  search.value = "";
  searchSoon(0);
});

function row(report) {
  const item = $("earlier-row").content.firstElementChild.cloneNode(true);
  const part = (name) => item.querySelector(`.${name}`);
  part("name").textContent = report.title;
  part("about").textContent = [report.project, report.date.split("-").reverse().join("/"), report.number].filter(Boolean).join("  |  ");
  part("use").addEventListener("click", () => busy("loading", async (isLatest) => {
    const { project = "", photos } = await fetchReport("history", report.id);
    if (!isLatest() || !dialog.open) return null;
    latest = { id: report.id, project, photos };
    showPhotos(photos);
    return null;
  }, { typing: true }));
  return item;
}

function clearPhotos() {
  for (const img of $("earlier-photos").querySelectorAll("img")) URL.revokeObjectURL(img.src);
  $("earlier-photos").replaceChildren();
}

function showPhotos(photos) {
  clearPhotos();
  $("earlier-status").replaceChildren();
  show(true);
  $("earlier-photos").append(...photos.map((photo) => {
    const button = $("earlier-photo").content.firstElementChild.cloneNode(true);
    const img = button.querySelector("img");
    const marks = button.querySelector(".marks");
    marks.setAttribute("preserveAspectRatio", "xMidYMid slice");
    img.addEventListener("load", () => showMarks(marks, { ...photo, width: img.naturalWidth, height: img.naturalHeight }));
    img.src = URL.createObjectURL(new Blob([photo.jpeg], { type: "image/jpeg" }));
    button.querySelector(".name").textContent = photo.caption ?? "";
    button.addEventListener("click", () => {
      dialog.close();
      handlers.choose(photo);
    });
    return button;
  }));
  $("earlier-photos").parentElement.scrollTop = 0;
}

$("earlier-back").addEventListener("click", leaveEarlier);
dialog.addEventListener("close", clearPhotos);
dialog.addEventListener("click", (event) => {
  if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dialog.close(); // tapped outside
});
