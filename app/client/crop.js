// Turning a photo and choosing which part of it to keep. The whole photo stays on the phone, so
// that this can be changed or taken back later.
import { WHOLE, isShown, moveMarks, partOf, sameFrame, uncropped } from "./frame.js";
import { isItem, markSpace, showMarks, svgElement } from "./marks.js";
import { cut, loadImage, paint } from "./photo.js";
import { onPress, pointIn } from "./pointer.js";
import { t } from "./i18n.js";

const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const dialog = $("crop");
const area = dialog.querySelector(".board");
const board = $("crop-frame");

const SIDE = 1280; // of the photo on this screen
const SMALLEST = 150; // side of a frame, where the photo's longer side is 1000
// In screen pixels:
const REACH = 26; // how far from the edge of the frame a finger may land
const ARM = 22; // length of a corner
const THICK = 4;

let now; // { photo, onDone, whole, image, marks, before, frame }: what is on the screen, before and after the change

// A photo that was turned or cropped has a crop: { whole, turns, box, outside }, with the JPEG of the
// whole photo, its frame (see frame.js) and the marks that are not on it any more: [{ at, mark }],
// where at is the place among all marks, so that none comes back on top of another.
async function open(photo) {
  const { whole = photo.jpeg, turns, box, outside = [] } = photo.crop ?? WHOLE;
  const image = await loadImage(new Blob([whole], { type: "image/jpeg" }));
  const before = { turns, box };
  const marks = [...(photo.marks ?? [])];
  for (const { at, mark } of outside) marks.splice(at, 0, mark);
  return { photo, whole, image, marks, before, frame: before };
}

export async function openCrop(photo, onDone) {
  const opened = await open(photo);
  if (dialog.open) return;
  now = { ...opened, onDone };
  dialog.showModal();
  showPhoto();
}

// The photo, turned once more to the right
export async function turned(photo) {
  const opened = await open(photo);
  return changedPhoto({ ...opened, frame: toTheRight(opened.frame) });
}

dialog.addEventListener("close", () => {
  now = null;
  $("crop-photo").width = 0; // gives the memory back
});

function showPhoto() {
  paint($("crop-photo"), now.image, SIDE, { frame: uncropped(now.frame) });
  refresh();
}

// The turned photo, and the edges of the frame on it: [left, top, right, bottom]
const photoSpace = () => markSpace(partOf(now.image, uncropped(now.frame)));
function frameEdges({ width, height }) {
  return now.frame.box.map((share, i) => share * (i % 2 ? height : width));
}

function refresh() {
  const { frame, before } = now;
  const space = photoSpace();
  const [x1, y1, x2, y2] = frameEdges(space);
  board.setAttribute("viewBox", `0 0 ${space.width} ${space.height}`);
  const px = 1 / board.getScreenCTM().a;
  const [width, height] = [x2 - x1, y2 - y1];
  const out = (THICK / 2 - 0.5) * px; // the corners lie around the frame
  const arm = Math.min(ARM * px, width / 3, height / 3) + out;
  const corner = (x, y, right, down) => `M${x - right * out} ${y + down * arm}V${y - down * out}H${x + right * arm}`;
  const path = (name, thick, d) => svgElement("path", { class: name, "stroke-width": thick * px, d });
  board.replaceChildren(
    path("shade", 0, `M0 0H${space.width}V${space.height}H0ZM${x1} ${y1}V${y2}H${x2}V${y1}Z`),
    path("thirds", 1, [1, 2].map((n) => `M${x1 + (width * n) / 3} ${y1}V${y2}M${x1} ${y1 + (height * n) / 3}H${x2}`).join("")),
    path("edge", 1.5, `M${x1} ${y1}H${x2}V${y2}H${x1}Z`),
    path("corners", THICK, corner(x1, y1, 1, 1) + corner(x2, y1, -1, 1) + corner(x1, y2, 1, -1) + corner(x2, y2, -1, -1)),
  );
  showResult();
  $("crop-reset").disabled = sameFrame(frame, WHOLE);
}

// The marks lie over the frame as they will on the finished photo.
function showResult() {
  const { image, marks, before, frame } = now;
  const part = partOf(image, frame);
  const all = partOf(image, uncropped(frame));
  const space = markSpace(part);
  const scale = space.width / part.width;
  showMarks($("crop-marks"), {
    ...part, marks: moveMarks(marks, image, before, frame).filter((mark) => !isItem(mark) || isShown(mark, space)),
  });
  // The <svg> itself lies over the whole photo.
  const [left, top] = frame.box;
  $("crop-marks").setAttribute("viewBox", [-left * all.width, -top * all.height, all.width, all.height].map((v) => v * scale).join(" "));
}

function setFrame(frame) {
  now.frame = frame;
  refresh();
}

// ---- Moving the frame ----

// Which side of the frame a finger is on, along one axis: "low" for the left or top one, "high" for
// the right or bottom one, "middle" between them, or null if it is too far away.
function sideAt(at, low, high, reach) {
  const inner = Math.min(reach, (high - low) / 4); // leaves room to take a small frame in the middle
  if (at < low - reach || at > high + reach) return null;
  if (at < low + inner) return "low";
  return at > high - inner ? "high" : "middle";
}

// The same for both axes, or null if there is nothing to take hold of.
function holdAt(event) {
  const edges = frameEdges(photoSpace());
  const reach = REACH / board.getScreenCTM().a;
  const hold = pointIn(board, event).map((at, axis) => sideAt(at, edges[axis], edges[axis + 2], reach));
  return hold.includes(null) ? null : hold;
}

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

onPress(area, (event) => {
  const hold = holdAt(event);
  if (!hold) return null;
  const space = photoSpace();
  const edges = frameEdges(space);
  const from = pointIn(board, event);
  const whole = hold.every((side) => side === "middle"); // moves the frame and keeps its size
  board.classList.add("held");
  return {
    move(e) {
      if (!now) return; // closed with the back button in the meantime
      const to = pointIn(board, e);
      const box = [...now.frame.box];
      for (const [axis, size] of [space.width, space.height].entries()) {
        const by = to[axis] - from[axis];
        const [low, high] = [edges[axis], edges[axis + 2]];
        const smallest = Math.min(SMALLEST, size);
        if (whole) {
          const shift = clamp(by, -low, size - high);
          box[axis] = (low + shift) / size;
          box[axis + 2] = (high + shift) / size;
        }
        if (hold[axis] === "low") box[axis] = clamp(low + by, 0, high - smallest) / size;
        if (hold[axis] === "high") box[axis + 2] = clamp(high + by, low + smallest, size) / size;
      }
      setFrame({ ...now.frame, box });
    },
    end: () => board.classList.remove("held"),
  };
});

// Shows a mouse what it would take hold of.
const CURSORS = {
  "low low": "nwse-resize", "high high": "nwse-resize", "low high": "nesw-resize", "high low": "nesw-resize",
  "low middle": "ew-resize", "high middle": "ew-resize", "middle low": "ns-resize", "middle high": "ns-resize", "middle middle": "move",
};
area.addEventListener("pointermove", (event) => {
  if (event.pointerType === "mouse" && !event.buttons && now) area.style.cursor = CURSORS[holdAt(event)?.join(" ")] ?? "default";
});

// ---- Buttons ----

const toTheRight = ({ turns, box: [left, top, right, bottom] }) => ({ turns: (turns + 1) % 4, box: [1 - bottom, left, 1 - top, right] });

function turn(times, from) {
  for (let i = 0; i < times; i++) now.frame = toTheRight(now.frame);
  showPhoto();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  area.animate([{ transform: `rotate(${from}deg) scale(.8)` }, { transform: "none" }], { duration: 250, easing: "ease-out" });
}
$("turn-right").addEventListener("click", () => turn(1, -90));
$("turn-left").addEventListener("click", () => turn(3, 90));
$("crop-reset").addEventListener("click", () => {
  now.frame = WHOLE;
  showPhoto();
});

async function changedPhoto({ photo, whole, image, marks, before, frame }) {
  const all = moveMarks(marks, image, before, frame);
  if (sameFrame(frame, WHOLE)) return { ...photo, jpeg: whole, width: image.width, height: image.height, marks: all, crop: undefined };
  const space = markSpace(partOf(image, frame));
  const [shown, outside] = [[], []];
  for (const [at, mark] of all.entries()) {
    if (isShown(mark, space)) shown.push(mark);
    else outside.push({ at, mark });
  }
  return { ...photo, ...(await cut(whole, frame)), marks: shown, crop: { whole, ...frame, outside } };
}

$("crop-done").addEventListener("click", async () => {
  const mine = now;
  if (sameFrame(mine.frame, mine.before)) {
    dialog.close();
    return;
  }
  dialog.inert = true;
  try {
    const photo = await changedPhoto(mine);
    if (now !== mine) return; // left with the back button in the meantime
    mine.onDone(photo);
    dialog.close();
  } catch (err) {
    console.error(err);
    tg?.showAlert?.(t("badPhotos", 1));
  } finally {
    dialog.inert = false;
  }
});

addEventListener("resize", () => dialog.open && refresh()); // the corners keep their size on the screen
