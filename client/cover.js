import { MARGIN } from "./layout.js";
import { INK, MUTED, RULE, lineWidth, textBlock } from "./pdf-text.js";

// The first page of a report with a cover: the logos, the title, one large photo, and the headings
// with their pages. On portrait paper they stand below each other, on landscape paper the photo has its own side.
const LOGO = [150, 48]; // the largest size of one
const LOGO_GAP = 16;
const TITLES = [32, 28, 24, 20, 16]; // sizes; a long title gets a smaller one
const HIGHEST_TITLE = 170;
const GAP = 26; // between the photo and the text below or beside it
const MOST_CUT = 0.42; // of a photo, so that it fills its place
const LEAST_PHOTO = 0.4; // of the height of portrait paper
const SIDE = [0.5, 0.62]; // of the width of landscape paper, for an upright photo and for a wide one

// How the list of headings is set, from a few of them to very many. In the last ones each heading has a single line.
const LISTS = [
  { size: 12, columns: 1 }, { size: 10, columns: 1 }, { size: 10, columns: 2 }, { size: 8.5, columns: 2 },
  { size: 8, columns: 3, short: true }, { size: 7, columns: 2, short: true }, { size: 6.5, columns: 2, short: true, pad: 0.2 },
];
const COLUMN_GAP = 20;
const NARROWEST = 125; // column
const NUMBER_W = 26; // room for a page number
const LABEL_GAP = 4;

const total = (list) => list.reduce((sum, { height }) => sum + height, 0);

function shorten(font, words, size, width) {
  if (lineWidth(font, words, size) <= width) return words;
  let letters = [...words];
  while (letters.length > 1 && lineWidth(font, `${letters.join("")}…`, size) > width) letters = letters.slice(0, -1);
  return `${letters.join("").trimEnd()}…`;
}

// The headings and their pages in columns: { height, draw(page, x, top) }
function listOf(doc, fonts, { label, entries, number, link }, width, { size, columns, short, pad: share = 0.4 }) {
  const each = (width - COLUMN_GAP * (columns - 1)) / columns;
  const pad = size * share;
  const rows = entries.map((entry) => {
    const words = short ? shorten(fonts.body, entry.words, size, each - NUMBER_W) : entry.words;
    const blocks = [
      textBlock(doc, fonts.body, words, { size, width: each - NUMBER_W }),
      textBlock(doc, fonts.bold, number(entry.page), { size, width: NUMBER_W, right: true }),
    ];
    return { entry, blocks, height: Math.max(...blocks.map((block) => block.height)) + pad * 2 };
  });
  const most = Math.ceil(rows.length / columns);
  const parts = Array.from({ length: columns }, (_, n) => rows.slice(n * most, (n + 1) * most));
  const title = textBlock(doc, fonts.bold, label, { size: 9, width, color: MUTED });
  return {
    height: title.height + LABEL_GAP + Math.max(...parts.map(total)),
    async draw(page, x, top) {
      await title.draw(page, x, top);
      for (const [n, part] of parts.entries()) {
        const left = x + n * (each + COLUMN_GAP);
        let y = top - title.height - LABEL_GAP;
        for (const { entry, blocks: [words, at], height } of part) {
          page.drawLine({ start: { x: left, y }, end: { x: left + each, y }, thickness: 0.75, color: RULE });
          const line = Math.max(words.baseline, at.baseline); // both stand on the same one
          await words.draw(page, left, y - pad - line + words.baseline);
          await at.draw(page, left + each - NUMBER_W, y - pad - line + at.baseline);
          link(page, [left, y - height, left + each, y], entry);
          y -= height;
        }
      }
    },
  };
}

// The list in the largest letters that fit in the room. With more headings than fit in any way, it ends with "…".
function contentsList(doc, fonts, contents, width, room) {
  const { entries } = contents;
  const ways = LISTS.filter(({ columns }) => columns === 1 || (width - COLUMN_GAP * (columns - 1)) / columns >= NARROWEST);
  const fitting = (some, way) => {
    const list = listOf(doc, fonts, { ...contents, entries: some }, width, way);
    return list.height <= room && list;
  };
  if (!entries.length) return null;
  for (const way of ways) {
    const list = fitting(entries, way);
    if (list) return list;
  }
  for (let count = entries.length - 2; count > 0; count--) {
    const list = fitting([...entries.slice(0, count), { ...entries[count], words: "…" }], ways.at(-1));
    if (list) return list;
  }
  return null;
}

// The room for a photo, or the largest part of it for which no more than MOST_CUT of the photo is cut away.
function boxFor({ width, height }, shape) {
  const share = width / height / shape; // less than 1 if the photo is wider than the room
  if (share < 1 - MOST_CUT) return { width, height: (height * share) / (1 - MOST_CUT) };
  if (1 / share < 1 - MOST_CUT) return { width: width / share / (1 - MOST_CUT), height };
  return { width, height };
}

// Fills a box, given by its top left corner, with the middle of a photo.
function drawPhoto(page, image, x, top, { width, height }) {
  const scale = Math.max(width / image.width, height / image.height);
  const size = { width: image.width * scale, height: image.height * scale };
  page.inside({ x, y: top - height, width, height }, () =>
    page.drawImage(image, { x: x + (width - size.width) / 2, y: top - (height + size.height) / 2, ...size }));
}

// The first logo stands on the left, the others on the right. Returns their height.
function drawLogos(page, logos, x, top, width) {
  const each = Math.min(LOGO[0], (width - LOGO_GAP * (logos.length - 1)) / logos.length);
  const sizes = logos.map((logo) => logo.scaleToFit(each, LOGO[1]));
  const height = Math.max(0, ...sizes.map((size) => size.height));
  let right = x + width;
  for (let i = logos.length - 1; i >= 0; i--) {
    page.drawImage(logos[i], { x: i ? right - sizes[i].width : x, y: top - (height + sizes[i].height) / 2, ...sizes[i] });
    right -= sizes[i].width + LOGO_GAP;
  }
  return height;
}

// cover: { title, project, about, photo, logos, contents: { label, entries: [{ words, page }], number(n), link(page, rect, entry) } },
// where photo and logos are images in the PDF.
export async function drawCover(doc, fonts, page, { title, project, about, photo, logos, contents }) {
  const isWide = page.width > page.height;
  const [width, height] = [page.width - MARGIN * 2, page.height - MARGIN * 2];
  const top = page.height - MARGIN;
  const shape = photo.width / photo.height;
  const side = isWide ? width * Math.min(SIDE[1], Math.max(SIDE[0], (height * shape) / width)) : 0; // width of the photo
  const textWidth = isWide ? width - side - GAP : width;

  const logoHeight = drawLogos(page, logos, MARGIN, top, textWidth);
  let y = top - (logoHeight ? logoHeight + 36 : 0);
  const block = (font, words, size, color = INK) => textBlock(doc, font, words, { size, width: textWidth, color });
  const titles = TITLES.map((size) => block(fonts.bold, title, size));
  const words = [
    titles.find((one) => one.height <= HIGHEST_TITLE) ?? titles.at(-1), block(fonts.bold, project, 16), block(fonts.body, about, 11, MUTED),
  ];
  for (const part of words.filter((one) => one.height)) {
    await part.draw(page, MARGIN, y);
    y -= part.height + 5;
  }
  y -= 15;

  const free = y - MARGIN;
  const list = contentsList(doc, fonts, contents, textWidth, isWide ? free : free - GAP - page.height * LEAST_PHOTO);
  if (isWide) {
    drawPhoto(page, photo, page.width - MARGIN - side, top, boxFor({ width: side, height }, shape));
    await list?.draw(page, MARGIN, MARGIN + list.height);
  } else {
    const box = boxFor({ width, height: Math.min(width / shape, free - (list ? list.height + GAP : 0)) }, shape);
    drawPhoto(page, photo, MARGIN, y, box);
    await list?.draw(page, MARGIN, y - box.height - GAP);
  }
}
