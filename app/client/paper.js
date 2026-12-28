import { COLUMNS } from "./layout.js";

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

// Each option in the box has a value, "portrait" or "landscape", and a symbol.
export function showPlaces(box, perPage) {
  for (const option of box.children) {
    option.querySelector(".places").setAttribute("d", placesOn(option.querySelector("input").value, perPage));
  }
}
