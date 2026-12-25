// What the posters and the guide share: the logo, the QR code, the page around a design, and printing it.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import qrcode from "qrcode-generator";

const PROJECT = fileURLToPath(new URL("../../", import.meta.url));
const FONT = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kantumruy+Pro:wght@400;500;700&display=swap">`;
export const LINK = "https://t.me/PhotoReportbyCVN_Bot";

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

// A design as the design canvas on claude.ai stores it.
export const canvasPage = (language, title, design) => `<!doctype html>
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
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":794,"height":1123}}'>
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

async function printOn(browser, { language, title, design, file }, paper, ending, width, height) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: (width / 25.4) * DPI / 794 });
  await page.setContent(`<!doctype html><html lang="${language}"><head><meta charset="utf-8"><title>${title}</title>${FONT}
    <style>@page{margin:0}html{background:#c8f423}body{margin:0}a{color:#12140f}</style></head><body>${design}</body></html>`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const { font, wide } = await page.evaluate(() => ({
    font: document.fonts.check("700 20px 'Kantumruy Pro'"),
    wide: [...document.querySelectorAll("h1,h2,p")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  }));
  const png = await page.screenshot();
  writeFileSync(`${PROJECT}${file}${ending}.png`, withSize(png));
  writeFileSync(`${PROJECT}${file}${ending}.pdf`, await page.pdf({ width: `${width}mm`, height: `${height}mm`, scale: width / 210, printBackground: true, pageRanges: "1" }));

  await page.addScriptTag({ content: readFileSync(`${PROJECT}node_modules/jsqr/dist/jsQR.js`, "utf8") });
  const found = await page.evaluate(async (data) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
    await img.decode();
    return [1600, 800].map((width) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height: Math.round((img.height * width) / img.width) });
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(pixels.data, pixels.width, pixels.height)?.data;
    });
  }, png.toString("base64"));
  await page.close();
  const problems = [!font && "font missing", ...wide.map((words) => `too wide: ${words}`), !found.every((text) => text === LINK) && `QR code: ${found}`].filter(Boolean);
  console.log(problems.length ? "FAIL" : "PASS", `${title}, ${paper}`, problems.join(", "));
}
