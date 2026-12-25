// Tries the built mock-up in Chrome, under the rules that a published page has to follow.
//
//   python3 mockup/build.py /tmp/mockup && node mockup/try.mjs /tmp/mockup
//
// Pictures of it go to /tmp/mockup-pictures.
import http from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = process.argv[2];
const pictures = `${folder}-pictures`;
mkdirSync(pictures, { recursive: true });
const types = { html: "text/html", css: "text/css", js: "text/javascript" };
const rules = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:";
const server = http.createServer((req, res) => {
  const path = folder + (req.url === "/" ? "/index.html" : req.url);
  if (!existsSync(path)) {
    if (req.url !== "/favicon.ico") console.log("FAIL missing", req.url);
    res.statusCode = 204;
    return res.end();
  }
  res.setHeader("content-type", types[path.split(".").pop()]);
  res.setHeader("content-security-policy", rules);
  res.end(readFileSync(path));
}).listen(0);

const browser = await chromium.launch({ channel: "chrome" });
const ok = (name, passed, more = "") => console.log(passed ? "PASS" : "FAIL", name, passed ? "" : more);
async function open(options) {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", (err) => console.log("FAIL error", err.message));
  page.on("console", (msg) => msg.type() === "error" && console.log("FAIL console", msg.text().slice(0, 200)));
  await page.goto(`http://localhost:${server.address().port}/`);
  const phone = page.frameLocator("#frame");
  await phone.locator("#form").waitFor();
  await page.waitForSelector("#pages canvas");
  await page.waitForTimeout(500);
  return { page, phone, picture: (name) => page.screenshot({ path: `${pictures}/${name}.png` }) };
}

async function computer() {
  const { page, phone, picture } = await open({ viewport: { width: 1280, height: 860 } });
  const message = () => page.textContent("#caption");
  const pdf = () => page.evaluate(() => document.querySelector("#pages canvas").toDataURL());
  const pdfChanges = async (action) => {
    const before = await pdf();
    await action();
    await page.waitForFunction((old) => document.querySelector("#pages canvas").toDataURL() !== old, before);
  };
  ok("font", await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check("16px 'Kantumruy Pro'"); }));
  await picture("wide");
  ok("message", (await message()) === "Weekly progress\nRiverside Tower  |  RT-007", await message());

  await pdfChanges(() => phone.locator("#project").fill("Harbour Hall"));
  ok("typing changes the PDF and the message", (await message()).includes("Harbour Hall  |  RT-007"), await message());
  await phone.locator("#photos .quick").nth(2).click();
  await phone.locator("#phrases .phrase button").filter({ hasText: /^General view$/ }).click();
  await picture("quick");
  await phone.locator("#phrases-close").click();
  ok("quick captions", (await phone.locator("#photos textarea").nth(2).inputValue()).endsWith("OK. General view"));

  // Summary, signatures and photos per page
  await pdfChanges(() => phone.locator("#summary").fill("All fine this week."));
  await pdfChanges(() => phone.locator("#per-page label").nth(0).click());
  await picture("two");
  await pdfChanges(() => phone.locator("#per-page label").nth(3).click());
  await pdfChanges(() => phone.locator("#sign").uncheck());
  ok("summary, photos per page and signatures change the PDF", true);

  // Text on a photo
  await phone.locator("#photos .thumb").nth(0).click();
  await phone.locator("#text-open").click();
  await phone.locator("#words-text").fill("C4");
  await pdfChanges(() => phone.locator("#words .link").click());
  ok("text on a photo", (await phone.locator("#draw-marks .label").count()) === 1);
  await picture("text");
  await phone.locator("#draw-done").click();

  // Turned, and back to the original
  const upright = () => phone.locator("#preview").evaluate((img) => img.naturalHeight > img.naturalWidth);
  await phone.locator("#crop-open").click();
  await phone.locator("#turn-right").click();
  await picture("turned");
  await pdfChanges(() => phone.locator("#crop-done").click());
  const turned = await upright();
  await phone.locator("#crop-open").click();
  await phone.locator("#crop-reset").click();
  await pdfChanges(() => phone.locator("#crop-done").click());
  ok("turning a photo changes the PDF", turned && !(await upright()));
  await phone.locator("#sheet-close").click();

  // Saved projects
  await phone.locator("#open-projects").click();
  await phone.locator("#save-project").click();
  await phone.locator("#project-list li").nth(2).waitFor();
  ok("project saved", (await phone.locator("#project-list .name").allTextContents()).join() === "Harbour Hall,Market Street School,Riverside Tower");
  await picture("projects");
  await phone.locator("#project-list .use").nth(1).click();
  await phone.locator("#form").waitFor();
  ok("project fills in the report", (await phone.locator("#project").inputValue()) === "Market Street School" && (await phone.locator("#location").inputValue()) === "Market Street" && (await phone.locator("#logos .logo").count()) === 1);

  // Several groups, and someone else
  await phone.locator("#groups label").nth(0).click();
  await phone.locator("#other").check();
  await page.waitForTimeout(700);
  ok("the message is for both groups", (await page.textContent("#where")).includes("ក្រុមការងារ, Riverside site team"), await page.textContent("#where"));
  await picture("groups");

  // Check and send
  await phone.locator("#number").fill("020");
  await phone.locator("#submit").click();
  await phone.locator("#sheets img[src]").waitFor();
  await page.waitForTimeout(300);
  await picture("check");
  await phone.locator("#send").click();
  await phone.locator("#done").waitFor();
  ok("sent", (await phone.locator("#sent-note").textContent()).includes("ក្រុមការងារ, Riverside site team"), await phone.locator("#sent-note").textContent());
  await phone.locator(".ask button").click();
  ok("Telegram's list of chats", await phone.locator("#share").isVisible());
  await phone.locator("#first-page img[src]").click();
  ok("the last screen opens the report", (await phone.locator("#check-title").textContent()) === "Your report" && (await phone.locator("#send").isHidden()));
  await page.click("#back");
  await phone.locator("#done").waitFor();
  await page.waitForTimeout(400);
  await picture("done");
  await phone.locator("#close").click();
  await page.waitForTimeout(500);

  // Sent reports
  await phone.locator("#done-history").click();
  await phone.locator("#reports li").nth(3).waitFor();
  ok("in the list", (await phone.locator("#reports li .about").first().textContent()).startsWith("Market Street School"));
  await phone.locator("#search").fill("basement");
  await phone.locator("#reports li").nth(1).waitFor({ state: "detached" });
  ok("search", (await phone.locator("#reports li").count()) === 1);
  await phone.locator("#search-clear").click();
  await phone.locator("#reports li").nth(3).waitFor();
  await picture("history");
  for (const [i, photos] of [[0, 3], [2, 1]]) { // the one just sent, and a sample with a text and an arrow
    await phone.locator("#reports summary").nth(i).click();
    await phone.locator("#reports .copy").nth(i).click();
    if (i) await phone.locator(".ask button").last().click();
    await phone.locator("#form").waitFor();
    ok(`copy as new ${i}`, (await phone.locator("#photos li").count()) === photos && (await phone.locator("#photos .label").count()) === (i ? 1 : 2), await phone.locator("#photos .label").count());
    if (i) continue;
    await phone.locator("#open-history").click();
    await phone.locator("#reports li").nth(3).waitFor();
  }

  // Members, Telegram's back button and the location
  await phone.locator("#open-members").click();
  await phone.locator("#member-list li").nth(2).waitFor();
  await phone.locator("#who").fill("@new_person");
  await phone.locator("#add-member button").click();
  await phone.locator("#member-list li").nth(3).waitFor();
  ok("add member", true);
  await page.click("#back");
  await phone.locator("#form").waitFor();
  ok("back button", await page.isHidden("#back"));
  await phone.locator("[value=km]").check();
  await phone.locator("#location").fill("");
  await phone.locator("#locate").click();
  await page.waitForTimeout(1600);
  ok("location", (await phone.locator("#location").inputValue()) !== "");
  await picture("khmer");
}

async function small() {
  const { page, picture } = await open({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await picture("phone");
  ok("fits a phone", (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.click("nav a:nth-child(2)");
  await page.waitForTimeout(900);
  await picture("phone-pdf");
}

async function dark() {
  const { picture } = await open({ viewport: { width: 720, height: 800 }, colorScheme: "dark" });
  await picture("dark");
}

const results = await Promise.allSettled([computer(), small(), dark()]);
for (const { reason } of results) if (reason) console.log("FAIL stopped:", reason.message.split("\n").slice(0, 3).join(" "));
await browser.close();
server.close();
