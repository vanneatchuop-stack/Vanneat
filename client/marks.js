// What is drawn on a photo. A mark is one of
//   { tool: "pen" | "arrow" | "circle" | "rectangle", color, points: [x, y, x, y, ...] }
//   { tool: "text", color, text, lines, points: [left, top, right, bottom] }
//   { tool: "picture", jpeg, points: [left, top, right, bottom] }
// Coordinates are measured so that the photo's longer side is 1000, which keeps a
// drawing the same on the thumbnail, the large photo and the PDF.
export const LINE_WIDTH = 9;
export const FRAME_WIDTH = 6; // the white edge of a picture
export const COLORS = { red: "#e5281e", yellow: "#ffd60a", blue: "#0a84ff", ink: "#12140f" };
export const lettersOn = (color) => (color === "yellow" ? "#12140f" : "#fff");

// Texts and pictures can be moved and resized.
export const isItem = ({ tool }) => tool === "text" || tool === "picture";

export function markSpace({ width, height }) {
  const scale = 1000 / Math.max(width, height);
  return { width: width * scale, height: height * scale };
}

// A text stands on a coloured label. These are in letter heights, with room for the
// vowels that Khmer has above and below the line.
export const LABEL = { leading: 1.55, baseline: 1.13, side: 0.55, edge: 0.2, corner: 0.35 };
export const labelHeight = (lines, size) => size * (lines.length * LABEL.leading + LABEL.edge * 2);
export const letterSize = ({ lines, points: [, top, , bottom] }) => (bottom - top) / labelHeight(lines, 1);

// Keeps a text or picture inside the photo, and makes it smaller if it is too large.
export function fit(space, x, y, width, height) {
  const scale = Math.min(1, space.width / width, space.height / height);
  const [w, h] = [width * scale, height * scale];
  const left = Math.max(0, Math.min(x, space.width - w));
  const top = Math.max(0, Math.min(y, space.height - h));
  return [left, top, left + w, top + h];
}

// The mark as an SVG path, which both the browser and the PDF can draw.
export function markPath({ tool, points: p }) {
  const [x1, y1] = p;
  const [x2, y2] = p.slice(-2);
  if (tool === "circle") {
    const rx = Math.max(1, Math.abs(x2 - x1) / 2);
    const ry = Math.max(1, Math.abs(y2 - y1) / 2);
    const left = Math.min(x1, x2);
    const y = (y1 + y2) / 2;
    return `M ${left} ${y} A ${rx} ${ry} 0 0 1 ${left + rx * 2} ${y} A ${rx} ${ry} 0 0 1 ${left} ${y}`;
  }
  if (tool === "rectangle") return `M ${x1} ${y1} H ${x2} V ${y2} H ${x1} Z`;
  if (tool === "arrow") {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const size = Math.min(60, Math.hypot(x2 - x1, y2 - y1) / 2);
    const side = (turn) =>
      `${Math.round(x2 - size * Math.cos(angle + turn))} ${Math.round(y2 - size * Math.sin(angle + turn))}`;
    return `M ${x1} ${y1} L ${x2} ${y2} M ${side(0.5)} L ${x2} ${y2} L ${side(-0.5)}`;
  }
  let path = `M ${x1} ${y1}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    path += ` Q ${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  }
  return `${path} L ${x2 + (p.length === 2 ? 0.1 : 0)} ${y2}`; // a single tap leaves a dot
}

// A signature is a list of strokes with the pen: the path of all of them, and its [left, top, right, bottom].
export const strokesPath = (strokes) => strokes.map((points) => markPath({ tool: "pen", points })).join(" ");
export function edgesOf(strokes) {
  const [across, down] = [0, 1].map((axis) => strokes.flat().filter((_, i) => i % 2 === axis));
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)];
}

export function svgElement(name, attributes = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
}

const urls = new WeakMap(); // the address of each picture, for as long as the page is open
function pictureUrl({ jpeg }) {
  if (!urls.has(jpeg)) urls.set(jpeg, URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" })));
  return urls.get(jpeg);
}

function labelElement(mark) {
  const [x, y, right, bottom] = mark.points;
  const size = letterSize(mark);
  const text = svgElement("text", { "font-size": size, fill: lettersOn(mark.color) });
  text.append(...mark.lines.map((line, i) => {
    const span = svgElement("tspan", { x: x + size * LABEL.side, y: y + size * (LABEL.edge + LABEL.baseline + i * LABEL.leading) });
    span.textContent = line;
    return span;
  }));
  const group = svgElement("g", { class: "label" });
  group.append(svgElement("rect", { x, y, width: right - x, height: bottom - y, rx: size * LABEL.corner, fill: COLORS[mark.color] }), text);
  return group;
}

function pictureElement(mark, earlier) {
  const [x, y, right, bottom] = mark.points;
  const place = { x, y, width: right - x, height: bottom - y };
  const href = pictureUrl(mark);
  const image = earlier.get(href) ?? svgElement("image", { href, preserveAspectRatio: "none" });
  for (const [key, value] of Object.entries(place)) image.setAttribute(key, value);
  const group = svgElement("g", { class: "picture" });
  group.append(image, svgElement("rect", { ...place, "stroke-width": FRAME_WIDTH }));
  return group;
}

// Shows a photo's marks in an <svg> that lies exactly over it. On a cropped photo they can
// reach past its edge, where they end.
let edges = 0;
export function showMarks(svg, photo) {
  const space = markSpace(photo);
  svg.setAttribute("viewBox", `0 0 ${space.width} ${space.height}`);
  // The same <image> is used again, because a new one can flicker while it is moved.
  const earlier = new Map([...svg.querySelectorAll("image")].map((image) => [image.getAttribute("href"), image]));
  const id = `edge-${edges++}`;
  const edge = svgElement("clipPath", { id });
  edge.append(svgElement("rect", space));
  const group = svgElement("g", { "clip-path": `url(#${id})` });
  group.append(...(photo.marks ?? []).map((mark) => {
    if (mark.tool === "text") return labelElement(mark);
    if (mark.tool === "picture") return pictureElement(mark, earlier);
    return svgElement("path", { d: markPath(mark), stroke: COLORS[mark.color], "stroke-width": LINE_WIDTH });
  }));
  svg.replaceChildren(edge, group);
}
