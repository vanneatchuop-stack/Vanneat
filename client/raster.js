import { COLORS, LABEL, labelHeight, letterSize, lettersOn } from "./marks.js";

// Draws text with the browser, which knows how to shape Khmer and other scripts.

const fontOf = (size, bold) => `${bold ? "bold " : ""}${size}px "Google Sans", sans-serif`;

// Not with toBlob: Chrome then waits for a spare moment, sometimes half a second for each picture,
// and a report in Khmer has two or three pictures of text per photo.
export const toPng = (canvas) =>
  Uint8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), (c) => c.charCodeAt(0)).buffer;

export function segments(text, granularity) {
  if (!Intl.Segmenter) return granularity === "word" ? text.split(/(\s+)/) : [...text];
  return [...new Intl.Segmenter(undefined, { granularity }).segment(text)].map((s) => s.segment);
}

function breakLines(ctx, text, width) {
  const fits = (s) => ctx.measureText(s.trimEnd()).width <= width;
  const lines = [];
  let line = "";
  for (const word of segments(text, "word")) {
    for (const part of fits(word) ? [word] : segments(word, "grapheme")) {
      if (line && !fits(line + part)) {
        lines.push(line.trim());
        line = "";
      }
      line += part;
    }
  }
  return [...lines, line.trim()];
}

// How a paragraph breaks into lines: { lines, leading, baseline, height }, where baseline is
// how far the first line stands below the top. All in the same unit as size and width. The
// browser must have loaded the font.
const measuring = document.createElement("canvas").getContext("2d");
export function measureText(text, { size, width, bold }) {
  measuring.font = fontOf(size, bold);
  const lines = breakLines(measuring, text, width);
  // Khmer vowels and subscripts can reach far above and below the line.
  const first = measuring.measureText(lines[0]).actualBoundingBoxAscent;
  const last = measuring.measureText(lines.at(-1)).actualBoundingBoxDescent;
  const leading = size * 1.6;
  const baseline = Math.max(size * 1.1, first + 1);
  const below = Math.max(leading - size * 1.1, last + 1);
  return { lines, leading, baseline, height: baseline + (lines.length - 1) * leading + below };
}

export function textWidth(text, { size, bold }) {
  measuring.font = fontOf(size, bold);
  return measuring.measureText(text).width;
}

// One paragraph for the PDF, as { png, height } in the same unit as size and width.
export async function rasterText(text, { size, width, bold, right, color }) {
  const scale = 4;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = fontOf(size, bold);
  await document.fonts.load(font, text);
  const { lines, leading, baseline, height } = measureText(text, { size, width, bold });
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = right ? "right" : "left";
  lines.forEach((l, n) => ctx.fillText(l, right ? width : 0, baseline + n * leading));
  return { png: toPng(canvas), height };
}

// Breaks the text for a label on a photo into lines: { lines, width, height } of the label.
export async function measureLabel(text, size, maxWidth) {
  const ctx = document.createElement("canvas").getContext("2d");
  const font = fontOf(size, true);
  await document.fonts.load(font, text);
  ctx.font = font;
  const side = size * LABEL.side * 2;
  const lines = text.split("\n").flatMap((part) => breakLines(ctx, part.trim(), maxWidth - side));
  const longest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  return { lines, width: longest + side, height: labelHeight(lines, size) };
}

// A text mark as a PNG for the PDF.
export async function rasterLabel(mark) {
  const scale = 1.5;
  const [left, top, right, bottom] = mark.points;
  const [width, height] = [right - left, bottom - top];
  const size = letterSize(mark);
  const font = fontOf(size, true);
  await document.fonts.load(font, mark.text);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width / width, canvas.height / height);
  const r = size * LABEL.corner;
  ctx.fillStyle = COLORS[mark.color];
  ctx.fill(new Path2D(`M${r} 0H${width - r}A${r} ${r} 0 0 1 ${width} ${r}V${height - r}A${r} ${r} 0 0 1 ${width - r} ${height}H${r}A${r} ${r} 0 0 1 0 ${height - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`));
  ctx.font = font;
  ctx.fillStyle = lettersOn(mark.color);
  mark.lines.forEach((line, i) => ctx.fillText(line, size * LABEL.side, size * (LABEL.edge + LABEL.baseline + i * LABEL.leading)));
  return toPng(canvas);
}
