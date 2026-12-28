import { growAll, keepOneLine } from "./grow.js";
import { USUAL_LINES, inEnglish, isSameLine, lineName, setText, short, translate } from "./i18n.js";

// Lines that a project has beside the usual fields, such as the weather or the number of workers. Whoever saved the
// project says which ones, the team fills them in, and those with words are in the PDF.
const MOST = 6;
const $ = (id) => document.getElementById(id);
const box = $("own-lines");
const wordsOf = (row) => row.querySelector("textarea");
const nameOf = new WeakMap(); // the name of each line in the form

// ---- In the form ----

export const linesNow = () => [...box.children].map((row) => ({ name: nameOf.get(row), value: wordsOf(row).value }));

// Shows these lines: [{ name, value }]
export function fillLines(lines) {
  box.replaceChildren(...lines.map(({ name, value }) => {
    const row = $("own-line").content.firstElementChild.cloneNode(true);
    translate(row);
    nameOf.set(row, name);
    wordsOf(row).value = value;
    return row;
  }));
  box.hidden = !lines.length;
  nameLines();
  growAll();
}

// Shows the lines with these names, and the others that have words or are just being written.
export function showLines(names) {
  const now = linesNow();
  const others = [...box.children].filter((row) => wordsOf(row).value.trim() || row.contains(document.activeElement)).map((row) => nameOf.get(row))
    .filter((other) => !names.some((name) => isSameLine(name, other)));
  const wanted = [...names, ...others];
  if (wanted.length === now.length && wanted.every((name, i) => isSameLine(name, now[i].name))) return nameLines();
  fillLines(wanted.map((name) => ({ name, value: now.find((line) => isSameLine(line.name, name))?.value ?? "" })));
}

// Writes the names in the language of the app, which can change.
function nameLines() {
  for (const row of box.children) row.firstElementChild.textContent = lineName(nameOf.get(row));
}
keepOneLine(box);

// ---- Which ones a project has ----

const dialog = $("line-names");
const list = $("line-list");
const text = $("line-text");
let choices = []; // { name, button }
let use; // what to do with the names

const isOn = ({ button }) => button.getAttribute("aria-pressed") === "true";
const chosen = () => choices.filter(isOn).map(({ name }) => name);

// Asks for the lines of a project, which has these now. onChange gets the names after others were chosen.
export function chooseLines(project, names, onChange) {
  use = (wanted) => { if (wanted.join("\n") !== names.join("\n")) onChange(wanted); };
  const usual = USUAL_LINES.map((key) => inEnglish(key)); // how they are saved
  choices = [];
  list.replaceChildren();
  for (const name of [...usual, ...names.filter((name) => !usual.includes(name))]) addChoice(name, names.includes(name));
  setText($("line-note"), "linesNote", short(project));
  text.value = "";
  showRoom();
  dialog.showModal();
}

function addChoice(name, isChosen) {
  const item = $("phrase").content.firstElementChild.cloneNode(true);
  const [button, drop] = item.children;
  drop.remove();
  button.textContent = lineName(name);
  button.setAttribute("aria-pressed", isChosen);
  button.addEventListener("click", () => {
    button.setAttribute("aria-pressed", !isOn({ button }));
    showRoom();
  });
  choices.push({ name, button });
  list.append(item);
}

// No more than so many
function showRoom() {
  const isFull = chosen().length >= MOST;
  for (const choice of choices) choice.button.disabled = isFull && !isOn(choice);
  text.disabled = isFull;
}

// Takes the name that was typed.
function add() {
  const name = text.value.trim().replace(/\s+/g, " ");
  text.value = "";
  if (!name || chosen().length >= MOST) return;
  const known = choices.find((choice) => isSameLine(choice.name, name));
  if (known) known.button.setAttribute("aria-pressed", true);
  else addChoice(name, true);
  showRoom();
}

text.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  add();
});
$("line-form").addEventListener("submit", (event) => {
  event.preventDefault();
  dialog.close();
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog && event.clientY > dialog.getBoundingClientRect().bottom) dialog.close(); // tapped outside
});
dialog.addEventListener("close", () => {
  add();
  use(chosen());
});
