import {
  LineCapStyle, PDFDocument, PDFString, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb,
} from "pdf-lib";
import { drawCover } from "./cover.js";
import { embedLatin } from "./font.js";
import { makeFooter } from "./footer.js";
import { MARGIN, PAPERS, arrange, numberFor } from "./layout.js";
import { COLORS, FRAME_WIDTH, LABEL, LINE_WIDTH, edgesOf, letterSize, markPath, markSpace, strokesPath } from "./marks.js";
import { MUTED, RULE, embed, lineWidth, textBlock } from "./pdf-text.js";
import { toSmall } from "./photo.js";
import { measureLabel, rasterLabel, textWidth } from "./raster.js";
import { POINT, pointsOf } from "./spots.js";
import { drawUnseen, embedUnseen } from "./unseen.js";

const FOOTER = 16; // room above the margin for the line at the bottom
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
const MANY = 6; // photos on a page: from this number on they are printed small and need fewer pixels
const MOST_LARGE = 40; // photos in a report: more of them get fewer pixels too, because Telegram gives a bot no file above 20 MB
const PLAN_SHARE = 0.7; // a plan that is smaller than this, of its size on an empty page, gets the next page
const PLAN_GAP = 14; // below a plan
const [COLUMN_WIDTH, COLUMN_GAP] = [118, 14]; // of the lines of a project beside each other, at least
const POINT_LETTERS = 10; // as large as the number at the photo

const LINK = rgb(0.04, 0.4, 0.72);
const PEN = rgb(0.08, 0.16, 0.45);
const VEST = rgb(0.784, 0.957, 0.137);
const EDGE = rgb(0.07, 0.08, 0.06);
const WHITE = rgb(1, 1, 1);
const BACKDROP = rgb(0.95, 0.95, 0.95);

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

// Makes a part of the page, [left, bottom, right, top], open something when tapped.
function addLink(doc, page, rect, target) {
  page.node.addAnnot(doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: rect, Border: [0, 0, 0], ...target })));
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
      addLink(doc, page, [x, top - leading, x + font.widthOfTextAtSize(place, size), top], {
        A: { S: "URI", URI: PDFString.of(`https://maps.google.com/?q=${place.replace(" ", "")}`) },
      });
    },
  };
}

// The words of a label, which is a picture, for searching.
function drawLabelWords(page, lines, size, x, top) {
  for (const [i, line] of lines.entries()) {
    page.unseen(line, {
      x: x + size * LABEL.side, y: top - size * (LABEL.edge + LABEL.baseline + i * LABEL.leading), size,
      widthOf: (part) => textWidth(part, { size, bold: true }),
    });
  }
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
      else drawLabelWords(page, mark.lines, letterSize(mark) * scale, place.x, place.y + place.height);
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
  return { lines, image: await embed(doc, png, "image/png"), width: width / size, height: height / size };
}

function drawTag(page, { lines, image, width, height }, photo) {
  const size = Math.max(8, Math.min(photo.height * 0.065, 13));
  const [x, y] = [photo.x + TAG_EDGE, photo.y + TAG_EDGE];
  page.drawImage(image, { x, y, width: width * size, height: height * size });
  drawLabelWords(page, lines, size, x, y + height * size);
}

// Draws a plan at x, top, with the points where photos were taken. Each opens the first one of its photos when tapped:
// target(photo) says where that is, once all of them are on their pages. Returns what adds these links.
async function drawPlan(doc, font, page, image, points, target, { x, top, width, height }) {
  const place = { x, y: top - height, width, height };
  page.drawImage(image, place);
  page.drawRectangle({ ...place, borderColor: RULE, borderWidth: 0.75 });
  const [size, high] = [POINT_LETTERS, POINT.height * POINT_LETTERS];
  const links = [];
  for (const { spot, photos, label } of points) {
    const words = lineWidth(font, label, size);
    const wide = Math.max(high, words + POINT.side * 2 * size);
    const [middle, line] = [x + spot[0] * width, top - spot[1] * height];
    const [left, right, r] = [middle - wide / 2, middle + wide / 2, high / 2];
    page.drawSvgPath(`M ${r} 0 H ${wide - r} A ${r} ${r} 0 0 1 ${wide - r} ${high} H ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`, {
      x: left, y: line + r, scale: 1, color: VEST, borderColor: EDGE, borderWidth: POINT.edge * size,
    });
    const block = textBlock(doc, font, label, { size, width: wide });
    await block.draw(page, middle - words / 2, line - POINT.middle * size + block.baseline);
    links.push(() => addLink(doc, page, [left, line - r, right, line + r], { Dest: target(photos[0]) }));
  }
  return () => links.forEach((add) => add());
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

// Draws on a page of the PDF and keeps every step, so that the preview can repeat them. unseen() returns
// the font for text that only a PDF reader notices.
function recorded(page, unseen) {
  const steps = [];
  let edge = null;
  const record = (name) => (...args) => {
    page[name](...args);
    steps.push({ name, args, edge });
  };
  return {
    ...page.getSize(), steps, node: page.node, ref: page.ref,
    unseen: (text, place) => drawUnseen(page, unseen(), text, place), // not a step, because the preview is only a picture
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

// report: { paper, perPage, cover: { photo, project, about }, title, details, lines: [{ name, value }], summary, date, file, logos, plan,
// photos: [{ jpeg, caption, taken, place, marks, pair, spot }], headings: [{ at, text }], signers: [{ role, name, signature, signed }],
// labels: { number(n), page(i, n), contents, summary, plan, continued(heading), before, after, sign } }
// With a cover, the photo with that index stands large on a page before the others. file is the name at the bottom.
// A photo with a pair stands beside the next one, as before and after. A heading stands above the photo that
// has this many others before it. A signature is a list of strokes, and signed says when it was written.
// A plan is a JPEG, which stands before the photos with the numbers of those that have a spot on it (see spots.js).
// Returns { pdf, pages: [{ width, height, steps: [{ name, args, edge }] }] }. preview.js can show the pages.
export async function createPdf({ paper, perPage, cover, title, details, lines, summary, date, file, logos, plan, photos, headings, signers, labels }) {
  const [pageWidth, pageHeight] = PAPERS[paper];
  const fullWidth = pageWidth - MARGIN * 2;
  const bottom = MARGIN + FOOTER;

  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const body = await embedLatin(doc, "regular");
  const bold = await embedLatin(doc, "bold");
  const text = (font, value, opts) => textBlock(doc, font, value, opts);
  let unseenFont; // only in a PDF that needs it
  const unseen = () => (unseenFont ??= embedUnseen(doc));
  // Text can only be measured once the browser has its font.
  await document.fonts.load('10px "Google Sans"', [
    title, details, ...lines.flatMap(({ name, value }) => [name, value]), summary, date, file, labels.number(photos.length), labels.page(1, 1), labels.summary, labels.sign, labels.continued(""),
    labels.contents, labels.plan, cover?.project, cover?.about,
    ...signers.flatMap(({ role, name, signed }) => [role, name, signed]), ...photos.map(({ caption }) => caption),
    ...headings.map((heading) => heading.text),
  ].join(""));

  const logoWidth = Math.min(LOGO_W, (fullWidth * LOGO_SHARE - LOGO_GAP * (logos.length - 1)) / logos.length);
  // Images one after the other, because pdf-images.js finds them by their order: logos, photos, the pictures on photos,
  // and then the plan.
  const header = []; // the logos, side by side at the right
  for (const logo of logos) {
    const image = await embed(doc, logo, "image/png");
    header.push({ image, ...image.scaleToFit(logoWidth, LOGO_H) });
  }
  const headerWidth = header.reduce((sum, { width }) => sum + width + LOGO_GAP, -LOGO_GAP);
  const headerHeight = Math.max(0, ...header.map(({ height }) => height));
  const images = [];
  const areSmall = photos.length > MOST_LARGE || numberFor(photos.length, perPage) >= MANY;
  for (const [i, { jpeg }] of photos.entries()) {
    const isLarge = !areSmall || i === cover?.photo; // the one on the cover
    images.push(await embed(doc, isLarge ? jpeg : await toSmall(jpeg), "image/jpeg"));
  }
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
    const p = recorded(doc.addPage([pageWidth, pageHeight]), unseen);
    pages.push(p);
    p.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: WHITE });
    return p;
  };
  const front = cover && newPage();
  const contents = []; // of the cover: { words, page, top } for each heading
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
  if (lines.length) {
    // In columns, and in as few rows as fit, each about as long as the others
    const most = Math.floor((fullWidth + COLUMN_GAP) / (COLUMN_WIDTH + COLUMN_GAP));
    const columns = Math.ceil(lines.length / Math.ceil(lines.length / most));
    const width = (fullWidth - COLUMN_GAP * (columns - 1)) / columns;
    for (let i = 0; i < lines.length; i += columns) {
      const row = lines.slice(i, i + columns).map((line) => ({
        label: text(bold, line.name, { size: 8, width, color: MUTED }), words: text(body, line.value, { size: 10.5, width }),
      }));
      const labelHeight = Math.max(...row.map(({ label }) => label.height));
      for (const [n, { label, words }] of row.entries()) {
        const x = MARGIN + n * (width + COLUMN_GAP);
        await label.draw(page, x, y);
        await words.draw(page, x, y - labelHeight - 1);
      }
      y -= labelHeight + Math.max(...row.map(({ words }) => words.height)) + 7;
    }
    y -= 4;
  }
  if (summary) {
    const label = text(bold, labels.summary, { size: 8, width: fullWidth, color: MUTED });
    const words = text(body, summary, { size: 10.5, width: fullWidth, breaks: Math.max(0, Math.floor((y - bottom) / 18) - 8) });
    await label.draw(page, MARGIN, y);
    await words.draw(page, MARGIN, y - label.height - 1);
    y -= label.height + words.height + 11;
  }

  const places = []; // where each photo is, for the links on the plan
  let linkPlan;
  if (plan) {
    const image = await embed(doc, plan, "image/jpeg");
    const label = text(bold, labels.plan, { size: 8, width: fullWidth, color: MUTED });
    const sizeIn = (room) => image.scaleToFit(fullWidth, Math.max(1, room - label.height - 3));
    if (sizeIn(y - bottom).height < sizeIn(pageHeight - MARGIN - bottom).height * PLAN_SHARE) {
      page = newPage();
      y = pageHeight - MARGIN;
    }
    const size = sizeIn(y - bottom);
    await label.draw(page, MARGIN, y);
    y -= label.height + 3;
    linkPlan = await drawPlan(doc, bold, page, image, pointsOf(photos, labels.number), (photo) => places[photo], {
      x: MARGIN + (fullWidth - size.width) / 2, top: y, ...size,
    });
    y -= size.height + PLAN_GAP;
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
      index: i, image: images[i], marks, words, shape: images[i].width / images[i].height,
      heading: above ? { ...makeHeading(above), entries: above.split("\n") } : undefined, again, joined: pair,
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
      for (const { heading, x, width } of headings) {
        const top = y + heading.height(width);
        await heading.block(width).draw(page, MARGIN + x, top);
        for (const words of heading.entries ?? []) contents.push({ words, page: pages.length, top });
      }
      for (const { cell: { index, image, marks, words }, x: start, width, photoWidth, joined, second } of boxes) {
        places[index] = [page.ref, "XYZ", null, y + 6, null];
        const x = MARGIN + start;
        const beside = photoWidth !== undefined; // the words, and not below the photo
        const area = beside ? { width: photoWidth, height: height + textHeight } : { width, height }; // for the photo
        const size = image.scaleToFit(area.width, area.height);
        const left = (area.width - size.width) * (joined ? 1 : second ? 0 : 0.5); // joined photos touch each other
        const place = { x: x + left, y: y - (area.height + size.height) / 2, ...size };
        page.drawRectangle({ x, y: y - area.height, ...area, color: BACKDROP });
        page.drawImage(image, place);
        if (marks?.length) page.inside(place, () => drawMarks(page, marks, inserted, image, place.x, place.y + place.height, place.width));
        if (joined || second) drawTag(page, tags[second ? 1 : 0], place);
        const [wordsX, wordsY, wordsWidth] = beside ? [x + photoWidth, y, width - photoWidth] : [x, y - height, width];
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
  linkPlan?.();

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

  if (front) {
    await drawCover(doc, { body, bold }, front, {
      title, ...cover, photo: images[cover.photo], logos: header.map(({ image }) => image),
      contents: {
        label: labels.contents, number: labels.number, entries: contents,
        link: (p, rect, entry) => addLink(doc, p, rect, { Dest: [pages[entry.page - 1].ref, "XYZ", null, entry.top + 6, null] }),
      },
    });
  }

  const drawFooter = makeFooter(doc, body, { file, date, widest: labels.page(pages.length, pages.length) }, pageWidth);
  for (const [i, p] of pages.entries()) if (p !== front) await drawFooter(p, labels.page(i + 1, pages.length));
  return { pdf: await doc.save(), pages };
}
