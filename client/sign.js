import { edgesOf, strokesPath, svgElement } from "./marks.js";
import { onPress, pointIn } from "./pointer.js";

// Signing with a finger. A signature is a list of strokes, each [x, y, x, y, ...].
const $ = (id) => document.getElementById(id);
const dialog = $("pad");
const board = $("pad-ink");
const STEP = 3; // between two points of a stroke, where the board is 1000 wide
const ROOM = 20; // around a signature
const SMALLEST = [380, 130]; // a small signature is not made larger than one of this size

let strokes;
let accepted; // whether Done counts: after a change, or from the start
let onDone;

// Shows an earlier signature, if there is one. done(strokes) is only called after a change, unless the
// earlier signature may also be used as it is.
export function openPad({ role, name, note, signature, reuse = false }, done) {
  [strokes, accepted, onDone] = [signature ?? [], reuse, done];
  $("pad-role").textContent = role;
  $("pad-name").textContent = name;
  $("pad-note").textContent = note;
  dialog.showModal();
  show();
}

const inkPath = (list) => svgElement("path", { d: strokesPath(list) });

function show(unfinished) {
  board.replaceChildren(inkPath(unfinished ? [...strokes, unfinished] : strokes));
  $("pad-clear").disabled = !strokes.length;
}

function change(list) {
  [strokes, accepted] = [list, true];
  show();
}

onPress(board, (event) => {
  const position = (e) => pointIn(board, e).map(Math.round);
  const stroke = position(event);
  show(stroke);
  return {
    move(e) {
      // Phones notice a finger more often than they draw the screen.
      const events = e.getCoalescedEvents?.() ?? [];
      for (const [x, y] of (events.length ? events : [e]).map(position)) {
        if (Math.hypot(x - stroke.at(-2), y - stroke.at(-1)) >= STEP) stroke.push(x, y);
      }
      show(stroke);
    },
    end: () => change([...strokes, stroke]),
  };
});

$("pad-clear").addEventListener("click", () => change([]));
$("pad-done").addEventListener("click", () => {
  dialog.close();
  if (accepted) onDone(strokes);
});

// Shows a signature in a small <svg>, as large as fits.
export function showSignature(svg, list) {
  svg.replaceChildren();
  if (!list.length) return;
  const [left, top, right, bottom] = edgesOf(list);
  const size = [right - left, bottom - top].map((length, axis) => Math.max(length + ROOM * 2, SMALLEST[axis]));
  svg.setAttribute("viewBox", [(left + right - size[0]) / 2, (top + bottom - size[1]) / 2, ...size].join(" "));
  svg.append(inkPath(list));
}
