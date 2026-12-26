import {
  PDFHexString, PDFName, PDFString, beginText, endText, popGraphicsState, pushGraphicsState, setCharacterSqueeze, setFontAndSize,
  setTextMatrix, setTextRenderingMode, showText,
} from "pdf-lib";
import { segments } from "./raster.js";

// Khmer text is a picture in the PDF, in which a PDF reader finds nothing. So the same words stand on
// top of the picture, unseen, and can be searched and copied.
const NAME = PDFName.of("Unseen");
const WIDTH = 500; // of every letter, in 1/1000 of the size
const INVISIBLE = 3; // the way to draw text that is only there for the reader

// A TrueType font in which every letter is empty.
const FILE = "AAEAAAAJAIAAAwAQY21hcAAMACYAAACcAAAAJGdseWYDAgEEAAAAwAAAAB5oZWFkYQdEBQAAAOAAAAA2aGhlYQUWAS4AAAEYAAAAJGhtdHgB9AAAAAABPAAAAAZsb2NhAA8A" +
  "DwAAAUQAAAAGbWF4cAAEAAUAAAFMAAAAIG5hbWUBWgVGAAABbAAAAB5wb3N0AAMAAQAAAYwAAAAgAAAAAQADAAEAAAAMAAQAGAAAAAIAAgAAAAD//wAA//8AAQAAAAEAAAAAAAEAAQACAAAB" +
  "AQEAAAABAAAAAAAAAAEAAAAAAQAAAAEAABvOOd9fDzz1AAAD6AAAAAAAAAAAAAAAAAAAAAAAAAAAAfQDIAAAAAgAAgAAAAAAAAABAAADIP84AAAB9AAAAAAB9AABAAAAAAAAAAAAAAAAAAAA" +
  "AQH0AAAAAAAAAAAADwAPAAAAAQAAAAIAAwABAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAEAEgADAAEECQAGAAwAAABVAG4AcwBlAGUAbgAAAAMAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAA" +
  "AAAAAAA=";

// Tells the reader that the code of a letter is its Unicode number.
function letterMap() {
  const hex = (n) => n.toString(16).padStart(2, "0");
  const ranges = Array.from({ length: 256 }, (_, n) => n).filter((n) => n < 0xd8 || n > 0xdf)
    .map((n) => `<${hex(n)}00> <${hex(n)}ff> <${hex(n)}00>`);
  const parts = [];
  while (ranges.length) {
    const some = ranges.splice(0, 100); // no more than this many are allowed in one part
    parts.push(`${some.length} beginbfrange`, ...some, "endbfrange");
  }
  return [
    "/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def", "/CMapName /Adobe-Identity-UCS def", "/CMapType 2 def",
    "1 begincodespacerange", "<0000> <ffff>", "endcodespacerange", ...parts,
    "endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end",
  ].join("\n");
}

export function embedUnseen(doc) {
  const add = (dict) => doc.context.register(doc.context.obj(dict));
  const stream = (bytes, dict) => doc.context.register(doc.context.flateStream(bytes, dict));
  const file = Uint8Array.from(atob(FILE), (c) => c.charCodeAt(0));
  const descriptor = add({
    Type: "FontDescriptor", FontName: NAME, Flags: 4, FontBBox: [0, 0, WIDTH, 800], ItalicAngle: 0,
    Ascent: 800, Descent: -200, CapHeight: 800, StemV: 80, FontFile2: stream(file, { Length1: file.length }),
  });
  const letters = add({
    Type: "Font", Subtype: "CIDFontType2", BaseFont: NAME, FontDescriptor: descriptor, DW: WIDTH,
    CIDSystemInfo: { Registry: PDFString.of("Adobe"), Ordering: PDFString.of("Identity"), Supplement: 0 },
    CIDToGIDMap: stream(Uint8Array.from({ length: 0x20000 }, (_, i) => i % 2)), // all letters are the font's second one
  });
  return add({
    Type: "Font", Subtype: "Type0", BaseFont: NAME, Encoding: "Identity-H", DescendantFonts: [letters], ToUnicode: stream(letterMap()),
  });
}

const hexOf = (word) => Array.from({ length: word.length }, (_, i) => word.charCodeAt(i))
  .filter((code) => code < 0xd800 || code > 0xdfff) // no emoji
  .map((code) => code.toString(16).padStart(4, "0")).join("");

// Puts one line of text on a page, where x, y is the start of the line that it stands on. widthOf(part)
// says how wide the beginning of the text is in the picture. Each word is stretched to its width there,
// so that a reader marks the right place, but they are one text: some readers do not see that parts belong together.
export function drawUnseen(page, font, text, { x, y, size, widthOf }) {
  const shown = [];
  let done = "";
  let at = 0;
  for (const word of segments(text, "word")) {
    done += word;
    const end = widthOf(done);
    const hex = hexOf(word);
    if (hex && end > at) shown.push(setCharacterSqueeze(((end - at) * 1000 * 100) / ((hex.length / 4) * WIDTH * size)), showText(PDFHexString.of(hex)));
    at = end;
  }
  if (!shown.length) return;
  page.node.setFontDictionary(NAME, font);
  page.pushOperators(
    pushGraphicsState(), beginText(), setFontAndSize(NAME, size), setTextRenderingMode(INVISIBLE), setTextMatrix(1, 0, 0, 1, x, y),
    ...shown, endText(), popGraphicsState(),
  );
}
