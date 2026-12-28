import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { toPng } from "./raster.js";

// Takes the images back out of a PDF made by createPdf: { photos, logos }. photos has first all photos in their
// original order, then the pictures that were put on them, and at the end the plan if there is one. The logos are the
// first other images.
export async function readImages(pdf, logoCount = 0) {
  const doc = await PDFDocument.load(pdf);
  const has = (key, value) => ({ dict }) => dict.get(PDFName.of(key)) === PDFName.of(value);
  const images = doc.context.enumerateIndirectObjects()
    .filter(([, obj]) => obj instanceof PDFRawStream && has("Subtype", "Image")(obj))
    .sort(([a], [b]) => a.objectNumber - b.objectNumber)
    .map(([, obj]) => obj);
  return {
    photos: images.filter(has("Filter", "DCTDecode")).map(({ contents }) => contents.slice().buffer),
    logos: images.filter(has("Filter", "FlateDecode")).filter(has("ColorSpace", "DeviceRGB")).slice(0, logoCount).map(pngOf),
  };
}

// A PDF keeps the colours of a logo and how much of them shows in two images.
function pngOf(image) {
  const [width, height] = ["Width", "Height"].map((key) => image.dict.lookup(PDFName.of(key)).asNumber());
  const colors = decodePDFRawStream(image).decode();
  const mask = image.dict.lookup(PDFName.of("SMask"));
  const shows = mask && decodePDFRawStream(mask).decode();
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const pixels = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    for (let part = 0; part < 3; part++) pixels.data[i * 4 + part] = colors[i * 3 + part];
    pixels.data[i * 4 + 3] = shows ? shows[i] : 255;
  }
  canvas.getContext("2d").putImageData(pixels, 0, 0);
  return toPng(canvas);
}
