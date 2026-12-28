import { PDFFont, StandardFontEmbedder, StandardFonts } from "pdf-lib";
import METRICS from "./font-metrics.json";

// Google Sans (Google Fonts) for the Latin text in a PDF. app/public/fonts has it cut down
// to the characters of WinAnsi, which PDF readers understand without further tables.
// font-metrics.json has the width of each character from 32 to 255, in 1/1000 of the size.
class LatinEmbedder extends StandardFontEmbedder {
  constructor(name, widths) {
    super(StandardFonts.Helvetica); // only for its WinAnsi encoding
    this.fontName = name;
    this.widths = widths;
  }
  widthOfTextAtSize(text, size) {
    return (this.encodeTextAsGlyphs(text).reduce((sum, { code }) => sum + this.widths[code - 32], 0) * size) / 1000;
  }
}

// Whether the font has every character; anything else is drawn by rasterText.
export function isLatin(font, text) {
  const { encoding, widths } = font.embedder;
  return [...text].every((c) =>
    encoding.canEncodeUnicodeCodePoint(c.codePointAt(0)) && widths[encoding.encodeUnicodeCodePoint(c.codePointAt(0)).code - 32] > 0);
}

async function load(style) {
  const res = await fetch(`/fonts/google-sans-${style}.ttf`);
  if (!res.ok) throw new Error(`font not loaded: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

// The file of the font, which is loaded once. style: "regular" or "bold"
const files = new Map();
export function fontFile(style) {
  if (!files.has(style)) {
    files.set(style, load(style));
    files.get(style).catch(() => files.delete(style)); // to try it again next time
  }
  return files.get(style);
}

export async function embedLatin(doc, style) {
  const { widths, box, ascent, descent, capHeight } = METRICS[style];
  const file = await fontFile(style);
  const name = `GoogleSans-${style === "bold" ? "Bold" : "Regular"}`;
  const add = (dict) => doc.context.register(doc.context.obj(dict));
  const descriptor = add({
    Type: "FontDescriptor", FontName: name, Flags: 32, FontBBox: box, ItalicAngle: 0,
    Ascent: ascent, Descent: descent, CapHeight: capHeight, StemV: style === "bold" ? 140 : 80,
    FontFile2: doc.context.register(doc.context.flateStream(file, { Length1: file.length })),
  });
  const font = add({
    Type: "Font", Subtype: "TrueType", BaseFont: name, Encoding: "WinAnsiEncoding",
    FirstChar: 32, LastChar: 255, Widths: widths, FontDescriptor: descriptor,
  });
  return PDFFont.of(font, doc, new LatinEmbedder(name, widths));
}
