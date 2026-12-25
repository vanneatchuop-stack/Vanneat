import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const PAGE = [841.89, 595.28]; // A4 landscape
const MARGIN = 30;
const IMG_W = 220;
const IMG_H = 140;
const PAD = 4;
const COL_W = IMG_W + PAD * 4;
const SIZE = 10;
const LEADING = 12;

// The built-in PDF fonts only cover Latin characters; pdf-lib throws on others.
function printable(font, text) {
  const supported = new Set(font.getCharacterSet());
  return [...text.replace(/\s+/g, " ").trim()]
    .map((c) => (supported.has(c.codePointAt(0)) ? c : "?"))
    .join("");
}

function wrap(font, text, size, width) {
  const lines = [];
  let line = "";
  const fits = (s) => font.widthOfTextAtSize(s, size) <= width;
  for (let word of printable(font, text).split(" ")) {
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

export async function createPdf(title, photos, captions) {
  const doc = await PDFDocument.create();
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const images = await Promise.all(photos.map((p) => doc.embedJpg(p)));

  let page = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  for (const line of wrap(bold, title, 18, PAGE[0] - MARGIN * 2)) {
    y -= 18;
    const x = (PAGE[0] - bold.widthOfTextAtSize(line, 18)) / 2;
    page.drawText(line, { x, y, size: 18, font: bold });
    y -= 4;
  }
  y -= 8;

  const left = (PAGE[0] - COL_W * 2) / 2;
  const imgRow = IMG_H + PAD * 2;
  const box = (x, top, height) =>
    page.drawRectangle({
      x, y: top - height, width: COL_W, height,
      borderColor: rgb(0, 0, 0), borderWidth: 1,
    });

  for (let i = 0; i < images.length; i += 2) {
    const cells = [i, i + 1].map((n) => wrap(body, captions[n], SIZE, COL_W - PAD * 2));
    const capRow = Math.max(...cells.map((c) => c.length)) * LEADING + PAD;
    if (y - imgRow - capRow < MARGIN) {
      page = doc.addPage(PAGE);
      y = PAGE[1] - MARGIN;
    }
    cells.forEach((lines, col) => {
      const x = left + col * COL_W;
      box(x, y, imgRow);
      page.drawImage(images[i + col], {
        x: x + PAD * 2, y: y - PAD - IMG_H, width: IMG_W, height: IMG_H,
      });
      box(x, y - imgRow, capRow);
      lines.forEach((line, n) =>
        page.drawText(line, {
          x: x + PAD, y: y - imgRow - SIZE - 1 - n * LEADING, size: SIZE, font: body,
        }));
    });
    y -= imgRow + capRow;
  }
  return doc.save();
}
