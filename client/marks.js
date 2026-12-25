// Drawings on a photo. A mark is { tool: "pen" | "arrow" | "circle", color, points: [x, y, x, y, ...] }.
// Coordinates are measured so that the photo's longer side is 1000, which keeps a
// drawing the same on the thumbnail, the large photo and the PDF.
export const LINE_WIDTH = 9;
export const COLORS = { red: "#e5281e", yellow: "#ffd60a", blue: "#0a84ff" };

export function markSpace({ width, height }) {
  const scale = 1000 / Math.max(width, height);
  return { width: width * scale, height: height * scale };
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

// Shows a photo's marks in an <svg> that lies exactly over it.
export function showMarks(svg, photo) {
  const space = markSpace(photo);
  svg.setAttribute("viewBox", `0 0 ${space.width} ${space.height}`);
  svg.replaceChildren(...(photo.marks ?? []).map((mark) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", markPath(mark));
    path.setAttribute("stroke", COLORS[mark.color]);
    path.setAttribute("stroke-width", LINE_WIDTH);
    return path;
  }));
}
