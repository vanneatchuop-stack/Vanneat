import { showMarks } from "./marks.js";

const $ = (id) => document.getElementById(id);
const dialog = $("draw");
const board = $("draw-marks");
const chosen = (name) => dialog.querySelector(`input[name="${name}"]:checked`).value;

let photo; // the photo being drawn on; its marks change as soon as a stroke ends
let changed;
let history; // earlier versions of its marks, for Undo

export function openDrawing(target, src, onChange) {
  photo = target;
  changed = onChange;
  history = [];
  $("draw-photo").src = src;
  refresh();
  dialog.showModal();
}

function refresh() {
  showMarks(board, photo);
  $("draw-undo").disabled = !history.length && !photo.marks?.length;
  $("draw-clear").disabled = !photo.marks?.length;
}

function setMarks(marks) {
  photo.marks = marks;
  refresh();
  changed();
}

// Where a finger is, in the photo's own coordinates and never outside the photo.
function position(event) {
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(board.getScreenCTM().inverse());
  const { width, height } = board.viewBox.baseVal;
  const within = (value, max) => Math.round(Math.max(0, Math.min(value, max)));
  return [within(x, width), within(y, height)];
}

const distance = (p, [x, y]) => Math.hypot(x - p.at(-2), y - p.at(-1));

board.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  board.setPointerCapture(event.pointerId);
  const earlier = photo.marks ?? [];
  const mark = { tool: chosen("tool"), color: chosen("color"), points: position(event) };
  const preview = () => showMarks(board, { ...photo, marks: [...earlier, mark] });

  const move = (e) => {
    if (e.pointerId !== event.pointerId) return;
    const point = position(e);
    if (mark.tool !== "pen") mark.points = [...mark.points.slice(0, 2), ...point];
    else if (distance(mark.points, point) > 5) mark.points.push(...point);
    preview();
  };
  const end = (e) => {
    if (e.pointerId !== event.pointerId) return;
    board.removeEventListener("pointermove", move);
    board.removeEventListener("lostpointercapture", end);
    // A tap leaves a dot with the pen, but is no arrow or circle.
    if (mark.tool !== "pen" && distance(mark.points.slice(0, 2), mark.points.slice(-2)) < 20) return refresh();
    history.push(earlier);
    setMarks([...earlier, mark]);
  };
  board.addEventListener("pointermove", move);
  board.addEventListener("lostpointercapture", end);
  if (mark.tool === "pen") preview();
});

$("draw-undo").addEventListener("click", () => {
  setMarks(history.length ? history.pop() : photo.marks.slice(0, -1));
});
$("draw-clear").addEventListener("click", () => {
  history.push(photo.marks);
  setMarks([]);
});
$("draw-done").addEventListener("click", () => dialog.close());
