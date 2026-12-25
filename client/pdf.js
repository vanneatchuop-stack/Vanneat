import { LineCapStyle, PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, rgb } from "pdf-lib";
import { COLORS, LINE_WIDTH, markPath, markSpace } from "./marks.js";

// A4, with six photos on a page either way.
const PAPERS = {
  landscape: { size: [841.89, 595.28], cols: 3, maxRows: 2 },
  portrait: { size: [595.28, 841.89], cols: 2, maxRows: 3 },
};
const MARGIN = 30;
const FOOTER = 16;
const GAP = 12;
const PAD = 6;
const LOGO_W = 140;
const LOGO_H = 44;
const MIN_IMG_H = 110;

const INK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.38, 0.38, 0.38);
const LINK = rgb(0.04, 0.4, 0.72);
const RULE = rgb(0.72, 0.72, 0.72);
const BACKDROP = rgb(0.95, 0.95, 0.95);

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

// Returns { height, draw(page, x, top) } for one wrapped paragraph.
// The built-in PDF fonts only cover Latin characters, so anything else (such
// as Khmer) goes to rasterText, which returns { png, height } sized in points.
async function paragraph(doc, font, text, opts, rasterText) {
  const { size, width, color = INK, right } = opts;
  const supported = new Set(font.getCharacterSet());
  if ([...text].some((c) => !supported.has(c.codePointAt(0)))) {
    const { png, height } = await rasterText(text, {
      size, width, right, bold: opts.bold, muted: color === MUTED,
    });
    const image = await doc.embedPng(png);
    return {
      height,
      draw: (page, x, top) => page.drawImage(image, { x, y: top - height, width, height }),
    };
  }
  const leading = size * 1.25;
  const lines = wrap(font, text, size, width);
  return {
    height: lines.length * leading,
    draw: (page, x, top) =>
      lines.forEach((line, n) =>
        page.drawText(line, {
          x: right ? x + width - font.widthOfTextAtSize(line, size) : x,
          y: top - size - n * leading, size, font, color,
        })),
  };
}

// Line breaks are kept, so a caption can have English and Khmer on separate lines.
async function textBlock(doc, font, text, opts, rasterText) {
  const parts = await Promise.all(
    text.split("\n").map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean)
      .map((p) => paragraph(doc, font, p, opts, rasterText)));
  return {
    height: parts.reduce((sum, p) => sum + p.height, 0),
    draw(page, x, top) {
      for (const p of parts) {
        p.draw(page, x, top);
        top -= p.height;
      }
    },
  };
}

const chunk = (items, size) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size));

// The small line with a photo's date and place. The place opens a map when tapped.
function stampLine(doc, font, taken, place) {
  const size = 8;
  const height = taken || place ? size * 1.25 : 0;
  return {
    height,
    draw(page, x, top) {
      if (taken) {
        page.drawText(taken, { x, y: top - size, size, font, color: MUTED });
        x += font.widthOfTextAtSize(`${taken}   `, size);
      }
      if (place) {
        page.drawText(place, { x, y: top - size, size, font, color: LINK });
        const right = x + font.widthOfTextAtSize(place, size);
        page.node.addAnnot(doc.context.register(doc.context.obj({
          Type: "Annot", Subtype: "Link", Rect: [x, top - height, right, top], Border: [0, 0, 0],
          A: { S: "URI", URI: PDFString.of(`https://maps.google.com/?q=${place.replace(" ", "")}`) },
        })));
      }
    },
  };
}

const hexColor = (hex) => rgb(...hex.match(/\w\w/g).map((part) => parseInt(part, 16) / 255));

// Draws the marks over a photo whose top left corner is at x, top.
function drawMarks(page, marks, image, x, top, width) {
  const scale = width / markSpace(image).width;
  for (const mark of marks ?? []) {
    page.drawSvgPath(markPath(mark), {
      x, y: top, scale, borderColor: hexColor(COLORS[mark.color]), borderWidth: LINE_WIDTH,
      borderLineCap: LineCapStyle.Round,
    });
  }
}

// Takes the photos back out of a PDF made by createPdf, in their original order.
export async function readPhotos(pdf) {
  const doc = await PDFDocument.load(pdf);
  return doc.context.enumerateIndirectObjects()
    .filter(([, obj]) => obj instanceof PDFRawStream && obj.dict.get(PDFName.of("Filter")) === PDFName.of("DCTDecode"))
    .sort(([a], [b]) => a.objectNumber - b.objectNumber)
    .map(([, obj]) => obj.contents.slice().buffer);
}

// report: { paper, title, details, logo, photos: [{ jpeg, caption, taken, place, marks }], labels: { photo(n), page(i, n) } }
export async function createPdf({ paper, title, details, logo, photos, labels }, rasterText) {
  const { size: [pageWidth, pageHeight], cols, maxRows } = PAPERS[paper];
  const fullWidth = pageWidth - MARGIN * 2;
  const colWidth = (fullWidth - GAP * (cols - 1)) / cols;
  const maxPhotoHeight = (colWidth * 3) / 4;

  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = (font, value, opts) => textBlock(doc, font, value, opts, rasterText);

  const mark = logo && (await doc.embedPng(logo));
  const markSize = mark ? mark.scaleToFit(LOGO_W, LOGO_H) : { width: 0, height: 0 };
  const headWidth = fullWidth - (mark ? markSize.width + 20 : 0);
  const heading = await text(bold, title, { size: 20, width: headWidth, bold: true });
  const meta = await text(body, details, { size: 10, width: headWidth, color: MUTED });
  const images = [];
  for (const { jpeg } of photos) images.push(await doc.embedJpg(jpeg)); // in order, for readPhotos
  const cells = await Promise.all(photos.map(async ({ caption, taken, place, marks }, i) => {
    const label = await text(bold, labels.photo(i + 1), {
      size: 8, width: colWidth - PAD * 2, color: MUTED, bold: true,
    });
    const stamp = stampLine(doc, body, taken, place);
    const words = await text(body, caption, { size: 10, width: colWidth - PAD * 2 });
    return {
      image: images[i],
      marks,
      textHeight: PAD * 2 + label.height + stamp.height + words.height,
      drawText(page, x, top) {
        label.draw(page, x + PAD, top - PAD);
        stamp.draw(page, x + PAD, top - PAD - label.height);
        words.draw(page, x + PAD, top - PAD - label.height - stamp.height);
      },
    };
  }));

  // Some previews show an unpainted page as black.
  const newPage = () => {
    const p = doc.addPage([pageWidth, pageHeight]);
    p.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: rgb(1, 1, 1) });
    return p;
  };
  let page = newPage();
  let y = pageHeight - MARGIN;
  heading.draw(page, MARGIN, y);
  meta.draw(page, MARGIN, y - heading.height - 2);
  if (mark) page.drawImage(mark, { x: pageWidth - MARGIN - markSize.width, y: y - markSize.height, ...markSize });
  y -= Math.max(heading.height + 2 + meta.height, markSize.height) + 6;
  page.drawLine({
    start: { x: MARGIN, y }, end: { x: pageWidth - MARGIN, y }, thickness: 1, color: RULE,
  });
  y -= 10;

  const rows = chunk(cells, cols);
  const textOf = (row) => Math.max(...row.map((c) => c.textHeight));
  while (rows.length) {
    // Shrink the photos a little when long captions would push a row off the page.
    const space = y - MARGIN - FOOTER;
    const photoHeight = (n) => {
      const used = rows.slice(0, n).reduce((sum, row) => sum + textOf(row), 0);
      return Math.min(maxPhotoHeight, (space - used - GAP * (n - 1)) / n);
    };
    let count = Math.min(maxRows, rows.length);
    while (count > 1 && photoHeight(count) < MIN_IMG_H) count--;
    const imgH = Math.max(MIN_IMG_H, photoHeight(count));

    for (const row of rows.splice(0, count)) {
      const height = imgH + textOf(row);
      row.forEach((cell, col) => {
        const x = MARGIN + col * (colWidth + GAP);
        const size = cell.image.scaleToFit(colWidth, imgH);
        page.drawRectangle({ x, y: y - imgH, width: colWidth, height: imgH, color: BACKDROP });
        const left = x + (colWidth - size.width) / 2;
        const bottom = y - (imgH + size.height) / 2;
        page.drawImage(cell.image, { x: left, y: bottom, ...size });
        drawMarks(page, cell.marks, cell.image, left, bottom + size.height, size.width);
        cell.drawText(page, x, y - imgH);
        page.drawRectangle({
          x, y: y - height, width: colWidth, height, borderColor: RULE, borderWidth: 0.75,
        });
      });
      y -= height + GAP;
    }
    if (rows.length) {
      page = newPage();
      y = pageHeight - MARGIN;
    }
  }

  const pages = doc.getPages();
  for (const [i, p] of pages.entries()) {
    const label = await text(body, labels.page(i + 1, pages.length), {
      size: 8, width: fullWidth, color: MUTED, right: true,
    });
    label.draw(p, MARGIN, MARGIN + 4);
  }
  return doc.save();
}
