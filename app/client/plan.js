// The page with a plan, where the user taps the place of each photo. Two fingers make the plan larger.
import { setText, t } from "./i18n.js";
import { svgElement } from "./marks.js";
import { textWidth } from "./raster.js";
import { POINT, pointsOf, spotOf } from "./spots.js";

const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const dialog = $("plan");
const board = $("plan-board");
const image = $("plan-image");
const strip = $("plan-photos");

// In screen pixels:
const EDGE = 10; // around the plan
const LETTERS = 15; // on a point
const REACH = 24; // how far from a point a finger may land
const STILL = 9; // a finger that moves less than this only taps
const LARGEST = 8; // times as large as the whole plan

let now; // { photos, current, onChange, onRemove }: what is on the page
let view; // { scale, x, y, width, height } of the plan on the board, where scale 1 shows all of it

// photos: [{ src, caption, spot, partner }], where partner is the index of the other one of a pair, which has the same
// spot. onChange(spots) gets the spots of all photos after each change, and onRemove() is there to remove the plan.
export async function openPlan({ jpeg, ...page }) {
  const url = URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
  image.src = url;
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  if (dialog.open) return;
  now = { ...page, current: Math.max(0, page.photos.findIndex(({ spot }) => !spot)) };
  strip.replaceChildren(...now.photos.map(({ src }, i) => {
    const option = $("plan-photo-option").content.firstElementChild.cloneNode(true);
    const [input, img, number] = option.children;
    input.setAttribute("aria-label", t("photoNumber", i + 1));
    img.src = src;
    number.textContent = i + 1;
    return option;
  }));
  dialog.showModal();
  showPhoto(); // first, because it takes room from the plan
  show(1, 0, 0);
}

dialog.addEventListener("close", () => {
  now = null;
  fingers.clear();
  image.removeAttribute("src"); // gives the memory back
});

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Shows the plan at this scale, with its corner at x, y or as near as possible to that without empty room beside it.
function show(scale, x, y) {
  const { clientWidth, clientHeight } = board;
  const { naturalWidth, naturalHeight } = image;
  const whole = Math.min((clientWidth - EDGE * 2) / naturalWidth, (clientHeight - EDGE * 2) / naturalHeight);
  const [width, height] = [naturalWidth, naturalHeight].map((size) => size * whole * scale);
  const put = (at, size, room) => (size <= room - EDGE * 2 ? (room - size) / 2 : clamp(at, room - size - EDGE, EDGE));
  view = { scale, width, height, x: put(x, width, clientWidth), y: put(y, height, clientHeight) };
  Object.assign(image.style, { width: `${width}px`, height: `${height}px`, transform: `translate(${view.x}px, ${view.y}px)` });
  showPoints();
}

// Makes the plan so many times larger around a place on the board, and moves that place along.
function zoom(times, from, to = from) {
  const scale = clamp(view.scale * times, 1, LARGEST);
  const by = scale / view.scale;
  show(scale, to[0] - (from[0] - view.x) * by, to[1] - (from[1] - view.y) * by);
}

const placeOf = ([x, y]) => [view.x + x * view.width, view.y + y * view.height];

function showPoints() {
  const isCurrent = ({ photos }) => photos.includes(now.current);
  const points = pointsOf(now.photos).sort((a, b) => isCurrent(a) - isCurrent(b)); // that one lies on top
  const height = POINT.height * LETTERS;
  $("plan-points").setAttribute("viewBox", `0 0 ${board.clientWidth} ${board.clientHeight}`);
  $("plan-points").replaceChildren(...points.map((point) => {
    const [x, y] = placeOf(point.spot);
    const width = Math.max(height, textWidth(point.label, { size: LETTERS, bold: true }) + POINT.side * 2 * LETTERS);
    const words = svgElement("text", { x, y: y + POINT.middle * LETTERS, "font-size": LETTERS });
    words.textContent = point.label;
    const group = svgElement("g", { class: isCurrent(point) ? "point current" : "point" });
    group.append(svgElement("rect", { x: x - width / 2, y: y - height / 2, width, height, rx: height / 2, "stroke-width": POINT.edge * LETTERS }), words);
    return group;
  }));
}

// ---- The photo to place ----

function choose(index) {
  now.current = index;
  showPhoto();
  showPoints();
}

function showPhoto() {
  const { photos, current } = now;
  const photo = photos[current];
  $("plan-photo").hidden = strip.hidden = !photo;
  $("plan-empty").hidden = Boolean(photo);
  if (photo) {
    $("plan-photo").querySelector("img").src = photo.src;
    $("plan-photo").querySelector(".number").textContent = current + 1;
    $("plan-photo").querySelector(".name").textContent = photo.caption;
    setText($("plan-photo").querySelector("small"), photo.spot ? "movePoint" : "tapPlan");
    $("off-plan").hidden = !photo.spot;
    strip.children[current].firstElementChild.checked = true;
    strip.children[current].scrollIntoView({ inline: "center", block: "nearest" });
  }
  for (const [i, option] of [...strip.children].entries()) option.classList.toggle("placed", Boolean(photos[i].spot));
}

strip.addEventListener("input", ({ target }) => choose([...strip.children].indexOf(target.parentElement)));

// The other one of a pair always comes along.
function place(indexes, spot) {
  for (const i of indexes) for (const one of [i, now.photos[i].partner ?? i]) now.photos[one].spot = spot;
}
const tell = () => now.onChange(now.photos.map(({ spot }) => spot));

$("off-plan").addEventListener("click", () => {
  place([now.current], undefined);
  tell();
  choose(now.current);
});

// ---- Fingers on the plan ----

const fingers = new Map(); // where each one is on the board, by its id
let press; // since the first one landed: { from, isTap, point, beside, isMoved }, where beside is how far it is from the point there

const distance = ([x1, y1], [x2, y2]) => Math.hypot(x2 - x1, y2 - y1);
function at({ clientX, clientY }) {
  const { left, top } = board.getBoundingClientRect();
  return [clientX - left - board.clientLeft, clientY - top - board.clientTop];
}

// The point where a finger is, or the nearest one that it reaches
function pointAt(finger, points) {
  const reached = points.map((point) => ({ point, far: distance(placeOf(point.spot), finger) })).filter(({ far }) => far < REACH);
  return reached.sort((a, b) => a.far - b.far)[0]?.point;
}

// The middle of the fingers, and how far apart they are
function grip() {
  const [first, second = first] = [...fingers.values()];
  return { middle: [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2], apart: distance(first, second) || 1 };
}

const shareOf = ([x, y]) => [(x - view.x) / view.width, (y - view.y) / view.height];

// Puts the photo where the finger tapped and goes on with the next one that has no spot. A tap on a point means the same
// place, or chooses its photo if the current one has a spot already.
function tap(finger) {
  const { photos, current } = now;
  if (!photos.length) return;
  const there = pointAt(finger, pointsOf(photos));
  if (there && photos[current].spot) {
    choose(there.photos[(there.photos.indexOf(current) + 1) % there.photos.length]);
    return;
  }
  const [x, y] = shareOf(finger);
  const inside = [x * view.width, (1 - x) * view.width, y * view.height, (1 - y) * view.height]; // how far, from each side
  if (!there && Math.min(...inside) < -EDGE) return;
  place([current], there?.spot ?? spotOf(x, y));
  tell();
  tg?.HapticFeedback?.selectionChanged();
  const isLeft = (i) => !photos[i].spot;
  const order = [...photos.keys()].map((i) => (current + 1 + i) % photos.length);
  choose(order.find(isLeft) ?? current);
}

board.addEventListener("pointerdown", (event) => {
  if (event.button || fingers.size > 1) return;
  board.setPointerCapture(event.pointerId);
  const finger = at(event);
  fingers.set(event.pointerId, finger);
  if (fingers.size > 1) {
    press = { isMoved: press.isMoved };
    return;
  }
  const point = pointAt(finger, pointsOf(now.photos));
  const place = point && placeOf(point.spot);
  press = { from: finger, isTap: true, point, beside: place && [place[0] - finger[0], place[1] - finger[1]] };
});

board.addEventListener("pointermove", (event) => {
  if (!fingers.has(event.pointerId)) return;
  const before = grip();
  fingers.set(event.pointerId, at(event));
  const after = grip();
  if (press.isTap && distance(press.from, after.middle) < STILL) return;
  press.isTap = false;
  if (!press.point) return zoom(after.apart / before.apart, before.middle, after.middle);
  press.isMoved = true;
  place(press.point.photos, spotOf(...shareOf([after.middle[0] + press.beside[0], after.middle[1] + press.beside[1]])));
  if (press.point.photos.includes(now.current)) showPoints();
  else choose(press.point.photos[0]);
});

for (const type of ["pointerup", "pointercancel"]) {
  board.addEventListener(type, (event) => {
    if (!fingers.delete(event.pointerId) || fingers.size) return;
    if (press.isTap && type === "pointerup") tap(press.from);
    if (press.isMoved) tell();
  });
}

board.addEventListener("wheel", (event) => {
  event.preventDefault();
  zoom(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), at(event));
}, { passive: false });

// The arrow keys move the photo's point.
const KEYS = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] };
board.addEventListener("keydown", (event) => {
  const step = KEYS[event.key];
  if (!step || !now.photos.length) return;
  event.preventDefault();
  const [x, y] = now.photos[now.current].spot ?? [0.5, 0.5];
  place([now.current], spotOf(x + step[0], y + step[1]));
  tell();
  choose(now.current);
});

$("plan-done").addEventListener("click", () => dialog.close());
$("plan-remove").addEventListener("click", () => now.onRemove());
new ResizeObserver(() => dialog.open && show(view.scale, view.x, view.y)).observe(board);
