// Draws the logo of CVN Construction, which is on all sample reports.
//
//   node tools/logo/company.mjs
//
// This makes logo/cvn-construction-logo.png, large enough for real reports too.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { FACES } from "../poster/sheet.mjs"; // the app's font

const [BLUE, ORANGE, INK] = ["#12478f", "#f26a1b", "#1b2430"];
const windows = [[10, 88], [10, 108], [52, 34], [52, 56], [52, 78], [52, 100], [94, 66], [94, 88], [94, 110]];
const HEIGHT = 132;

const svg = `<svg height="${HEIGHT}" viewBox="0 16 480 ${HEIGHT}" font-family="Google Sans">
<path fill="${BLUE}" d="M0 132V74h34v58zM42 132V18h34v114zM84 132V50h34v82z"/>
<path fill="#fff" d="${windows.map(([x, y]) => `M${x} ${y}h14v12h-14z`).join("")}"/>
<path fill="${ORANGE}" d="M0 138h118v8H0z"/>
<text x="136" y="84" fill="${BLUE}" font-size="88" font-weight="700" letter-spacing="-2">CVN</text>
<text x="139" y="132" fill="${INK}" font-size="42" font-weight="500">Construction</text>
</svg>`;

export async function logo(browser, path, scale = 1) {
  const page = await browser.newPage({ deviceScaleFactor: scale });
  await page.setContent(`<style>${FACES} body { margin: 0; } svg { display: block; }</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  const width = await page.evaluate(() => Math.ceil(document.querySelector("svg").getBBox().width));
  await page.locator("svg").evaluate((el, w) => el.setAttribute("viewBox", el.getAttribute("viewBox").replace(" 480 ", ` ${w} `)), width);
  await page.locator("svg").screenshot({ path, omitBackground: true });
  await page.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const browser = await chromium.launch({ channel: "chrome" });
  await logo(browser, fileURLToPath(new URL("../../logo/cvn-construction-logo.png", import.meta.url)), 4);
  await browser.close();
}
