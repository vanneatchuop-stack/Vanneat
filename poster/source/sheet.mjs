// What the posters and the guide share: the logo, the QR code, the page around a design, and printing it.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import qrcode from "qrcode-generator";

const PROJECT = fileURLToPath(new URL("../../", import.meta.url));
const FONT = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kantumruy+Pro:wght@400;500;700&display=swap">`;
export const LINK = "https://t.me/PhotoReportbyCVN_Bot";

// The same font from the app's own files, so that printing needs no internet.
export const FACES = [["khmer", "U+1780-17FF, U+19E0-19FF, U+200C-200D, U+25CC"], ["latin", "U+0000-00FF, U+2000-206F, U+2190-21FF"]].map(([file, letters]) => `@font-face {
font-family: "Kantumruy Pro"; font-weight: 100 700; unicode-range: ${letters};
src: url(data:font/woff2;base64,${readFileSync(`${PROJECT}public/fonts/${file}.woff2`).toString("base64")}) format("woff2"); }`).join("\n");

const code = qrcode(0, "M");
code.addData(LINK);
code.make();
const size = code.getModuleCount();
let squares = "";
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    if (!code.isDark(y, x)) continue;
    let width = 1;
    while (x + width < size && code.isDark(y, x + width)) width++;
    squares += `M${x + 4} ${y + 4}h${width}v1h-${width}z`;
    x += width - 1;
  }
}
// The QR code that opens the bot, with the white edge that a camera needs.
export const qrCode = (label, style) => `<svg role="img" aria-label="${label}" viewBox="0 0 ${size + 8} ${size + 8}" shape-rendering="crispEdges" style="${style}"><path fill="#12140f" d="${squares}"></path></svg>`;

// The bot's logo, this many pixels high, without its background: that has the colour of the posters.
export const logo = (height) => readFileSync(`${PROJECT}logo/photo-report-logo.svg`, "utf8").trim()
  .replace(/<(\w+)([^>]*)\/>/g, "<$1$2></$1>")
  .replace(/<svg.*\n<rect.*\n/, `<svg aria-hidden="true" viewBox="234 156 556 712" style="flex: none; width: ${Math.round((height * 556) / 712)}px; height: ${height}px">\n`);

// A finger, with its tip on this point of what it stands in.
export const finger = (x, y, size) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" style="position: absolute; left: ${(x - size * 0.4).toFixed(1)}px; top: ${(y - size * 0.1).toFixed(1)}px"><path fill="#ffffff" stroke="#12140f" stroke-width="1.7" stroke-linejoin="round" d="M8 13.8V4.3a1.9 1.9 0 0 1 3.8 0V10l5.9 1.2a2.6 2.6 0 0 1 2.1 2.9l-.6 4.2A4.3 4.3 0 0 1 14.9 22h-3a4.3 4.3 0 0 1-3.3-1.5l-4.3-5a1.7 1.7 0 0 1 2.5-2.3z"></path></svg>`;

// A design as the design canvas on claude.ai stores it.
export const canvasPage = (language, title, design, width = 794) => `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
${FONT}
<style>
body{margin:0}
a{color:#12140f}a:hover{color:#3b4028}
</style>
</helmet>
${design}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${width},"height":1123}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;

const DPI = 300;
const PAPERS = [["A4", "", 210, 297], ["A3", "-a3", 297, 420]]; // name, end of the file name, millimetres

// A PNG that knows its size on paper, for programs that print pictures.
function withSize(png) {
  const chunk = Buffer.alloc(21);
  const dotsPerMetre = Math.round(DPI / 0.0254);
  chunk.writeUInt32BE(9, 0);
  chunk.write("pHYs", 4);
  chunk.writeUInt32BE(dotsPerMetre, 8);
  chunk.writeUInt32BE(dotsPerMetre, 12);
  chunk[16] = 1; // the unit is the metre
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 17)), 17);
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]); // right after the header
}

// Prints a design as a PNG and a PDF, on A4 and on A3. Checks that all words fit and that the
// QR code can be read, full size and small.
export const print = (browser, sheet) => Promise.all(PAPERS.map((paper) => printOn(browser, sheet, ...paper)));

const html = ({ language, title }, body) => `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>
<style>${FACES} @page{margin:0}html{background:#c8f423}body{margin:0}a{color:#12140f}</style></head><body>${body}</body></html>`;

async function printOn(browser, { design, file, ...sheet }, paper, ending, width, height) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: (width / 25.4) * DPI / 794 });
  await page.setContent(html(sheet, design));
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot();
  writeFileSync(`${PROJECT}${file}${ending}.png`, withSize(png));
  writeFileSync(`${PROJECT}${file}${ending}.pdf`, await page.pdf({ width: `${width}mm`, height: `${height}mm`, scale: width / 210, printBackground: true, pageRanges: "1" }));
  await report(page, png, `${sheet.title}, ${paper}`);
}

// Two pages beside each other, like an open book. The fold in the middle has a little shadow.
export const spread = (left, right) => `<div style="position: relative; width: 1588px; height: 1123px; overflow: hidden">
<div style="position: absolute; left: 0; top: 0">${left}</div>
<div style="position: absolute; left: 794px; top: 0">${right}</div>
<div aria-hidden="true" style="position: absolute; left: 754px; top: 0; width: 40px; height: 1123px; background: linear-gradient(90deg, rgba(18,20,15,0), rgba(18,20,15,0.3))"></div>
<div aria-hidden="true" style="position: absolute; left: 794px; top: 0; width: 40px; height: 1123px; background: linear-gradient(90deg, rgba(255,255,255,0.2), rgba(255,255,255,0))"></div>
</div>`;

// Prints two pages: open, on one sheet of A3 across, as a PNG and a PDF, and one after the other on A4. Each page is
// also saved as a picture, for saveForChat: <folder>/page-1.png and page-2.png.
export async function printBook(browser, { left, right, file, folder, ...sheet }) {
  const scale = (420 / 25.4) * DPI / 1588;
  const open = async (width, body) => {
    const page = await browser.newPage({ viewport: { width, height: 1123 }, deviceScaleFactor: scale });
    await page.setContent(html(sheet, body));
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  await Promise.all([
    (async () => {
      const page = await open(1588, spread(left, right));
      const png = await page.screenshot();
      writeFileSync(`${PROJECT}${file}.png`, withSize(png));
      writeFileSync(`${PROJECT}${file}-a3.pdf`, await page.pdf({ width: "420mm", height: "297mm", printBackground: true, pageRanges: "1" }));
      await report(page, png, `${sheet.title}, open on A3`);
    })(),
    (async () => { // a sheet of A4 is a little less than 1123 pixels high
      const page = await open(794, [left, right].map((one) => `<div style="height: 1122px; overflow: hidden; break-after: page">${one}</div>`).join(""));
      writeFileSync(`${PROJECT}${file}.pdf`, await page.pdf({ width: "210mm", height: "297mm", printBackground: true, pageRanges: "1-2" }));
      await page.close();
    })(),
    ...[left, right].map(async (one, i) => {
      const page = await open(794, one);
      writeFileSync(`${folder}/page-${i + 1}.png`, await page.screenshot());
      await page.close();
    }),
  ]);
}

// Checks that all words of a printed page fit and that the QR code can be read, large and small. Closes the page.
async function report(page, png, name) {
  const { font, wide } = await page.evaluate(() => ({
    font: ["a", "ក"].every((letter) => document.fonts.check("700 20px 'Kantumruy Pro'", letter)) && [...document.fonts].some(({ status }) => status === "loaded"),
    wide: [...document.querySelectorAll("h1,h2,p")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  }));
  await page.addScriptTag({ content: readFileSync(`${PROJECT}node_modules/jsqr/dist/jsQR.js`, "utf8") });
  const found = await page.evaluate(async (data) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
    await img.decode();
    return [1, 2].map((part) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round((innerWidth * 2) / part), height: Math.round((innerHeight * 2) / part) });
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(pixels.data, pixels.width, pixels.height)?.data;
    });
  }, png.toString("base64"));
  await page.close();
  const problems = [!font && "font missing", ...wide.map((words) => `too wide: ${words}`), !found.every((text) => text === LINK) && `QR code: ${found}`].filter(Boolean);
  console.log(problems.length ? "FAIL" : "PASS", name, problems.join(", "));
}

// Saves a printed page as the picture that the bot sends. Telegram shows at most 2560 pixels.
export async function saveForChat(browser, png, jpg) {
  const page = await browser.newPage();
  const jpeg = await page.evaluate(async (data) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round((img.width * 2560) / img.height), height: 2560 });
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, readFileSync(png).toString("base64"));
  await page.close();
  writeFileSync(jpg, Buffer.from(jpeg, "base64"));
}
