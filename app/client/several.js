import { setText, t } from "./i18n.js";

// Ticking photos in the list, to change all of them at once.
const $ = (id) => document.getElementById(id);
const form = $("form");
const list = $("photos");
let onSwitch; // when this starts or ends

const boxOf = (row) => row.querySelector(".tick-off input");
const cards = () => [...list.children].filter((row) => row.photo);

export const isChoosing = () => form.classList.contains("choosing");
export const chosen = () => cards().filter((card) => boxOf(card).checked);

// The photos that a heading stands above, up to the next one
export function under(heading) {
  const found = [];
  for (let row = heading.nextElementSibling; row?.photo; row = row.nextElementSibling) found.push(row);
  return found;
}

export function choosePhotos(on) {
  if (on === isChoosing()) return;
  form.classList.toggle("choosing", on);
  $("select").setAttribute("aria-pressed", on);
  $("several").hidden = !on;
  for (const row of list.children) {
    boxOf(row).checked = false;
    for (const part of row.children) if (!part.matches(".tick-off")) part.inert = on;
  }
  last = null;
  showChosen();
  onSwitch();
}

export function setUpSeveral(callback) {
  onSwitch = callback;
  $("select").addEventListener("click", () => choosePhotos(!isChoosing()));
  $("several-done").addEventListener("click", () => choosePhotos(false));
}

function showChosen() {
  const [all, count] = [cards(), chosen().length];
  for (const [i, card] of all.entries()) boxOf(card).setAttribute("aria-label", t("photoNumber", i + 1));
  for (const row of list.children) {
    if (row.photo) continue;
    const [box, below] = [boxOf(row), under(row)];
    const ticked = below.filter((card) => boxOf(card).checked).length;
    box.setAttribute("aria-label", row.querySelector("textarea").value || t("subheading"));
    box.disabled = !below.length;
    box.checked = Boolean(ticked) && ticked === below.length;
    box.indeterminate = ticked > 0 && ticked < below.length;
  }
  if (count) setText($("several-status"), "severalCount", count);
  else setText($("several-status"), "severalNote");
  for (const button of $("several").querySelectorAll(".steps button")) button.disabled = !count;
  $("several-all").disabled = false;
  $("several-all").setAttribute("aria-pressed", count === all.length);
}

$("several-all").addEventListener("click", () => {
  const isAll = chosen().length === cards().length;
  for (const card of cards()) boxOf(card).checked = !isAll;
  showChosen();
});

// The box of a heading ticks all photos below it. With the Shift key, a click ticks all photos since the last one.
let last = null; // the row that was ticked last
list.addEventListener("click", (event) => {
  if (!event.target.matches(".tick-off input")) return;
  const { target: box, shiftKey } = event;
  const row = box.closest("li");
  const rows = [...list.children];
  const [from, to] = [rows.indexOf(shiftKey && last ? last : row), rows.indexOf(row)].sort((a, b) => a - b);
  const wanted = [...rows.slice(Math.max(from, 0), to + 1), ...(row.photo ? [] : under(row))];
  for (const other of wanted) boxOf(other).checked = box.checked;
  last = row;
  showChosen();
});
// To tick a photo changes nothing in the report.
list.addEventListener("input", (event) => event.target.matches(".tick-off input") && event.stopPropagation());

// ---- The heading for them ----

const dialog = $("under");
let use; // what to do with the answer

// Asks for a heading: one of the headings in the list, each { text, ... }, or the words of a new one. onChoose gets it.
export function askHeading(headings, onChoose) {
  use = onChoose;
  $("under-text").value = "";
  $("under-list").replaceChildren(...headings.map((heading) => {
    const item = $("phrase").content.firstElementChild.cloneNode(true);
    const [pick, drop] = item.children;
    drop.remove();
    pick.textContent = heading.text;
    pick.addEventListener("click", () => answer(heading));
    return item;
  }));
  dialog.showModal();
  if (!headings.length) $("under-text").focus();
}

function answer(heading) {
  dialog.close();
  use(heading);
}

$("under-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("under-text").value.trim().replace(/\s+/g, " ");
  if (text) answer({ text });
  else dialog.close();
});
$("under-text").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  $("under-form").requestSubmit();
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog && event.clientY > dialog.getBoundingClientRect().bottom) dialog.close(); // tapped outside
});
