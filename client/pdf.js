import {
  LineCapStyle, PDFDocument, PDFName, PDFRawStream, PDFString, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb,
} from "pdf-lib";
import { embedLatin, isLatin } from "./font.js";
import { PAPERS, arrange } from "./layout.js";
import { COLORS, FRAME_WIDTH, LINE_WIDTH, edgesOf, markPath, markSpace, strokesPath } from "./marks.js";
import { measureLabel, measureText, rasterLabel, rasterText, textWidth } from "./raster.js";

const MARGIN = 30;
const FOOTER = 16;
const PAD = 6;
const NUMBER_GAP = 5; // between a photo's number and its caption
const HEADING_GAP = 5; // between a heading and its photos
const TAG_EDGE = 6; // between "Before" or "After" and the edges of the photo
const SIGN_W = 190;
const SIGN_H = 78;
const SIGNED_H = 96; // with a signature between the name and the line
const LOGO_W = 140;
const LOGO_H = 44;
const LOGO_GAP = 14;
const LOGO_SHARE = 0.45; // of the page width, for all logos together

const INK = rgb(0.1, 0.1, 0.1);
const MUTED = rgb(0.38, 0.38, 0.38);
const LINK = rgb(0.04, 0.4, 0.72);
const PEN = rgb(0.08, 0.16, 0.45);
const RULE = rgb(0.72, 0.72, 0.72);
const WHITE = rgb(1, 1, 1);
const BACKDROP = rgb(0.95, 0.95, 0.95);

const files = new WeakMap(); // the picture file behind each image in a PDF
export const fileOf = (image) => files.get(image);

async function embed(doc, bytes, type) {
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

export const cssColor = ({ red, green, blue }) => `rgb(${[red, green, blue].map((c) => Math.round(c * 255))})`;

const isBold = (font) => font.name.endsWith("Bold");
const lineWidth = (font, text, size) =>
  (isLatin(font, text) ? font.widthOfTextAtSize(text, size) : textWidth(text, { size, bold: isBold(font) }));

// One wrapped paragraph: { height, baseline, draw(page, x, top) }, where baseline is how far its
// first line stands below the top. The PDF's font only covers Latin characters, so anything
// else (such as Khmer) becomes a picture.
function paragraph(doc, font, text, { size, width, color = INK, right }) {
  if (!isLatin(font, text)) {
    const style = { size, width, bold: isBold(font) };
    const { height, baseline } = measureText(text, style);
    return {
      height, baseline,
      async draw(page, x, top) {
        const { png } = await rasterText(text, { ...style, right, color: cssColor(color) });
        page.drawImage(await embed(doc, png, "image/png"), { x, y: top - height, width, height });
      },
    };
  }
  const leading = size * 1.25;
  const lines = wrap(font, text, size, width);
  return {
    height: lines.length * leading, baseline: size,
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
function textBlock(doc, font, text, { breaks = 12, ...opts }) {
  const lines = text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const parts = [...lines.slice(0, breaks), lines.slice(breaks).join(" ")].filter(Boolean)
    .map((line) => paragraph(doc, font, line, opts));
  return {
    height: parts.reduce((sum, part) => sum + part.height, 0),
    baseline: parts[0]?.baseline ?? 0,
    async draw(page, x, top) {
      for (const part of parts) {
        await part.draw(page, x, top);
        top -= part.height;
      }
    },
  };
}

// Measuring a text takes time, and the layout asks for the same widths again and again.
function byWidth(make) {
  const made = new Map();
  return (width) => {
    const whole = Math.floor(width);
    if (!made.has(whole)) made.set(whole, make(whole));
    return made.get(whole);
  };
}

// The number of a photo, with the caption beside it on the same line.
function numbered(doc, fonts, number, caption, width) {
  const indent = lineWidth(fonts.bold, number, 10) + NUMBER_GAP;
  const blocks = [
    textBlock(doc, fonts.bold, number, { size: 10, width: indent }),
    textBlock(doc, fonts.body, caption, { size: 10, width: width - indent }),
  ];
  const line = Math.max(...blocks.map((block) => block.baseline));
  return {
    height: Math.max(...blocks.map((block) => line - block.baseline + block.height)),
    async draw(page, x, top) {
      for (const [i, block] of blocks.entries()) await block.draw(page, x + i * indent, top - line + block.baseline);
    },
  };
}

// The small line with a photo's date and place, or two lines in a narrow box. The place opens
// a map when tapped.
function stampLine(doc, font, { taken, place }, width) {
  const size = 8;
  const leading = size * 1.25;
  const besideDate = taken ? font.widthOfTextAtSize(`${taken}   `, size) : 0;
  const below = taken && place && besideDate + font.widthOfTextAtSize(place, size) > width;
  return {
    height: taken || place ? leading * (below ? 2 : 1) : 0,
    draw(page, x, top) {
      if (taken) page.drawText(taken, { x, y: top - size, size, font, color: MUTED });
      if (!place) return;
      if (below) top -= leading;
      else x += besideDate;
      page.drawText(place, { x, y: top - size, size, font, color: LINK });
      page.node.addAnnot(doc.context.register(doc.context.obj({
        Type: "Annot", Subtype: "Link", Rect: [x, top - leading, x + font.widthOfTextAtSize(place, size), top], Border: [0, 0, 0],
        A: { S: "URI", URI: PDFString.of(`https://maps.google.com/?q=${place.replace(" ", "")}`) },
      })));
    },
  };
}

const hexColor = (hex) => rgb(...hex.match(/\w\w/g).map((part) => parseInt(part, 16) / 255));

// Draws the marks over a photo whose top left corner is at x, top. The texts and pictures
// among them are already in the PDF, as inserted.
function drawMarks(page, marks, inserted, image, x, top, width) {
  const scale = width / markSpace(image).width;
  for (const mark of marks) {
    if (inserted.has(mark)) {
      const [x1, y1, x2, y2] = mark.points.map((value) => value * scale);
      const place = { x: x + x1, y: top - y2, width: x2 - x1, height: y2 - y1 };
      page.drawImage(inserted.get(mark), place);
      if (mark.tool === "picture") page.drawRectangle({ ...place, borderColor: WHITE, borderWidth: FRAME_WIDTH * scale });
      continue;
    }
    page.drawSvgPath(markPath(mark), {
      x, y: top, scale, borderColor: hexColor(COLORS[mark.color]), borderWidth: LINE_WIDTH,
      borderLineCap: LineCapStyle.Round,
    });
  }
}

// "Before" or "After", which stands on both photos of every pair: the label as a picture, with
// its size in letter heights.
async function makeTag(doc, text) {
  const size = 56;
  const { lines, width, height } = await measureLabel(text, size, Infinity);
  const png = await rasterLabel({ tool: "text", color: "ink", text, lines, points: [0, 0, width, height] });
  return { image: await embed(doc, png, "image/png"), width: width / size, height: height / size };
}

function drawTag(page, { image, width, height }, photo) {
  const size = Math.max(8, Math.min(photo.height * 0.065, 13));
  page.drawImage(image, { x: photo.x + TAG_EDGE, y: photo.y + TAG_EDGE, width: width * size, height: height * size });
}

// Draws a signature on the line that starts at x, y, and no higher than there is room for.
function drawSignature(page, strokes, x, y, room) {
  const [left, top, right, bottom] = edgesOf(strokes);
  const scale = Math.min(0.4, 140 / Math.max(1, right - left), Math.min(40, room) / Math.max(1, bottom - top));
  page.drawSvgPath(strokesPath(strokes), {
    x: x + (SIGN_W - (left + right) * scale) / 2, y: y + bottom * scale + 3, scale,
    borderColor: PEN, borderWidth: 1.6 / scale, borderLineCap: LineCapStyle.Round,
  });
}

// Draws on a page of the PDF and keeps every step, so that the preview can repeat them.
function recorded(page) {
  const steps = [];
  let edge = null;
  const record = (name) => (...args) => {
    page[name](...args);
    steps.push({ name, args, edge });
  };
  return {
    ...page.getSize(), steps, node: page.node,
    // Whatever draw() draws ends at the edge of this box.
    inside(box, draw) {
      page.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, box.width, box.height), clip(), endPath());
      edge = box;
      draw();
      edge = null;
      page.pushOperators(popGraphicsState());
    },
    drawText: record("drawText"), drawImage: record("drawImage"), drawLine: record("drawLine"),
    drawRectangle: record("drawRectangle"), drawSvgPath: record("drawSvgPath"),
  };
}

// Takes the photos back out of a PDF made by createPdf, in their original order, and
// after them the pictures that were put on the photos.
export async function readPhotos(pdf) {
  const doc = await PDFDocument.load(pdf);
  return doc.context.enumerateIndirectObjects()
    .filter(([, obj]) => obj instanceof PDFRawStream && obj.dict.get(PDFName.of("Filter")) === PDFName.of("DCTDecode"))
    .sort(([a], [b]) => a.objectNumber - b.objectNumber)
    .map(([, obj]) => obj.contents.slice().buffer);
}

// report: { paper, perPage, title, details, summary, date, logos,
// photos: [{ jpeg, caption, taken, place, marks, pair }], headings: [{ at, text }], signers: [{ role, name, signature, signed }],
// labels: { number(n), page(i, n), summary, continued(heading), before, after, sign } }
// A photo with a pair stands beside the next one, as before and after. A heading stands above the photo that
// has this many others before it. A signature is a list of strokes, and signed says when it was written.
// Returns { pdf, pages: [{ width, height, steps: [{ name, args, edge }] }] }. preview.js can show the pages.
export async function createPdf({ paper, perPage, title, details, summary, date, logos, photos, headings, signers, labels }) {
  const [pageWidth, pageHeight] = PAPERS[paper];
  const fullWidth = pageWidth - MARGIN * 2;
  const bottom = MARGIN + FOOTER;

  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const body = await embedLatin(doc, "regular");
  const bold = await embedLatin(doc, "bold");
  const text = (font, value, opts) => textBlock(doc, font, value, opts);
  // Text can only be measured once the browser has its font.
  await document.fonts.load("10px Kantumruy", [
    title, details, summary, date, labels.number(photos.length), labels.page(1, 1), labels.summary, labels.sign, labels.continued(""),
    ...signers.flatMap(({ role, name, signed }) => [role, name, signed]), ...photos.map(({ caption }) => caption),
    ...headings.map((heading) => heading.text),
  ].join(""));

  const logoWidth = Math.min(LOGO_W, (fullWidth * LOGO_SHARE - LOGO_GAP * (logos.length - 1)) / logos.length);
  const header = []; // the logos, side by side at the right
  for (const logo of logos) {
    const image = await embed(doc, logo, "image/png");
    header.push({ image, ...image.scaleToFit(logoWidth, LOGO_H) });
  }
  const headerWidth = header.reduce((sum, { width }) => sum + width + LOGO_GAP, -LOGO_GAP);
  const headerHeight = Math.max(0, ...header.map(({ height }) => height));
  const images = [];
  // One after the other, because readPhotos relies on the order: first all photos, then the pictures on them.
  for (const { jpeg } of photos) images.push(await embed(doc, jpeg, "image/jpeg"));
  const inserted = new Map();
  for (const mark of photos.flatMap(({ marks }) => marks ?? [])) {
    if (mark.tool === "picture") inserted.set(mark, await embed(doc, mark.jpeg, "image/jpeg"));
    if (mark.tool === "text") inserted.set(mark, await embed(doc, await rasterLabel(mark), "image/png"));
  }
  const tags = [];
  if (photos.some(({ pair }) => pair)) for (const words of [labels.before, labels.after]) tags.push(await makeTag(doc, words));

  // Some previews show an unpainted page as black.
  const pages = [];
  const newPage = () => {
    const p = recorded(doc.addPage([pageWidth, pageHeight]));
    pages.push(p);
    p.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: WHITE });
    return p;
  };
  let page = newPage();
  let y = pageHeight - MARGIN;
  const headWidth = fullWidth - (header.length ? headerWidth + 20 : 0);
  const name = text(bold, title, { size: 20, width: headWidth });
  const meta = text(body, details, { size: 10, width: headWidth, color: MUTED });
  await name.draw(page, MARGIN, y);
  await meta.draw(page, MARGIN, y - name.height - 2);
  let logoX = pageWidth - MARGIN - headerWidth;
  for (const { image, width, height } of header) {
    page.drawImage(image, { x: logoX, y: y - (headerHeight + height) / 2, width, height });
    logoX += width + LOGO_GAP;
  }
  y -= Math.max(name.height + 2 + meta.height, headerHeight) + 6;
  page.drawLine({
    start: { x: MARGIN, y }, end: { x: pageWidth - MARGIN, y }, thickness: 1, color: RULE,
  });
  y -= 10;
  if (summary) {
    const label = text(bold, labels.summary, { size: 8, width: fullWidth, color: MUTED });
    const words = text(body, summary, { size: 10.5, width: fullWidth, breaks: Math.max(0, Math.floor((y - bottom) / 18) - 8) });
    await label.draw(page, MARGIN, y);
    await words.draw(page, MARGIN, y - label.height - 1);
    y -= label.height + words.height + 11;
  }

  // The photos, in rows
  const makeHeading = (words) => {
    const block = byWidth((width) => text(bold, words, { size: 13, width }));
    return { block, height: (width) => block(width).height + HEADING_GAP };
  };
  let again; // the heading of a group, for a page that starts in the middle of it
  const cells = photos.map(({ caption, taken, place, marks, pair }, i) => {
    // Several headings can stand above one photo. Those without a photo below them are not printed.
    const above = headings.filter(({ at }) => at === i).map((heading) => heading.text.trim()).filter(Boolean).join("\n");
    if (above) again = makeHeading(labels.continued(above));
    const words = byWidth((width) => {
      const inside = width - PAD * 2;
      return {
        caption: numbered(doc, { body, bold }, labels.number(i + 1), caption, inside),
        stamp: stampLine(doc, body, { taken, place }, inside),
      };
    });
    return {
      image: images[i], marks, words, shape: images[i].width / images[i].height,
      heading: above ? makeHeading(above) : undefined, again, joined: pair,
      textHeight: (width) => PAD * 2 + words(width).caption.height + words(width).stamp.height,
    };
  });
  const signHeight = signers.some(({ signature }) => signature) ? SIGNED_H : SIGN_H;
  const laidOut = arrange(cells, {
    width: fullWidth, space: pageHeight - MARGIN - bottom, first: y - bottom, last: signers.length ? signHeight : 0,
  }, perPage);
  for (const [n, rows] of laidOut.entries()) {
    if (n) {
      page = newPage();
      y = pageHeight - MARGIN;
    }
    for (const { above, headings, headingHeight, height, textHeight, boxes } of rows) {
      y -= above + headingHeight;
      for (const { heading, x, width } of headings) await heading.block(width).draw(page, MARGIN + x, y + heading.height(width));
      for (const { cell: { image, marks, words }, x: start, width, photoWidth, joined, second } of boxes) {
        const x = MARGIN + start;
        const beside = photoWidth !== undefined; // the words, and not below the photo
        const area = photoWidth ?? width;
        const size = image.scaleToFit(area, height);
        const left = (area - size.width) * (joined ? 1 : second ? 0 : 0.5); // joined photos touch each other
        const place = { x: x + left, y: y - (height + size.height) / 2, ...size };
        page.drawRectangle({ x, y: y - height, width: area, height, color: BACKDROP });
        page.drawImage(image, place);
        if (marks?.length) page.inside(place, () => drawMarks(page, marks, inserted, image, place.x, place.y + place.height, place.width));
        if (joined || second) drawTag(page, tags[second ? 1 : 0], place);
        const [wordsX, wordsY, wordsWidth] = beside ? [x + area, y, width - area] : [x, y - height, width];
        const { caption, stamp } = words(wordsWidth);
        await caption.draw(page, wordsX + PAD, wordsY - PAD);
        stamp.draw(page, wordsX + PAD, wordsY - PAD - caption.height);
        page.drawRectangle({
          x, y: y - height - textHeight, width, height: height + textHeight, borderColor: RULE, borderWidth: 0.75,
        });
      }
      y -= height + textHeight;
    }
  }

  // At the end of the last page, a line for each person who signs
  for (const [i, { role, name, signature, signed }] of signers.entries()) {
    const x = i ? pageWidth - MARGIN - SIGN_W : MARGIN;
    const line = bottom + 14;
    y = bottom + signHeight - 12;
    for (const block of [text(bold, role, { size: 8, width: SIGN_W, color: MUTED }), text(body, name, { size: 10, width: SIGN_W })]) {
      await block.draw(page, x, y);
      y -= block.height;
    }
    page.drawLine({ start: { x, y: line }, end: { x: x + SIGN_W, y: line }, thickness: 0.75, color: RULE });
    if (signature) drawSignature(page, signature, x, line, Math.max(20, y - line - 6));
    await text(body, signature ? signed : labels.sign, { size: 7.5, width: SIGN_W, color: MUTED }).draw(page, x, line - 2);
  }

  // At the bottom of every page: the date on the left, the page number on the right.
  const footer = { size: 8, width: fullWidth / 2, color: MUTED };
  for (const [i, p] of pages.entries()) {
    await text(body, date, footer).draw(p, MARGIN, MARGIN + 4);
    await text(body, labels.page(i + 1, pages.length), { ...footer, right: true }).draw(p, MARGIN + fullWidth / 2, MARGIN + 4);
  }
  return { pdf: await doc.save(), pages };
}
