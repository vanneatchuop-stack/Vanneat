import { rgb } from "pdf-lib";
import { isLatin } from "./font.js";
import { measureText, rasterText, textWidth } from "./raster.js";

// Text on the pages of a PDF, in Latin or any other script.

export const INK = rgb(0.1, 0.1, 0.1);
export const MUTED = rgb(0.38, 0.38, 0.38);
export const RULE = rgb(0.72, 0.72, 0.72);
export const cssColor = ({ red, green, blue }) => `rgb(${[red, green, blue].map((c) => Math.round(c * 255))})`;

const files = new WeakMap(); // the picture file behind each image in a PDF
export const fileOf = (image) => files.get(image);

export async function embed(doc, bytes, type) {
  const image = await (type === "image/png" ? doc.embedPng(bytes) : doc.embedJpg(bytes));
  files.set(image, new Blob([bytes], { type }));
  return image;
}

function wrap(font, text, size, width) {
  const lines = [];
  let line = "";
  const fits = (s) => font.widthOfTextAtSize(s, size) <= width;
  for (let word of text.split(" ")) {
    if (line && fits(`${line} ${word}`)) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (!fits(word)) {
      let n = word.length - 1;
      while (n > 1 && !fits(word.slice(0, n))) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  lines.push(line);
  return lines;
}

const isBold = (font) => font.name.endsWith("Bold");
export const lineWidth = (font, text, size) =>
  (isLatin(font, text) ? font.widthOfTextAtSize(text, size) : textWidth(text, { size, bold: isBold(font) }));

// One wrapped paragraph: { height, baseline, lines, draw(page, x, top) }, where baseline is how far its
// first line stands below the top, and lines how many there are. The PDF's font only covers Latin characters, so anything
// else (such as Khmer) becomes a picture, with its words unseen on top of it.
function paragraph(doc, font, text, { size, width, color = INK, right }) {
  if (!isLatin(font, text)) {
    const style = { size, width, bold: isBold(font) };
    const { height, baseline, leading, lines } = measureText(text, style);
    let image; // the same one wherever these words stand
    return {
      height, baseline, lines: lines.length,
      async draw(page, x, top) {
        image ??= await embed(doc, (await rasterText(text, { ...style, right, color: cssColor(color) })).png, "image/png");
        page.drawImage(image, { x, y: top - height, width, height });
        for (const [n, line] of lines.entries()) {
          const left = right ? x + width - textWidth(line, style) : x;
          page.unseen(line, { x: left, y: top - baseline - n * leading, size, widthOf: (part) => textWidth(part, style) });
        }
      },
    };
  }
  const leading = size * 1.25;
  const lines = wrap(font, text, size, width);
  return {
    height: lines.length * leading, baseline: size, lines: lines.length,
    draw: (page, x, top) =>
      lines.forEach((line, n) =>
        page.drawText(line, {
          x: right ? x + width - font.widthOfTextAtSize(line, size) : x,
          y: top - size - n * leading, size, font, color,
        })),
  };
}

// Line breaks are kept, so a caption can have English and Khmer on separate lines. After
// this many they are not, because the text could get higher than the page.
export function textBlock(doc, font, text, { breaks = 12, ...opts }) {
  const lines = text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const parts = [...lines.slice(0, breaks), lines.slice(breaks).join(" ")].filter(Boolean)
    .map((line) => paragraph(doc, font, line, opts));
  return {
    height: parts.reduce((sum, part) => sum + part.height, 0),
    baseline: parts[0]?.baseline ?? 0,
    lines: parts.reduce((sum, part) => sum + part.lines, 0),
    async draw(page, x, top) {
      for (const part of parts) {
        await part.draw(page, x, top);
        top -= part.height;
      }
    },
  };
}
