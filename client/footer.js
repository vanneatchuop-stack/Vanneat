import { MARGIN } from "./layout.js";
import { MUTED, lineWidth, textBlock } from "./pdf-text.js";

// The small line at the bottom of the pages: the name of the file, the page number in the middle, and the date.
const SIZES = [8, 7, 6]; // of the letters; a long name gets smaller ones, so that it takes two lines at most
const GAP = 14; // between the page number and the words beside it
const LINE = MARGIN - 4; // where the words stand

// Returns draw(page, number), where number is the words with the page number, no wider than widest.
export function makeFooter(doc, font, { file, date, widest }, pageWidth) {
  const [size] = SIZES;
  const middle = Math.ceil(lineWidth(font, widest, size)) + 2;
  const side = (pageWidth - middle) / 2 - GAP - MARGIN;
  const names = SIZES.map((letters) => textBlock(doc, font, file, { size: letters, width: side, color: MUTED }));
  const name = names.find(({ lines }) => lines <= 2) ?? names.at(-1);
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
