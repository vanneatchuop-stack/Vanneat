import { growAll } from "./grow.js";

// The parts of the form that can be folded. Closed, each one says in a line what is in it. The phone remembers
// which ones are open. Until someone opens or closes one, they are open where there is room beside the photos.
const KEY = "open-parts";
const roomy = matchMedia("(min-width: 1240px)"); // as in the styles

export function setUpFolds(parts) {
  let open = null;
  try {
    open = JSON.parse(localStorage.getItem(KEY));
  } catch (err) {
    console.warn("open parts not known", err);
  }
  const show = () => { for (const part of parts) part.open = open ? open.includes(part.id) : roomy.matches; };
  show();
  roomy.addEventListener("change", show);
  for (const part of parts) {
    part.addEventListener("toggle", growAll); // the boxes in it had no height while it was closed
    part.querySelector("summary").addEventListener("click", () => {
      open = parts.filter((other) => (other === part ? !other.open : other.open)).map(({ id }) => id); // after this click
      try {
        localStorage.setItem(KEY, JSON.stringify(open));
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
