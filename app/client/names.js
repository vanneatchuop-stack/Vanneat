import { projectKey } from "../shared/project.js";

// The names of the saved projects that fit what is typed in a text box, below it. A tap takes one over, so that a project
// has the same name in every report.
const MOST = 4; // names at once
const SLIPS = 4; // one wrong, missing or extra letter for each so many letters

// How many letters have to change until what is typed is the beginning of the name
function slips(typed, name) {
  let row = Array.from({ length: name.length + 1 }, (_, i) => i);
  for (const [i, letter] of [...typed].entries()) {
    const next = [i + 1];
    for (let j = 1; j <= name.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (name[j - 1] === letter ? 0 : 1));
    row = next;
  }
  return Math.min(...row);
}

// How well a name fits, where less is better, or Infinity if it does not
function distance(typed, name) {
  if (!typed || name.startsWith(typed)) return 0;
  const words = typed.split(" ");
  if (name.split(" ").some((word) => word.startsWith(typed))) return 1;
  if (words.every((word) => name.includes(word))) return 2;
  const wrong = slips(typed, name);
  return wrong <= Math.floor([...typed].length / SLIPS) ? 2 + wrong : Infinity;
}

export const fitting = (typed, projects) => projects
  .map((project) => ({ project, by: distance(projectKey(typed), projectKey(project.name)) }))
  .filter(({ by }) => by < Infinity).sort((a, b) => a.by - b.by).slice(0, MOST).map(({ project }) => project);

// saved() returns the projects to choose from: [{ id, name, location }]. use(project, before) gets the one that was tapped,
// and the name that was in the box when the user came to it.
export function setUpNames(box, list, { saved, use }) {
  let shown = [];
  let marked = -1; // the one that Enter takes
  let before = "";
  let typed = false;

  function mark(index) {
    marked = index;
    for (const [i, row] of [...list.children].entries()) row.setAttribute("aria-selected", i === index);
    if (index < 0) box.removeAttribute("aria-activedescendant");
    else box.setAttribute("aria-activedescendant", list.children[index].id);
  }

  function show() {
    const name = box.value.trim();
    // Until the user types, a saved project that is there already has the others below it.
    const others = saved().filter((project) => typed || project.name !== name);
    const words = others.length < saved().length ? "" : name;
    shown = document.activeElement === box ? fitting(words, others) : [];
    list.replaceChildren(...shown.map(({ name, location }, i) => {
      const row = Object.assign(document.createElement("li"), { id: `${list.id}-${i}` });
      row.setAttribute("role", "option");
      row.append(...[["name", name], ["about", location]].filter(([, text]) => text)
        .map(([className, textContent]) => Object.assign(document.createElement("span"), { className, textContent })));
      return row;
    }));
    list.hidden = !shown.length;
    mark(-1);
    reveal();
  }

  // Moves the page up if the keyboard is over the names, but the box itself always stays in sight.
  function reveal() {
    if (list.hidden) return;
    const { offsetTop, height } = window.visualViewport ?? { offsetTop: 0, height: innerHeight };
    const over = list.getBoundingClientRect().bottom + 8 - (offsetTop + height);
    const room = box.getBoundingClientRect().top - offsetTop - 60;
    if (over > 0 && room > 0) scrollBy(0, Math.min(over, room));
  }

  function take(index) {
    const project = shown[index];
    box.blur();
    if (project) use(project, before);
  }

  box.addEventListener("focus", () => {
    before = box.value;
    typed = false;
    show();
  });
  box.addEventListener("input", () => {
    typed = true;
    show();
  });
  box.addEventListener("blur", show);
  box.addEventListener("keydown", (event) => {
    if (list.hidden || event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) mark((marked + step + shown.length + (marked < 0 && step < 0 ? 1 : 0)) % shown.length);
    else if (event.key === "Enter" && marked >= 0) take(marked);
    else if (event.key === "Escape") list.hidden = true;
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  list.addEventListener("mousedown", (event) => event.preventDefault()); // else the box loses the focus, and the list goes before the tap counts
  list.addEventListener("click", ({ target }) => take([...list.children].indexOf(target.closest("li"))));
  window.visualViewport?.addEventListener("resize", reveal);
}
