import { fit, isItem, markPath, markSpace, svgElement } from "./marks.js";

// A frame is the part of a photo that is kept: { turns, box }. turns counts quarter turns to the
// right, and box is [left, top, right, bottom] in shares of the turned photo.
export const WHOLE = { turns: 0, box: [0, 0, 1, 1] };
export const sameFrame = (a, b) => a.turns === b.turns && a.box.every((share, i) => share === b.box[i]);
export const uncropped = ({ turns }) => ({ turns, box: WHOLE.box });

// The size of that part, in the pixels of the photo.
export function partOf({ width, height }, { turns, box: [left, top, right, bottom] }) {
  const [w, h] = turns % 2 ? [height, width] : [width, height];
  return { width: w * (right - left), height: h * (bottom - top) };
}

// Where each point of the photo goes when that part is drawn width by height large.
export function placing(photo, frame, { width, height }) {
  const { width: w, height: h } = photo;
  const turn = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]][frame.turns];
  const part = partOf(photo, frame);
  const all = partOf(photo, uncropped(frame));
  return new DOMMatrix()
    .scale(width / part.width, height / part.height)
    .translate(-frame.box[0] * all.width, -frame.box[1] * all.height)
    .multiply(new DOMMatrix(turn));
}

// The marks of a photo of which another part is kept now. What was drawn stays on the thing it
// shows. Texts and pictures stay upright and as large as they are; only their middle moves along.
export function moveMarks(marks, photo, from, to) {
  const space = markSpace(partOf(photo, to));
  const { a, b, c, d, e, f } = placing(photo, to, space).multiply(placing(photo, from, markSpace(partOf(photo, from))).inverse());
  const round = (value) => Math.round(value * 10) / 10;
  const move = (x, y) => [round(a * x + c * y + e), round(b * x + d * y + f)];
  return marks.map((mark) => {
    const p = mark.points;
    if (!isItem(mark)) return { ...mark, points: p.flatMap((x, i) => (i % 2 ? [] : move(x, p[i + 1]))) };
    const [x1, y1, x2, y2] = p;
    const [width, height] = [x2 - x1, y2 - y1];
    const [x, y] = move((x1 + x2) / 2, (y1 + y2) / 2);
    const [left, top] = [x - width / 2, y - height / 2];
    const moved = { ...mark, points: [left, top, left + width, top + height] };
    return isShown(moved, space) ? { ...moved, points: fit(space, left, top, width, height) } : moved;
  });
}

// Whether any of a mark is on the photo. For a text or picture, its middle has to be.
export function isShown(mark, space) {
  const inside = ({ x, y }) => x >= 0 && x <= space.width && y >= 0 && y <= space.height;
  if (isItem(mark)) {
    const [x1, y1, x2, y2] = mark.points;
    return inside({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
  }
  const path = svgElement("path", { d: markPath(mark) });
  const length = path.getTotalLength();
  const step = 10;
  for (let at = 0; at < length + step; at += step) if (inside(path.getPointAtLength(at))) return true;
  return false;
}
