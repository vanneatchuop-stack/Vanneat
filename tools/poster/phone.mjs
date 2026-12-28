// Opens the app with a made-up report in Chrome, the size of a phone, for the pictures on the
// poster and in the guide.
import http from "node:http";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const PROJECT = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { html: "text/html", css: "text/css", js: "text/javascript" };

// use(open) gets open(language, size), which returns the page. Everything is cleared away afterwards.
export async function withPhone(use) {
  const folder = mkdtempSync(`${tmpdir()}/photo-report-`);
  execFileSync("python3", [`${PROJECT}tools/mockup/build.py`, folder, `${PROJECT}tools/poster/samples.js`]);
  const server = http.createServer((req, res) => {
    const path = folder + req.url.split("?")[0];
    if (!existsSync(path)) return res.writeHead(204).end();
    res.writeHead(200, { "content-type": TYPES[path.split(".").pop()] }).end(readFileSync(path));
  }).listen(0);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await use(async (language, { width = 390, height = 800, scale = 4 } = {}) => {
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, colorScheme: "light",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (err) => console.log("FAIL", language, err.message));
      await page.addInitScript(() => addEventListener("message", (e) => { if (e.data?.kind === "report") window.report = e.data; }));
      await page.clock.setFixedTime("2026-12-25T16:10:00"); // when the sample report was signed
      await page.goto(`http://localhost:${server.address().port}/phone.html?${language}`);
      await page.waitForFunction(() => window.report); // the first PDF is ready
      await page.waitForTimeout(500);
      return page;
    }, browser);
  } finally {
    await browser.close();
    server.close();
    rmSync(folder, { recursive: true });
  }
}
