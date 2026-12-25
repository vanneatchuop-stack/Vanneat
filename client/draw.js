import { isItem, letterSize, markSpace, showMarks, svgElement } from "./marks.js";
import { toPicture } from "./photo.js";
import { measureLabel } from "./raster.js";
import { t } from "./i18n.js";

const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const dialog = $("draw");
const words = $("words");
const board = $("draw-marks");
const chosen = (name) => dialog.querySelector(`input[name="${name}"]:checked`).value;

const LETTERS = 56; // height of the letters in a new text, where the photo's longer side is 1000
const SMALLEST = 50; // shorter side of a text or picture
const GRIP = 13; // radius of the round handles, in screen pixels
const REACH = 24; // how far from the middle of a handle a finger may land

let photo; // the photo being drawn on; its marks change as soon as a stroke ends
let changed;
let history; // earlier versions of its marks, for Undo
let selected; // the text or picture that can now be moved, resized or removed
let editing; // the text whose words are being changed, or null for a new one

export function openDrawing(target, src, onChange) {
  photo = target;
  changed = onChange;
  history = [];
  selected = null;
  $("draw-photo").src = src;
  dialog.showModal();
  refresh();
}

function refresh(marks = photo.marks ?? []) {
  showMarks(board, { ...photo, marks });
  if (selected) showHandles();
  $("draw-undo").disabled = !history.length && !photo.marks?.length;
  $("draw-clear").disabled = !photo.marks?.length;
}

function setMarks(marks) {
  photo.marks = marks;
  refresh();
  changed();
}

// A change that Undo can take back.
function commit(marks, select = null) {
  history.push(photo.marks ?? []);
  selected = select;
  setMarks(marks);
}

const swap = (from, to) => photo.marks.map((mark) => (mark === from ? to : mark));

// ---- Positions ----

// Where a finger is, in the photo's own coordinates.
function exactPosition(event) {
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(board.getScreenCTM().inverse());
  return [x, y];
}

// The same, but never outside the photo.
function position(event) {
  const space = markSpace(photo);
  const [x, y] = exactPosition(event);
  const within = (value, max) => Math.round(Math.max(0, Math.min(value, max)));
  return [within(x, space.width), within(y, space.height)];
}

const distance = (p, [x, y]) => Math.hypot(x - p.at(-2), y - p.at(-1));
const screenPixel = () => 1 / board.getScreenCTM().a;

// Keeps a text or picture inside the photo, and makes it smaller if it is too large.
function fit(x, y, width, height) {
  const space = markSpace(photo);
  const scale = Math.min(1, space.width / width, space.height / height);
  const [w, h] = [width * scale, height * scale];
  const left = Math.max(0, Math.min(x, space.width - w));
  const top = Math.max(0, Math.min(y, space.height - h));
  return [left, top, left + w, top + h];
}

function centred(width, height) {
  const space = markSpace(photo);
  return fit((space.width - width) / 2, (space.height - height) / 2, width, height);
}

// ---- Moving, resizing and removing a text or picture ----

function showHandles() {
  const [x1, y1, x2, y2] = selected.points;
  const px = screenPixel();
  const r = GRIP * px;
  const handle = (kind, x, y, icon) => {
    const group = svgElement("g", { class: `grip ${kind}`, transform: `translate(${x} ${y})`, "stroke-width": 2.5 * px });
    group.append(svgElement("circle", { r }), svgElement("path", { d: icon(r * 0.38) }));
    return group;
  };
  board.append(
    svgElement("rect", { class: "frame", x: x1, y: y1, width: x2 - x1, height: y2 - y1, "stroke-width": 2 * px, "stroke-dasharray": `${6 * px} ${5 * px}` }),
    handle("remove", x1, y1, (a) => `M${-a} ${-a}L${a} ${a}M${a} ${-a}L${-a} ${a}`),
    handle("resize", x2, y2, (a) => `M${-a} ${-a}L${a} ${a}M${-a} 0V${-a}H0M${a} 0V${a}H0`),
  );
}

const inside = ([x, y], [x1, y1, x2, y2]) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
const itemAt = (point) => (photo.marks ?? []).findLast((mark) => isItem(mark) && inside(point, mark.points)) ?? null;

// What a finger on the selected text or picture would do: "remove", "resize", "move" or null.
function gripAt(event) {
  if (!selected) return null;
  const point = exactPosition(event);
  const [x1, y1, x2, y2] = selected.points;
  const reach = REACH * screenPixel();
  const near = [["remove", distance([x1, y1], point)], ["resize", distance([x2, y2], point)]].sort((a, b) => a[1] - b[1])[0];
  if (near[1] <= reach) return near[0];
  return inside(point, selected.points) ? "move" : null;
}

function adjust(event, grip) {
  const item = selected;
  const [x1, y1, x2, y2] = item.points;
  const [width, height] = [x2 - x1, y2 - y1];
  const from = exactPosition(event);
  const space = markSpace(photo);
  return {
    move(e) {
      const to = exactPosition(e);
      if (selected === item && distance(from, to) < 5 * screenPixel()) return; // still a tap
      let points;
      if (grip === "resize") {
        // The corner follows the finger as closely as the shape allows.
        const wanted = 1 + ((to[0] - from[0]) * width + (to[1] - from[1]) * height) / (width ** 2 + height ** 2);
        const largest = Math.min((space.width - x1) / width, (space.height - y1) / height);
        const scale = Math.min(largest, Math.max(wanted, SMALLEST / Math.min(width, height)));
        points = [x1, y1, x1 + width * scale, y1 + height * scale];
      } else points = fit(x1 + to[0] - from[0], y1 + to[1] - from[1], width, height);
      selected = { ...item, points };
      refresh(swap(item, selected));
    },
    end() {
      if (selected !== item) commit(swap(item, selected), selected);
      else if (grip === "remove") commit(photo.marks.filter((mark) => mark !== item));
      else if (grip === "move" && item.tool === "text") openWords(item);
    },
  };
}

// ---- Drawing ----

function draw(event) {
  const earlier = photo.marks ?? [];
  const mark = { tool: chosen("tool"), color: chosen("color"), points: position(event) };
  selected = null;
  refresh(mark.tool === "pen" ? [...earlier, mark] : earlier);
  return {
    move(e) {
      const point = position(e);
      if (mark.tool !== "pen") mark.points = [...mark.points.slice(0, 2), ...point];
      else if (distance(mark.points, point) > 5) mark.points.push(...point);
      refresh([...earlier, mark]);
    },
    end() {
      const start = mark.points.slice(0, 2);
      const tapped = mark.points.length <= 6 && distance(start, mark.points.slice(-2)) < 20;
      const item = tapped && itemAt(start);
      if (item) selected = item;
      // A tap leaves a dot with the pen, but is no arrow, circle or rectangle.
      if (item || (tapped && mark.tool !== "pen")) refresh();
      else commit([...earlier, mark]);
    },
  };
}

board.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  board.setPointerCapture(event.pointerId);
  const grip = gripAt(event);
  const gesture = grip ? adjust(event, grip) : draw(event);
  const move = (e) => e.pointerId === event.pointerId && gesture.move(e);
  const end = (e) => {
    if (e.pointerId !== event.pointerId) return;
    board.removeEventListener("pointermove", move);
    board.removeEventListener("lostpointercapture", end);
    gesture.end();
  };
  board.addEventListener("pointermove", move);
  board.addEventListener("lostpointercapture", end);
});

// ---- Text ----

function openWords(item) {
  editing = item;
  $("words-text").value = item?.text ?? "";
  words.showModal();
  $("words-text").focus();
}

export const addText = () => openWords(null);

$("words-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const target = photo;
  const item = editing;
  const text = $("words-text").value.trim();
  words.close();
  if (!text) {
    if (item) commit(photo.marks.filter((mark) => mark !== item));
    return;
  }
  if (text === item?.text) return;
  const size = item ? letterSize(item) : LETTERS;
  const { lines, width, height } = await measureLabel(text, size, markSpace(photo).width * 0.92);
  if (photo !== target) return;
  const points = item ? fit(item.points[0], item.points[1], width, height) : centred(width, height);
  const mark = { tool: "text", color: item?.color ?? chosen("color"), text, lines, points };
  commit(item ? swap(item, mark) : [...(photo.marks ?? []), mark], mark);
});

dialog.addEventListener("change", ({ target }) => {
  if (target.name !== "color" || selected?.tool !== "text") return;
  const mark = { ...selected, color: target.value };
  commit(swap(selected, mark), mark);
});

// ---- Pictures ----

export async function addPicture(file) {
  const target = photo;
  let picture;
  try {
    picture = await toPicture(file);
  } catch (err) {
    console.error(err);
    tg?.showAlert?.(t("badPhotos", 1));
    return;
  }
  if (!dialog.open || photo !== target) return;
  const space = markSpace(photo);
  const scale = Math.min((space.width * 0.45) / picture.width, (space.height * 0.45) / picture.height);
  const mark = { tool: "picture", jpeg: picture.jpeg, points: centred(picture.width * scale, picture.height * scale) };
  commit([...(photo.marks ?? []), mark], mark);
}

$("draw-text").addEventListener("click", addText);
$("draw-picture").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (file) addPicture(file);
});

// ---- Buttons ----

$("draw-undo").addEventListener("click", () => {
  selected = null;
  setMarks(history.length ? history.pop() : photo.marks.slice(0, -1));
});
$("draw-clear").addEventListener("click", () => commit([]));
$("draw-done").addEventListener("click", () => dialog.close());
addEventListener("resize", () => dialog.open && refresh()); // the handles keep their size on the screen
