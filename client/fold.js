import { growAll } from "./grow.js";

// The parts of the form that can be folded. Closed, each one says in a line what is in it. The phone remembers
// which ones are open.
const KEY = "open-parts";

export function setUpFolds(parts) {
  let open = [];
  try {
    open = JSON.parse(localStorage.getItem(KEY)) ?? [];
  } catch (err) {
    console.warn("open parts not known", err);
  }
  for (const part of parts) {
    part.open = open.includes(part.id);
    part.addEventListener("toggle", () => {
      growAll(); // the boxes in it had no height while it was closed
      try {
        localStorage.setItem(KEY, JSON.stringify(parts.filter((other) => other.open).map(({ id }) => id)));
      } catch (err) {
        console.warn("open parts not kept", err);
      }
    });
  }
}

export function showLine(part, words, isProblem = false) {
  const line = part.querySelector(".line");
  line.textContent = words.filter(Boolean).join("  |  ");
  line.classList.toggle("error", isProblem);
}
