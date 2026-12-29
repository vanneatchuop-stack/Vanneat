// Tries the built mock-up in Chrome, under the rules that a published page has to follow.
//
//   python3 tools/mockup/build.py /tmp/mockup && node tools/mockup/try.mjs /tmp/mockup [helping returning ...]
//
// With names of functions, only those run. Pictures of it go to /tmp/mockup-pictures. What it loads from the internet
// stays in /tmp/mockup-outside for the next time.
import { createHash } from "node:crypto";
import http from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const folder = process.argv[2];
const pictures = `${folder}-pictures`, outside = `${folder}-outside`;
for (const made of [pictures, outside]) mkdirSync(made, { recursive: true });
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

// The fonts and pdf.js, for all pages. A slow connection would stop the checks otherwise.
const loading = new Map(); // address -> file
async function download(route, file) {
  const res = await route.fetch({ timeout: 60000 });
  if (!res.ok()) throw new Error(`${route.request().url()} answers ${res.status()}`);
  const body = await res.body();
  writeFileSync(`${file}.type`, res.headers()["content-type"]);
  writeFileSync(file, body);
}
async function load(route) {
  const url = route.request().url();
  const file = `${outside}/${createHash("sha256").update(url).digest("hex").slice(0, 16)}`;
  if (!loading.has(url)) loading.set(url, existsSync(file) ? null : download(route, file));
  await loading.get(url);
  await route.fulfill({ path: file, contentType: readFileSync(`${file}.type`, "utf8"), headers: { "access-control-allow-origin": "*" } });
}

async function open(options, folded = false) {
  const context = await browser.newContext(options);
  await context.route(/^https:/, load);
  if (!folded) await context.addInitScript(() => { try { localStorage.setItem("open-parts", '["facts","more"]'); } catch {} }); // as if they were left open
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", (err) => console.log("FAIL error", err.message));
  page.on("console", (msg) => msg.type() === "error" && console.log("FAIL console", msg.text().slice(0, 200)));
  await page.goto(`http://localhost:${server.address().port}/`, { timeout: 60000 });
  const phone = page.frameLocator("#frame");
  await phone.locator("#form").waitFor();
  await page.waitForSelector("#pages canvas");
  await page.waitForTimeout(500);
  return { page, phone, picture: (name) => page.screenshot({ path: `${pictures}/${name}.png` }) };
}

// Waits until the PDF beside the phone has changed.
const changing = (page) => async (action) => {
  const before = await page.evaluate(() => [...document.querySelectorAll("#pages canvas")].map((canvas) => canvas.toDataURL()));
  await action();
  await page.waitForFunction((before) => {
    const now = [...document.querySelectorAll("#pages canvas")].map((canvas) => canvas.toDataURL());
    return now.length !== before.length || now.some((url, i) => url !== before[i]);
  }, before);
};

const computer = { viewport: { width: 1280, height: 860 } };
const calm = { ...computer, reducedMotion: "reduce" }; // the page does not glide away under the pen

async function writing() {
  const { page, phone, picture } = await open(computer);
  const message = () => page.textContent("#caption");
  const pdfChanges = changing(page);
  ok("font", await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check("16px 'Google Sans'"); }));
  await picture("wide");
  ok("message", (await message()) === "Weekly progress\nRiverside Tower  |  RT-007", await message());

  await pdfChanges(() => phone.locator("#project").fill("Harbour Hall"));
  ok("typing changes the PDF and the message", (await message()).includes("Harbour Hall  |  RT-007"), await message());
  const cards = phone.locator("#photos li:not(.head)");
  await cards.nth(1).locator(".quick").click();
  await phone.locator("#phrases .phrase button").filter({ hasText: /^General view$/ }).click();
  await picture("quick");
  await phone.locator("#phrases-close").click();
  ok("quick captions", (await cards.nth(1).locator("textarea").inputValue()) === "General view");

  // Headings
  await pdfChanges(() => phone.locator("#photos .head textarea").first().fill("Level 5"));
  await cards.nth(2).scrollIntoViewIfNeeded();
  await picture("list");
  ok("headings change the PDF", (await phone.locator("#photos .head textarea").first().inputValue()) === "Level 5");

  // Signing with a finger. A change afterwards takes the signature away.
  const signed = () => phone.locator("[data-signer=checker] .ink path").count();
  await phone.locator("[data-signer=checker]").click();
  await draw(page, phone, "signing");
  await pdfChanges(() => phone.locator("#pad-done").click());
  const isSigned = await signed();
  await picture("signed");

  // Summary, signature lines and photos per page
  await pdfChanges(() => phone.locator("#summary").fill("All fine this week."));
  ok("a signature, until something changes", isSigned === 1 && (await signed()) === 0 && (await phone.locator("#sign-again").isVisible()));
  await pdfChanges(() => phone.locator("#per-page label").nth(0).click());
  await picture("two");
  await pdfChanges(() => phone.locator("#per-page label").nth(3).click());
  await pdfChanges(() => phone.locator("#paper label").nth(0).click());
  await picture("portrait");
  await pdfChanges(() => phone.locator("#paper label").nth(1).click());
  await pdfChanges(() => phone.locator("#sign").uncheck());
  ok("summary, paper, photos per page and signatures change the PDF", true);
  const before = await page.locator("#pages canvas").count();
  await pdfChanges(() => phone.locator("#cover").check());
  await picture("cover");
  ok("a cover page", (await page.locator("#pages canvas").count()) === before + 1);
  await pdfChanges(() => phone.locator("#cover").uncheck());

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
}

async function sending() {
  const { page, phone, picture } = await open(computer);

  // Saved projects
  await phone.locator("#project").fill("Harbour Hall");
  await phone.locator("#open-projects").click();
  await phone.locator("#save-project").click();
  await phone.locator("#project-list li").nth(2).waitFor();
  ok("project saved", (await phone.locator("#project-list .name").allTextContents()).join() === "Harbour Hall,Market Street School,Riverside Tower");
  await picture("projects");
  await phone.locator("#project-list .use").nth(1).click();
  await phone.locator("#form").waitFor();
  ok("project fills in the report", (await phone.locator("#project").inputValue()) === "Market Street School" && (await phone.locator("#location").inputValue()) === "Market Street" && (await phone.locator("#logos .logo").count()) === 1);

  // No group, several groups, and someone else
  const team = phone.locator("#groups label").nth(1);
  await team.click();
  await page.waitForFunction(() => document.querySelector("#where").textContent === "The message in your chat");
  ok("your own chat has the title too", (await page.textContent("#caption")).split("\n")[1].startsWith("Market Street School"), await page.textContent("#caption"));
  await team.click();
  await phone.locator("#groups label").nth(0).click();
  await phone.locator("#other").check();
  await page.waitForTimeout(700);
  ok("the message is for both groups", (await page.textContent("#where")).includes("ក្រុមការងារ, Riverside site team"), await page.textContent("#where"));
  await picture("groups");

  // Check and send
  await phone.locator("#number").fill("020");
  await phone.locator("#submit").click();
  await phone.locator("#sheets img[src]").first().waitFor();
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
  for (const [i, photos, headings] of [[0, 4, 2], [2, 2, 0]]) { // the one just sent, and a sample
    await phone.locator("#reports summary").nth(i).click();
    await phone.locator("#reports .copy").nth(i).click();
    await phone.locator("#form").waitFor();
    const counts = await Promise.all(["li:not(.head)", ".head", ".label"].map((part) => phone.locator(`#photos ${part}`).count()));
    ok(`copy as new ${i}`, counts.join() === [photos, headings, 1].join(), counts.join());
    if (i) continue;
    await phone.locator("#open-history").click();
    await phone.locator("#reports li").nth(3).waitFor();
  }
}

// Draws something like a signature
async function draw(page, phone, name) {
  // A click that has to try twice moves the page, and the pen would miss the phone.
  await page.locator("#app").evaluate((app) => app.scrollIntoView({ behavior: "instant" }));
  await phone.locator("#pad-ink").hover(); // waits until it stands still
  const pad = await phone.locator("#pad-ink").boundingBox();
  const at = (x, y) => [pad.x + pad.width * x, pad.y + pad.height * y];
  await page.mouse.move(...at(0.2, 0.5));
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(...at(0.2 + i / 40, 0.45 + Math.sin(i) / 9));
  await page.mouse.up();
  if (name) await page.screenshot({ path: `${pictures}/${name}.png` });
}

// The AI writes a caption, and someone else signs on their own phone.
async function helping() {
  const { page, phone, picture } = await open(calm);
  const captions = () => phone.locator("#photos li:not(.head) textarea").evaluateAll((all) => all.map((box) => box.value));
  await phone.locator("#describe").scrollIntoViewIfNeeded();
  await picture("star");
  await phone.locator("#describe").click();
  await phone.locator("#describe").waitFor({ state: "hidden" });
  ok("the AI writes what is missing", (await captions())[1] === "Concrete pillar and orange traffic cone", (await captions()).join());
  await phone.locator("#photos li:not(.head) textarea").nth(0).fill("");
  await phone.locator("#describe").click();
  await phone.locator("#describe").waitFor({ state: "hidden" });
  ok("and says so for other photos", (await captions())[0].startsWith("Sample caption."), (await captions())[0]);

  await phone.locator("#ask-checker").click();
  await phone.locator("#team-list .use").nth(1).waitFor();
  await picture("team");
  await phone.locator("#team-list .use").nth(1).click();
  await page.waitForFunction(() => document.querySelector("#where").textContent === "The message to Dara Sample");
  ok("the message asks this person", (await page.textContent("#caption")).includes("asks you to check and sign") && (await page.isHidden("#sign")));
  await phone.locator("#submit").click();
  await phone.locator("#sheets img[src]").first().waitFor();
  await phone.locator("#send").click();
  await phone.locator("#done").waitFor();
  await picture("asked");
  await phone.locator("#done-history").click();
  await phone.locator("#reports li").nth(3).waitFor();
  const waiting = () => phone.locator("#reports .awaited").first().textContent();
  ok("waiting in the list", (await waiting()) === "Waiting for Dara Sample to sign", await waiting());
  await page.click("#back");
  await phone.locator("#done").waitFor();
  ok("the last screen is as it was", (await phone.locator("#sent-note").textContent()).startsWith("Dara Sample got the report"));

  await page.click("#sign");
  const second = page.frameLocator("#other");
  await second.locator("#request-sheets img[src]").first().waitFor();
  await second.locator("#request-next").waitFor();
  await page.waitForTimeout(400);
  await picture("request");
  ok("the second phone", (await page.textContent("#whose")) === "Dara Sample's phone" && (await second.locator("#request-note").textContent()).startsWith("Site supervisor asks you"), await second.locator("#request-note").textContent());
  await page.click("#back");
  ok("and back to the first one", (await phone.locator("#done").isVisible()) && (await page.isHidden("#other")) && (await page.isHidden("#back")));
  await page.click("#sign");
  await second.locator("#request-next").click();
  await draw(page, second, "request-pad");
  await second.locator("#pad-done").click();
  await second.locator("#request-pen").waitFor();
  await page.waitForTimeout(500);
  await picture("request-signed");
  const unsigned = await page.evaluate(() => document.querySelector("#pages canvas:last-child").toDataURL());
  await second.locator("#request-next").click();
  await second.locator("#signed").waitFor();
  await page.waitForFunction((old) => document.querySelector("#pages canvas:last-child").toDataURL() !== old, unsigned);
  ok("signed, and in the group", (await page.textContent("#where")) === "The message in Riverside site team" && (await page.textContent("#caption")).includes("Checked by Dara Sample") && (await page.isHidden("#sign")), await page.textContent("#caption"));
  await second.locator("#signed .leave").click();
  await page.waitForTimeout(700);
  await picture("signed-by-other");
  ok("the first phone again", await phone.locator("#done").isVisible());
  await phone.locator("#done-history").click();
  await phone.locator("#reports li").nth(3).waitFor();
  ok("no longer waiting", (await waiting()) === "");
  await phone.locator("#reports summary").first().click();
  await phone.locator("#reports .copy").first().click();
  await phone.locator("#form").waitFor();
  ok("a copy asks the same person", (await phone.locator("#checker").inputValue()) === "Dara Sample" && (await phone.locator("#photos li:not(.head)").count()) === 4);
}

// The other person sends the report back, and the first one corrects it.
async function returning() {
  const { page, phone, picture } = await open(computer);
  await phone.locator("#ask-checker").click();
  await phone.locator("#team-list .use").nth(1).click();
  const sendIt = async () => {
    await phone.locator("#submit").click();
    await phone.locator("#sheets img[src]").first().waitFor();
    await phone.locator("#send").click();
    await phone.locator("#done").waitFor();
  };
  await sendIt();
  await page.click("#sign");
  const second = page.frameLocator("#other");
  await second.locator("#request-next").waitFor();
  await second.locator("#request-return").click();
  await second.locator("#return-text").fill("Photo 2 is not clear.");
  await picture("return");
  await second.locator("#return-form button").click();
  await second.locator("#signed").waitFor();
  await picture("returned");
  ok("sent back, and in the author's chat", (await second.locator("#signed-title").textContent()) === "Sent back" && (await page.textContent("#caption")).includes("Dara Sample sent this report back:\n“Photo 2 is not clear.”") && (await page.isHidden("#sign")), await page.textContent("#caption"));
  await page.click("#correct");
  await phone.locator("#returned").waitFor();
  await page.waitForTimeout(500);
  await picture("correct");
  ok("the button opens it with the note", (await phone.locator("#returned").textContent()) === "Dara Sample sent it back: “Photo 2 is not clear.”" && (await phone.locator("#photos li:not(.head)").count()) === 4);
  await phone.locator("#summary").fill("Photo 2 is new.");
  await sendIt();
  await page.waitForSelector("#sign:visible");
  ok("and asks again", (await phone.locator("#sent-note").textContent()).startsWith("Dara Sample got the report"));
}

// Several unfinished reports, and one report from several
async function several() {
  const { page, phone, picture } = await open(computer);
  await phone.locator("#open-drafts").click();
  await phone.locator("#new-draft").click();
  await phone.locator("#form").waitFor();
  await phone.locator("#title").fill("Site visit");
  await phone.locator("#open-drafts").click();
  await phone.locator("#draft-list li").nth(1).waitFor();
  await picture("drafts");
  ok("two unfinished reports", (await phone.locator("#draft-list .name").allTextContents()).join() === "Site visit,Weekly progress");
  await phone.locator("#draft-list .use").nth(1).click();
  await phone.locator("#photos li:not(.head)").nth(3).waitFor();
  await phone.locator("#form").waitFor();
  ok("the first one is back", (await phone.locator("#title").inputValue()) === "Weekly progress" && (await phone.locator("#other-count").textContent()) === "1");
  await phone.locator("#open-history").click();
  await phone.locator("#reports li").nth(2).waitFor();
  await phone.locator("#join").click();
  await phone.locator("#reports .tick-off").nth(0).click();
  await phone.locator("#reports .tick-off").nth(1).click();
  await picture("join");
  ok("two are ticked", (await phone.locator("#join-status").textContent()) === "2 ticked, 3 of 80 photos", await phone.locator("#join-status").textContent());
  await phone.locator("#make-one").click();
  await phone.locator("#form").waitFor();
  await page.waitForTimeout(900);
  await picture("joined");
  ok("one report with a heading for each day", (await phone.locator("#title").inputValue()) === "Weekly report" && (await phone.locator("#photos .head").count()) === 2 && (await phone.locator("#photos li:not(.head)").count()) === 3);
}

// A report in Khmer gets an English copy, a sent one is corrected and taken back, and each project has its own numbers.
async function translating() {
  const { page, phone, picture } = await open(calm, true);
  const message = () => page.textContent("#caption");
  const sendIt = async () => {
    await phone.locator("#submit").click();
    await phone.locator("#sheets img[src]").first().waitFor();
    await phone.locator("#send").click();
    await phone.locator("#done").waitFor();
  };
  const rowOf = (words) => phone.locator("#reports li", { hasText: words }).first();
  await phone.locator("#open-history").click();
  await rowOf("Market Street School").locator("summary").click();
  await picture("english");
  await rowOf("Market Street School").locator(".english").click();
  await phone.locator("#copy-note").waitFor();
  await page.waitForFunction(() => document.querySelector("#caption").textContent.startsWith("Weekly work progress"));
  await page.waitForTimeout(500);
  await picture("copy");
  ok("an English copy", (await message()) === "Weekly work progress\nMarket Street School  |  012" && (await phone.locator("#groups :checked").count()) === 0 && (await phone.locator("#logos .logo").count()) === 1, await message());
  await phone.locator("#groups label").nth(1).click();
  await sendIt();
  ok("which has the same number", (await phone.locator("#sent-note").textContent()).includes("ក្រុមការងារ") && (await phone.locator("#english").isHidden()), await phone.locator("#sent-note").textContent());
  await phone.locator("#edit-report").click();
  await phone.locator("#title").fill("Weekly progress in English");
  await sendIt();
  await picture("replaced");
  ok("a corrected one says so", (await phone.locator("#sent-note").textContent()).includes("It replaces the earlier one.") && (await message()).endsWith("\n\nNew version of this report\nកំណែថ្មីនៃរបាយការណ៍នេះ"), await message());
  await phone.locator("#done-history").click();
  await rowOf("in English").locator("summary").click();
  const isCopy = await rowOf("in English").locator(".copied").isVisible();
  await rowOf("in English").locator(".take-back").click();
  await phone.locator(".ask button", { hasText: "OK" }).click();
  await phone.locator("#history-status", { hasText: "Taken back" }).waitFor();
  await picture("taken-back");
  ok("and is taken back", isCopy && (await message()).endsWith("You took this report back.\nអ្នកបានដករបាយការណ៍នេះមកវិញ។") && !(await rowOf("in English").textContent()).includes("ក្រុមការងារ"), await message());
  await page.click("#back");
  await phone.locator("#again").click();
  await phone.locator("#form").waitFor();
  const numbers = [];
  for (const project of ["Market Street School", "riverside tower", "Harbour Hall"]) {
    await phone.locator("#project").fill(project);
    numbers.push((await phone.locator("#facts .line").textContent()).split("  |  ")[0]);
  }
  ok("each project has its own numbers", numbers.join() === "013,RT-007,001", numbers.join());
}

// The short form
async function brief() {
  const { phone, picture } = await open(computer, true);
  await picture("short");
  ok("the short form", (await phone.locator("#summary").isHidden()) && (await phone.locator("#facts .line").textContent()).startsWith("RT-007  |  ") && (await phone.locator("#more .line").textContent()) === "Landscape, 6 photos per page  |  Plan  |  Summary  |  Signature", await phone.locator("#more .line").textContent());
}

// A report from photos in the chat
async function chatting() {
  const { page, phone, picture } = await open(computer, true);
  await page.locator("#sent img").nth(2).waitFor();
  await page.locator("#photos").scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await picture("chat");
  const captions = () => phone.locator("#photos li:not(.head) textarea").evaluateAll((all) => all.map((box) => box.value));
  await page.locator("#ask button").nth(1).click();
  await phone.locator("#status", { hasText: "AI wrote" }).waitFor();
  await page.waitForTimeout(700);
  await picture("from-chat");
  ok("a report from photos in the chat", (await phone.locator("#project").inputValue()) === "Market Street School" && (await captions()).join() === "Rebar for the slab. Checked, OK,Concrete pillar and orange traffic cone,New water pipe and valve" && (await phone.locator("#other-count").textContent()) === "1", (await captions()).join());
  await page.locator("#ask button").nth(1).click();
  await phone.locator(".ask button", { hasText: /^Add$/ }).click();
  await phone.locator("#photos li:not(.head)").nth(5).waitFor();
  ok("or added to it", (await captions()).length === 6);
}

// Several photos get one caption and one heading.
async function atOnce() {
  const { page, phone, picture } = await open(computer);
  const pdfChanges = changing(page);
  const words = () => phone.locator("#photos > li textarea").evaluateAll((all) => all.map((text) => text.value).join("|"));
  await phone.locator("#select").click();
  await phone.locator("#photos li:not(.head) .tick-off").nth(0).click();
  await phone.locator("#photos li:not(.head) .tick-off").nth(1).click();
  await picture("at-once");
  ok("two photos chosen", (await phone.locator("#several-status").textContent()) === "2 photos chosen", await phone.locator("#several-status").textContent());
  await phone.locator("#several-caption").click();
  await phone.locator("#phrases-text").fill("Before the concrete");
  await pdfChanges(() => phone.locator("#phrases-close").click());
  ok("one caption for both", (await words()) === "Level 2|Before the concrete|Before the concrete|Level 2, east side|Water pipe|New water pipe and valve", await words());
  await phone.locator("#select").click();
  await phone.locator("#photos li:not(.head) .tick-off").nth(1).click();
  await phone.locator("#several-heading").click();
  await phone.locator("#under-text").fill("Columns");
  await pdfChanges(() => phone.locator("#under-form [type=submit]").click());
  ok("and a heading for one of them", (await words()) === "Level 2|Before the concrete|Level 2, east side|Water pipe|New water pipe and valve|Columns|Before the concrete", await words());
}

// The app on a computer, and the list that the owner gets each evening
async function wide() {
  const { page, phone, picture } = await open({ viewport: { width: 1440, height: 900 } });
  await phone.locator("#title").fill("Weekly progress, level 2");
  await page.click("#wide");
  await page.waitForTimeout(500);
  await picture("wide");
  const columns = await phone.locator("#form > *").evaluateAll((parts) => new Set(parts.filter((part) => part.offsetWidth).map((part) => Math.round(part.getBoundingClientRect().left))).size);
  ok("a computer has more columns", columns >= 2 && (await phone.locator("#title").inputValue()) === "Weekly progress, level 2", columns);
  await page.locator("#pdf").evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
  await picture("wide-below");
  await page.click("#sent-reports");
  await phone.locator("#reports li").nth(2).waitFor();
  ok("the list names a project without a report", /No new report since.*\n\d\d\/\d\d\/\d{4}  Old Market Bridge/.test(await page.locator("#list").textContent()));
  ok("the list opens the sent reports", await page.locator("#app").evaluate((e) => e.getBoundingClientRect().top < 100));
  await picture("wide-reports");
  await phone.locator("#history-back").click();
  await phone.locator("#open-members").click();
  await phone.locator("#evening-time").waitFor();
  ok("and comes at six", (await phone.locator("#evening-time").inputValue()) === "18:00" && (await phone.locator("#evening-on").isChecked()));
  await phone.locator("#evening-on").uncheck();
  await phone.locator("#evening-note", { hasText: "The bot does not send it." }).waitFor();
  await picture("wide-members");
  await page.click(".views button:first-child");
  ok("back on the phone", (await page.locator("#frame").evaluate((e) => e.clientWidth)) < 400);
}

// A saved project by its name, and a report that is finished on another device
async function passing() {
  const { page, phone, picture } = await open(computer);
  const pdfChanges = changing(page);
  await phone.locator("#project").fill("mark");
  await phone.locator("#names li").first().waitFor();
  await picture("names");
  await pdfChanges(() => phone.locator("#names li", { hasText: "Market Street School" }).click());
  await phone.locator("#status", { hasText: "Check the name" }).waitFor();
  ok("a tap on the name fills in the project", (await phone.locator("#project").inputValue()) === "Market Street School" && (await phone.locator("#location").inputValue()) === "Market Street");
  ok("nothing in the chat yet", await page.isHidden("#unfinished"));
  await phone.locator("#open-drafts").click();
  await phone.locator("#draft-list .pass").click();
  await phone.locator("#drafts-status", { hasText: "in your chat" }).waitFor();
  await picture("passed");
  ok("the report is in the chat, with its button", (await page.textContent("#which")) === "Unfinished report / របាយការណ៍មិនទាន់រួច\nWeekly progress\nMarket Street School" && (await page.isVisible("#go-on")));
  const count = await phone.locator("#photos .thumb").count();
  await page.click("#go-on");
  const there = page.frameLocator("#other");
  await there.locator("#status", { hasText: "You can go on" }).waitFor();
  await page.waitForTimeout(600);
  await picture("there");
  ok("it is on the other device with everything", (await there.locator("#title").inputValue()) === "Weekly progress" && (await there.locator("#project").inputValue()) === "Market Street School" && (await there.locator("#photos .thumb").count()) === count
    && (await there.locator("#logos .logo").count()) === 1);
  ok("which has the width of a computer", (await page.locator("#other").evaluate((e) => e.clientWidth)) > 700 && (await page.textContent("#whose")) === "The other device");
  await pdfChanges(() => there.locator("#title").fill("Finished on the computer"));
  await there.locator("#submit").click();
  await there.locator("#sheets img[src]").first().waitFor();
  await there.locator("#send").click();
  await there.locator("#done").waitFor();
  await picture("finished-there");
  ok("and is sent from there", (await page.textContent("#caption")).startsWith("Finished on the computer\nMarket Street School"), await page.textContent("#caption"));
  await page.click("#back");
  ok("the phone still has the older one", (await page.isVisible("#frame")) && (await phone.locator("#title").inputValue()) === "Weekly progress");
}

// The lines of a project, the photos in the order of time, and the report of a week
async function collecting() {
  const { page, phone, picture } = await open(computer);
  const pdfChanges = changing(page);
  const lines = () => phone.locator("#own-lines label").evaluateAll((all) => all.map((row) => `${row.querySelector("span").textContent}: ${row.querySelector("textarea").value}`).join("|"));
  ok("the lines of the project", (await lines()) === "Weather: Sunny, 31 °C|Workers: 24|Machines: 1 crane, 2 excavators", await lines());
  await pdfChanges(() => phone.locator("#own-lines textarea").nth(1).fill("30"));
  await phone.locator("#open-projects").click();
  await phone.locator("#project-list .lines").nth(1).click();
  await phone.locator("#line-list button", { hasText: "Visitors" }).click();
  await phone.locator("#line-text").fill("Concrete trucks");
  await phone.locator("#line-text").press("Enter");
  await picture("lines");
  await phone.locator("#line-form .link").click();
  await phone.locator("#project-list li", { hasText: "Visitors, Concrete trucks" }).waitFor();
  await picture("projects");
  await phone.locator("#projects-back").click();
  ok("more of them", (await lines()) === "Weather: Sunny, 31 °C|Workers: 30|Machines: 1 crane, 2 excavators|Visitors: |Concrete trucks: ", await lines());
  const words = () => phone.locator("#photos > li textarea").evaluateAll((all) => all.map((text) => text.value).join("|"));
  await pdfChanges(() => phone.locator("#by-time").click());
  ok("the photos in the order of time", (await words()) === "Level 2||Rebar for the slab. Checked, OK|Level 2, east side|Water pipe|New water pipe and valve" && (await phone.locator("#by-time").isHidden()), await words());
  await picture("by-time");
  await phone.locator("#open-history").click();
  await phone.locator("#reports li").nth(2).waitFor();
  await picture("reports");
  await phone.locator("#weekly").click();
  await phone.locator("#status", { hasText: "2 reports, from" }).waitFor();
  await page.waitForTimeout(700);
  await picture("weekly");
  ok("the report of the week", (await phone.locator("#title").inputValue()) === "Weekly report" && (await phone.locator("#photos li:not(.head)").count()) === 3 && (await phone.locator("#summary").inputValue()).includes("Weather: Rain until 10:00  |  Workers: 18"), await phone.locator("#summary").inputValue());
}

// The numbers of the photos on the plan, which stays with the project
async function placing() {
  const { page, phone, picture } = await open(calm);
  const pdfChanges = changing(page);
  const missing = () => phone.locator("#place-photos b").textContent();
  const tap = async (x, y) => {
    const plan = await phone.locator("#plan-image").boundingBox();
    await page.mouse.click(plan.x + plan.width * x, plan.y + plan.height * y);
  };
  ok("one photo is not on the plan", (await missing()) === "1", await missing());
  await page.locator("#app").evaluate((app) => app.scrollIntoView());
  await phone.locator("#place-photos").click();
  await phone.locator("#plan-image").waitFor();
  await picture("plan");
  await pdfChanges(() => tap(0.34, 0.54));
  await picture("plan-placed");
  ok("a tap puts it there", (await phone.locator(".point").allTextContents()).sort().join() === "1,2,3–4", (await phone.locator(".point").allTextContents()).join());
  await phone.locator("#plan-done").click();
  ok("now all are on it", (await missing()) === "" && (await phone.locator("#plan-note").textContent()) === "4 of 4 photos on the plan");
  await phone.locator("#open-projects").click();
  await phone.locator("#project-list .use").nth(0).click();
  await phone.locator("#form").waitFor();
  const other = await phone.locator("#place-photos").isHidden();
  await phone.locator("#open-projects").click();
  await phone.locator("#project-list .use").nth(1).click();
  await phone.locator("#form").waitFor();
  ok("the plan belongs to its project", other && (await missing()) === "4", await missing());
}

// Without internet a report waits, and goes out by itself later.
async function waiting() {
  const { page, phone, picture } = await open(calm);
  await phone.locator("#submit").click();
  await phone.locator("#sheets img[src]").first().waitFor();
  await page.click("#internet");
  await phone.locator("#send").click();
  await phone.locator("#send", { hasText: "Try again" }).waitFor();
  await picture("offline");
  const note = await phone.locator("#check [role=status]").textContent();
  ok("without internet it waits", note.startsWith("No connection."), note);
  await page.click("#internet");
  await phone.locator("#done").waitFor();
  await picture("online-again");
  ok("and then goes out by itself", (await phone.locator("#sent-note").textContent()).includes("Riverside site team"), await phone.locator("#sent-note").textContent());
}

// Members, Telegram's back button and the location
async function around() {
  const { page, phone, picture } = await open(computer);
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
  const { page, picture } = await open({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, true);
  await picture("phone");
  ok("fits a phone", (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.click("nav a:nth-child(2)");
  await page.waitForTimeout(900);
  await picture("phone-pdf");
}

async function dark() {
  const { picture } = await open({ viewport: { width: 720, height: 800 }, colorScheme: "dark" }, true);
  await picture("dark");
}

// Five at a time: with more of them, the pages wait too long for each other.
const wanted = process.argv.slice(3);
const all = [writing, sending, helping, returning, translating, several, brief, chatting, atOnce, wide, passing, collecting, placing, waiting, around, small, dark]
  .filter(({ name }) => !wanted.length || wanted.includes(name));
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let next = all.shift(); next; next = all.shift()) {
    await next().catch(({ message }) => console.log(`FAIL ${next.name} stopped:`, message.split("\n").slice(0, 3).join(" ")));
  }
}));
await browser.close();
server.close();
