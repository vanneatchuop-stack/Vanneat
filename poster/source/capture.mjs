// Takes the poster's pictures: the app on a phone and the first page of its PDF, in both languages.
//
//   node poster/source/capture.mjs <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { withPhone } from "./phone.mjs";

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174";

await withPhone((open, browser) => Promise.all(["en", "km"].map(async (language) => {
  const page = await open(language);
  // The upper 177 pixels are outside the poster. The second photo comes right below them.
  await page.locator("#photos li:not(.head)").nth(1).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 183));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${folder}/phone-${language}.png` });

  const pdf = await page.evaluate(() => {
    let text = "";
    for (const byte of window.report.pdf) text += String.fromCharCode(byte);
    return btoa(text);
  });
  const viewer = await browser.newPage();
  await viewer.setContent(`<script src="${PDFJS}/pdf.min.js"></script>`);
  const png = await viewer.evaluate(async ([data, worker]) => {
    pdfjsLib.GlobalWorkerOptions.workerSrc = worker;
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
    const sheet = await doc.getPage(1);
    const viewport = sheet.getViewport({ scale: 3 });
    const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
    await sheet.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    return canvas.toDataURL("image/png").split(",")[1];
  }, [pdf, `${PDFJS}/pdf.worker.min.js`]);
  writeFileSync(`${folder}/sheet-${language}.png`, Buffer.from(png, "base64"));
  console.log(language, "ok");
})));
