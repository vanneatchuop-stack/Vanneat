import { MARGIN } from "./layout.js";
import { MUTED, lineWidth, textBlock } from "./pdf-text.js";
import { segments } from "./raster.js";

// The small line at the bottom of the pages: the name of the file, the page number in the middle, and the date.
const SIZES = [8, 7, 6]; // of the letters; a long name gets smaller ones
const GAP = 14; // between the page number and the words beside it
const LINE = MARGIN - 4; // where the words stand
const END = 30; // letters

// The name in one line or two. An even longer one loses letters before its end, because it starts with the date
// and ends with the number.
function nameBlock(doc, font, name, width) {
  const block = (words, size) => textBlock(doc, font, words, { size, width, color: MUTED });
  for (const size of SIZES) {
    const whole = block(name, size);
    if (whole.lines <= 2) return whole;
  }
  const letters = segments(name, "grapheme");
  const end = letters.splice(-END).join("");
  let shorter;
  do {
    letters.splice(-3);
    shorter = block(`${letters.join("").trimEnd()}… ${end.trimStart()}`, SIZES.at(-1));
  } while (letters.length && shorter.lines > 2);
  return shorter;
}

// Returns draw(page, number), where number is the words with the page number, no wider than widest.
export function makeFooter(doc, font, { file, date, widest }, pageWidth) {
  const [size] = SIZES;
  const middle = Math.ceil(lineWidth(font, widest, size)) + 2;
  const side = (pageWidth - middle) / 2 - GAP - MARGIN;
  const name = nameBlock(doc, font, file, side);
  const day = textBlock(doc, font, date, { size, width: side, color: MUTED, right: true });
  return async (page, number) => {
    const width = lineWidth(font, number, size);
    const words = textBlock(doc, font, number, { size, width: width + 2, color: MUTED });
    // The second line of a name stands as far below the others as the first one above them.
    await name.draw(page, MARGIN, LINE + name.baseline + (name.lines > 1 ? name.height / 4 : 0));
    await words.draw(page, (pageWidth - width) / 2, LINE + words.baseline);
    await day.draw(page, pageWidth - MARGIN - side, LINE + day.baseline);
  };
}
