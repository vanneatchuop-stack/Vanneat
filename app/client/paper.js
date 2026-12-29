import { CHOICES, COLUMNS } from "./layout.js";

// The symbols for the two kinds of paper, which show how the photos are going to stand on a page.
const SHEETS = { portrait: [5, 2, 14, 20], landscape: [2, 5, 20, 14] }; // x, y, width and height
const EDGE = 2.6;
const GAP = 1.3;

function placesOn(paper, perPage) {
  const [left, top, width, height] = SHEETS[paper];
  const columns = COLUMNS[paper][perPage];
  const lines = perPage / columns;
  const w = (width - EDGE * 2 - GAP * (columns - 1)) / columns;
  const h = (height - EDGE * 2 - GAP * (lines - 1)) / lines;
  return Array.from({ length: perPage }, (_, i) => {
    const [x, y] = [left + EDGE + (i % columns) * (w + GAP), top + EDGE + Math.floor(i / columns) * (h + GAP)];
    return `M${x} ${y}h${w}v${h}h${-w}z`;
  }).join("");
}

// The number itself if there is a choice for it on this paper, or the next one
export const nextChoice = (paper, perPage) => CHOICES[paper].find((n) => n >= perPage);

// papers and numbers are the boxes with the options, each with its input. The paper that is not chosen shows how the
// photos would stand on it. A number that an earlier report has can be another one than those to choose from.
export function showPaper(papers, numbers) {
  const chosen = (box) => box.querySelector(":checked").value;
  const perPage = Number(chosen(numbers));
  for (const option of papers.children) {
    const { value, checked } = option.querySelector("input");
    option.querySelector(".places").setAttribute("d", placesOn(value, checked ? perPage : nextChoice(value, perPage)));
  }
  for (const option of numbers.children) {
    const n = Number(option.querySelector("input").value);
    option.hidden = n !== perPage && !CHOICES[chosen(papers)].includes(n);
  }
}
