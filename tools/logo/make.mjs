// Draws the bot's logo: a report page with a photo. Telegram shows it round and small, so
// everything important is near the middle and there are no words in it.
//
//   node tools/logo/make.mjs
//
// Makes the SVG, a PNG and the JPG that Telegram wants, in the logo folder.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const folder = join(dirname(fileURLToPath(import.meta.url)), "../../logo");
const SIZE = 1024;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 1024 1024">
<rect width="1024" height="1024" fill="#c8f423"/>
<rect x="234" y="156" width="556" height="712" rx="80" fill="#12140f"/>
<path fill="#c8f423" d="M292 254a40 40 0 0 1 40-40h360a40 40 0 0 1 40 40v218l-98-118q-14-16-28 0L484 498l-56-56q-13-13-26 0L292 544z"/>
<circle cx="408" cy="322" r="46" fill="#12140f"/>
<rect x="292" y="634" width="440" height="58" rx="29" fill="#fff"/>
<rect x="292" y="740" width="268" height="58" rx="29" fill="#fff"/>
</svg>
`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
await page.setContent(`<body style="margin:0">${svg.replace("<svg", '<svg style="display:block"')}`);
await page.screenshot({ path: join(folder, "photo-report-logo.png") });
await page.screenshot({ path: join(folder, "photo-report-logo.jpg"), type: "jpeg", quality: 95 });
await browser.close();
writeFileSync(join(folder, "photo-report-logo.svg"), svg);
