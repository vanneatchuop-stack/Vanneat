// Makes the film of the full guide: everything that the app can do, in Khmer, with a voice.
//
//   node tools/guide/film-guide.mjs <folder>              the whole film
//   node tools/guide/film-guide.mjs <folder> crop draw    only these scenes, to look at them. The finished film stays as it is.
//
// It needs a Mac, because of film.swift. Its words are those of the guide (words.mjs), and the voice says a little more
// (voice/words.json, spoken by voice.py). What the phone shows is the real app with the made-up building site of the
// poster, and a finger that really does each step (record.mjs). Only the chat, the camera and the phone's photos are
// drawn, because they belong to Telegram and to the phone.
import { mkdirSync, readFileSync } from "node:fs";
import signature from "../mockup/signature.js";
import { withPhone } from "../poster/phone.mjs";
import { logo, qrCode } from "../poster/sheet.mjs";
import { sample } from "../samples/sample.mjs";
import { chat, report, says, sends, START, START_BAR, TOP } from "./chat.mjs";
import { CHOICES, placeOf, SPOTS, takePage } from "./pages.mjs";
import { recorder } from "./record.mjs";
import { camera, emptyReport, fill, gallery, lens, makeFilm, photo, SCREEN, spoken, step } from "./reel.mjs";
import { FIRST, icon, inLines, isStep, ROWS, TITLE as HEADING } from "./words.mjs";

const [folder, ...only] = process.argv.slice(2);
const TITLE = "វឌ្ឍនភាពប្រចាំសប្តាហ៍";
const PROJECT = "Riverside Tower";
const BOT = "@PhotoReportbyCVN_Bot";

// The scenes in their order. Each has the words of a picture of the guide, by its name and the mark beside the words.
const SCENES = {
  start: null, // these are not above a picture there
  form: ["form", "២"], projects: ["projects", "folder"], lines: ["projects", "lines"], drafts: ["drafts", "drafts"],
  photos: ["photos", "៣"], chat: ["chat", "chat"], ai: ["ai", "star"], quick: ["ai", "quick"], heading: ["pair", "heading"], pair: ["pair", "pair"],
  plan: ["plan", "plan"], photo: ["photo", "edit"], crop: ["draw", "crop"], draw: ["draw", "arrow"], earlier: ["earlier", "earlier"],
  sort: ["several", "by-time"], several: ["several", "join"], sign: ["sign", "pen"], checker: ["sign", "checker"], paper: ["paper", "paper"],
  groups: ["groups", "៤"], check: ["check", "៥"], offline: ["offline", "offline"], history: ["history", "clock"], week: ["join", "week"], join: ["join", "join"],
  request: ["request", "phone"], return: ["request", "return"], computer: ["computer", "computer"],
};

// ---- Filming. Each function films some scenes, in one app. ----

// What the bot says in the chat
const ASKED = "សំណើរបស់អ្នកត្រូវបានផ្ញើទៅអ្នកគ្រប់គ្រង bot ហើយ។ អ្នកនឹងទទួលបានសារនៅទីនេះ ពេលគេឆ្លើយតប។";
const WELCOME = "ឥឡូវនេះអ្នកអាចបង្កើតរបាយការណ៍រូបថតបានហើយ។ សូមចុចប៊ូតុងដើម្បីចាប់ផ្តើម។";
const WHICH = "រូបថត 3 រួចរាល់ហើយ។ តើរបាយការណ៍សម្រាប់គម្រោងណា?";

const SCAN = lens(`<div style="display: grid; place-content: center; justify-items: center; gap: 26px; height: 470px; background: #4a4e45">
<div style="display: grid; justify-items: center; gap: 12px; width: 246px; padding: 18px 0 24px; background: #c8f423; transform: rotate(-2deg)">
<b style="display: flex; align-items: center; gap: 10px; font-size: 25px">${logo(32)}Photo Report</b>
<div style="position: relative; display: grid; border-radius: 14px; background: #fff">${qrCode("", "width: 186px; height: 186px; stroke: none")}
<svg viewBox="0 0 100 100" style="position: absolute; left: -9px; top: -9px; width: 204px; height: 204px; stroke: #12140f; stroke-width: 2.6"><path d="M2 16V2h14M84 2h14v14M98 84v14H84M16 98H2V84"/></svg></div></div>
<b id="link" style="padding: 0 20px; border-radius: 26px; background: #fff; font-size: 18px; line-height: 50px">${BOT}</b></div>`);

async function starting(film) {
  const hello = sends(`<p style="margin: 0; padding: 8px 18px">/start</p>`);
  const talk = (messages, bar) => film.cover(chat(messages, TOP, bar));
  await film.cover(SCAN);
  await film.scene("start", { hold: 0.9 });
  await film.tap("#link", { act: () => talk(START, START_BAR), how: "up", hold: 0.6 });
  await film.tap("#tap", { act: () => talk(hello + says(ASKED)), hold: 1.7 });
  await talk(hello + says(ASKED) + says(WELCOME));
  await film.look({ hold: 1.4 });
}

async function form(film) {
  const { page } = film;
  await emptyReport(page);
  await film.cover(chat(says(WELCOME), TOP));
  await film.scene("form", { hold: 0.6 });
  await film.tap("#tap", { act: film.cover, how: "up", hold: 0.5 });
  await film.tap("#title", { hold: 0 });
  await film.write("#title", TITLE, { hold: 0.6 });
  await film.scene("projects", { hold: 0.6 });
  await film.tap("#open-projects", { hold: 1 });
  await film.tap(`#project-list li:has-text("${PROJECT}") .use`, { hold: 1.3 });

  await page.locator("#open-projects").click();
  await film.scene("lines", { hold: 0.6 });
  await film.tap(`#project-list li:has-text("${PROJECT}") .lines`, { hold: 0.5 });
  for (const name of ["អាកាសធាតុ", "ចំនួនកម្មករ"]) await film.tap(`#line-list button:has-text("${name}")`, { hold: 0.1 });
  await film.tap("#line-form button[type=submit]", { hold: 0.7 });
  await film.tap("#projects-back", { hold: 0.2 });
  for (const [i, words] of ["មេឃស្រឡះ", "24"].entries()) {
    await film.tap(`#own-lines textarea >> nth=${i}`, { hold: 0 });
    await film.write(`#own-lines textarea >> nth=${i}`, words, { seconds: 0.4, hold: i ? 1 : 0.1 });
  }
}

const hideOwn = (page) => page.addStyleTag({ content: "#open-members { display: none !important; }" }); // only the owner sees it
const isAdded = (page, n) => page.waitForFunction((n) => document.querySelectorAll(".thumb").length === n && !document.querySelector("#submit").disabled, n);
const isChecked = (page) => page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
const top = (page, query, y) => page.locator(query).first().evaluate((e, y) => scrollBy(0, e.getBoundingClientRect().top - y), y);

async function drafts(film) {
  const { page } = film;
  await hideOwn(page);
  await page.locator("#open-drafts").click();
  await page.locator("#new-draft").click();
  await isAdded(page, 0);
  await fill(page, "#project", "Market Street School");
  await fill(page, "#title", "គ្រឹះអគារ");
  await page.setInputFiles("#picker", sample("foundation"));
  await isAdded(page, 1);
  await page.locator("#open-drafts").click();
  await page.locator(`#draft-list li:has-text("${PROJECT}") .use`).click();
  await isAdded(page, 4);
  await page.evaluate(() => scrollTo(0, 0));
  await film.scene("drafts", { hold: 0.7 });
  await film.tap("#open-drafts", { hold: 1.1 });
  await film.tap(`#draft-list li:has-text("Market") .use`, { hold: 1.2 });
}

async function photos(film) {
  const { page } = film;
  await emptyReport(page);
  await top(page, ".photos", 14);
  await film.calm();
  const mine = ["bricks", "foundation", "building"], all = [...mine, "rebar", "concrete-column", "wall", "pipe"].map(photo);
  await film.scene("photos", { hold: 0.6 });
  await film.tap(".camera", { act: () => film.cover(camera(photo("columns"), "50%")), hold: 0.4 });
  await film.tap("#shutter", {
    how: "flash", hold: 0.8,
    async act() {
      await page.setInputFiles("#camera", sample("columns"));
      await isAdded(page, 1);
      await film.cover();
    },
  });
  await film.tap(".add label:nth-child(2)", { act: () => film.cover(gallery(all, [])), how: "up", hold: 0.2 });
  for (const n of [1, 2, 3]) await film.tap(`.one >> nth=${n - 1}`, { act: () => film.cover(gallery(all, [0, 1, 2].slice(0, n))), hold: 0 });
  await film.tap("#choose", {
    how: "down", hold: 1,
    async act() {
      await page.setInputFiles("#picker", mine.map(sample));
      await isAdded(page, 4);
      await film.cover();
    },
  });

  await top(page, ".photos", 14);
  await film.scene("ai", { hold: 0.7 });
  await film.tap("#describe", { hold: 0.1 });
  await film.follow("#status", () => document.querySelector("#describe").hidden, { seconds: 0.9, hold: 1.2 });
  await film.scene("quick", { hold: 0.6 });
  await film.tap("#photos li .quick", { hold: 0.8 });
  await film.tap(`#phrases .phrase button:has-text("ការងាររួចរាល់")`, { hold: 0.5 });
  await film.tap("#phrases-close", { hold: 1 });
  await film.scene("heading", { hold: 0.6 });
  await film.tap("#photos li:not(.head) .title", { hold: 0.2 });
  await film.write("#photos .head textarea", "ជាន់ទី 3", { seconds: 0.5, hold: 1 });
  await top(page, "#photos li:not(.head) >> nth=1", 14);
  await film.scene("pair", { hold: 0.6 });
  await film.tap("#photos li:not(.head) .join >> nth=2", { hold: 1.4 });
}

async function chatting(film) {
  const { page } = film;
  const [a, b, c] = ["columns", "bricks", "building"].map(photo);
  const album = sends(`<div style="display: grid; grid-template: 92px 76px / 1fr 1fr; gap: 3px; width: 232px">${[a, b, c].map((src, i) => `<img alt="" src="${src}" style="width: 100%; height: 100%; object-fit: cover; ${i ? "" : "grid-column: 1 / 3"}">`).join("")}</div>`);
  await emptyReport(page);
  await film.cover(chat(album, TOP));
  await film.scene("chat", { hold: 0.8 });
  await film.cover(chat(album + says(WHICH, [PROJECT, "Market Street School"]), TOP));
  await film.look({ hold: 0.9 });
  await film.tap("#choice", {
    how: "up", hold: 1.4,
    async act() {
      await page.evaluate(() => postMessage({ kind: "chat", project: 1 }, "*"));
      await isAdded(page, 3);
      await film.cover();
    },
  });
}

async function plan(film) {
  const { page } = film;
  await page.locator("#more summary").click();
  await film.calm();
  await top(page, "#plan-row", 250);
  await film.scene("plan", { hold: 0.7 });
  await film.tap("#add-plan", {
    hold: 0.5,
    act: () => film.cover(lens(`<div style="display: grid; place-items: center; height: 470px; background: #8a7a66"><img alt="" src="${photo("plan")}" style="width: 316px; transform: rotate(-3deg); box-shadow: 0 6px 22px rgb(18 20 15 / .45)"></div>`)),
  });
  await film.tap("#shutter", {
    how: "flash", hold: 0.8,
    async act() {
      await page.setInputFiles("#plan-file", sample("plan"));
      await page.locator("#plan[open]").waitFor();
      await film.cover();
    },
  });
  for (const [i, spot] of SPOTS.entries()) {
    const { x, y } = await placeOf(page, spot);
    await film.tap([x, y], { hold: i === SPOTS.length - 1 ? 1.2 : 0.25 });
  }
}

// A photo as the camera takes it when the phone is held the other way
const onItsSide = (page, name) => page.evaluate(async (src) => {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalHeight, height: image.naturalWidth });
  const pen = canvas.getContext("2d");
  pen.translate(0, canvas.height);
  pen.rotate(-Math.PI / 2);
  pen.drawImage(image, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
}, photo(name)).then((data) => ({ name: `${name}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") }));

async function onePhoto(film) {
  const { page } = film;
  await emptyReport(page);
  await fill(page, "#project", "Market Street School");
  await page.setInputFiles("#picker", await onItsSide(page, "bricks"));
  await isAdded(page, 1);
  await page.setInputFiles("#picker", sample("building"));
  await isAdded(page, 2);
  for (const [i, words] of ["រៀបឥដ្ឋ", "តួអគារ"].entries()) await fill(page, `#photos textarea >> nth=${i}`, words);
  await top(page, ".photos", 14);
  await film.scene("photo", { hold: 0.7 });
  await film.tap("#photos .thumb", { hold: 1.2 });

  await film.scene("crop", { hold: 0.5 });
  await film.tap("#crop-open", { hold: 0.5 });
  await film.tap("#turn-right", { hold: 0.6 });
  const frame = await page.locator("#crop-frame .edge").boundingBox();
  const corner = [frame.x + frame.width, frame.y + frame.height];
  await film.draw([[corner, [corner[0] - 60, corner[1] - 45]]], { seconds: 0.7, hold: 0.4 });
  await film.tap("#crop-done", { hold: 0.9 });

  await film.scene("draw", { hold: 0.4 });
  await film.tap("#draw-open", { hold: 0.3 });
  await film.tap("#draw .blue", { hold: 0.1 });
  const board = await page.locator("#draw-photo").boundingBox();
  const at = (x, y) => [board.x + board.width * x, board.y + board.height * y];
  await film.draw([[at(0.3, 0.8), at(0.3, 0.32)]], { seconds: 0.6, hold: 0.3 });
  await film.tap("#draw-text", { hold: 0.2 });
  await film.write("#words-text", "1.5 m", { seconds: 0.4, hold: 0.2 });
  await film.tap("#words-form button", { hold: 0.4 });
  await film.tap("#draw-done", { hold: 1 });

  await page.locator("#next").click();
  await film.scene("earlier", { hold: 0.6 });
  await film.tap("#earlier-open", { hold: 0.8 });
  await film.tap("#earlier-reports li:nth-child(2) .use", { until: () => page.locator("#earlier-photos button").nth(1).waitFor(), hold: 0.7 });
  await film.tap("#earlier-photos button", { hold: 1.3 });
}

// Without the headings, the photos of the sample report are not in the order in which they were taken.
async function sorting(film) {
  const { page } = film;
  while (await page.locator("#photos .drop").count()) await page.locator("#photos .drop").first().click();
  await fill(page, "#photos textarea >> nth=0", "សសរ"); // so that it no longer says that a heading is gone
  await top(page, ".photos", 14);
  await film.scene("sort", { hold: 0.8 });
  await film.tap("#by-time", { hold: 1.6 });
}

async function several(film) {
  const { page } = film;
  await emptyReport(page);
  await page.setInputFiles("#picker", ["rebar", "concrete-column", "wall", "pipe"].map(sample));
  await isAdded(page, 4);
  await top(page, ".photos", 14);
  await film.scene("several", { hold: 0.6 });
  await film.tap("#select", { hold: 0.3 });
  for (const i of [0, 1, 2]) await film.tap(`#photos .tick-off >> nth=${i}`, { hold: 0.05 });
  await film.tap("#several-caption", { hold: 0.6 });
  await film.tap(`#phrases .phrase button:has-text("កំពុងអនុវត្ត")`, { hold: 0.4 });
  await film.tap("#phrases-close", { hold: 1.2 });
}

// The strokes of the made-up signature, on this part of the screen
const strokesOn = ({ x, y, width, height }) => signature.map((stroke) => Array.from({ length: stroke.length / 2 }, (_, i) => [x + (stroke[i * 2] / 1000) * width, y + (stroke[i * 2 + 1] / 600) * height]));

async function signing(film) {
  const { page } = film;
  await page.locator("#more summary").click();
  await page.locator("[data-signer=author]").click(); // the sample is signed already
  await page.locator("#pad-clear").click();
  await page.locator("#pad-done").click();
  await page.locator("#groups input:checked").first().click();
  await page.evaluate(() => document.activeElement.blur());

  // These two come first, because the app only offers other people as long as nobody has to check the report.
  await film.calm();
  await top(page, "#send-to", 60);
  await film.scene("groups", { hold: 0.7 });
  await film.tap("#groups input", { hold: 0.5 });
  await film.tap("#other", { hold: 1.2 });

  await top(page, "#more", 14);
  await film.scene("paper", { hold: 0.6 });
  await film.tap("#paper label:nth-child(2)", { hold: 0.35 });
  await film.tap("#per-page label:last-child", { hold: 0.35 });
  await film.tap("#cover", { hold: 1.2 });

  await top(page, "#signatures", 250);
  await film.scene("sign", { hold: 0.6 });
  await film.tap("[data-signer=author]", { hold: 0.3 });
  await film.draw(strokesOn(await page.locator("#pad-ink").boundingBox()), { seconds: 1.4, hold: 0.3 });
  await film.tap("#pad-done", { hold: 1.1 });

  await film.scene("checker", { hold: 0.6 });
  await film.tap("#ask-checker", { hold: 0.9 });
  await film.tap("#team-list li:nth-child(2) .use", { hold: 1.4 });
}

// Until it is sent, and then the list of the sent reports
const isDone = () => !document.querySelector("#done").hidden;
async function sending(film) {
  const { page } = film;
  await hideOwn(page);
  await top(page, ".photos", 14);
  await film.scene("check", { hold: 0.6 });
  await film.tap("#submit", { until: () => isChecked(page), hold: 0.4 });
  await film.scroll("#sheets button:last-child", 60, { seconds: 1 });
  await film.slowly();
  await film.tap("#send", { hold: 0 });
  await film.follow("#send", isDone, { seconds: 0.7, hold: 1.2 });

  await film.scene("history", { hold: 0.5 });
  await film.tap("#done-history", { until: () => page.locator("#reports li").nth(2).waitFor(), hold: 0.9 });
  await film.tap("#reports li:nth-child(2) summary", { hold: 1.4 });

  await page.locator("#reports li:nth-child(2) summary").click();
  await film.scene("join", { hold: 0.5 });
  await film.tap("#join", { hold: 0.4 });
  await film.scroll("#reports li:nth-child(2)", 60, { seconds: 0.6, hold: 0.2 });
  for (const i of [1, 2]) await film.tap(`#reports .tick-off >> nth=${i}`, { hold: 0.1 });
  await film.tap("#make-one", {
    hold: 1.5,
    async until() {
      await isJoined(page);
      await top(page, ".photos", 14);
    },
  });
}

// Two of the photos in the reports that become one are before and after only in the sample report.
async function isJoined(page) {
  await isAdded(page, 3);
  await page.locator("#photos .join").first().click();
}

async function weekly(film) {
  const { page } = film;
  await hideOwn(page);
  await page.addStyleTag({ content: "#other-count { display: none !important; }" }); // the sample report, which waits meanwhile
  await page.locator("#open-history").click();
  await page.locator("#reports li").nth(1).waitFor();
  await film.scene("week", { hold: 0.8 });
  await film.tap("#weekly", { until: () => isAdded(page, 3), hold: 1.2 });
  await isJoined(page);
  await film.scroll(".photos", 14, { seconds: 0.7, hold: 1.2 });
}

async function offline(film) {
  const { page } = film;
  // Switches the internet on or off, with a sign at the top of the phone
  const internet = (isOn) => page.evaluate(([isOn, html]) => {
    postMessage({ kind: "internet", isOn }, "*");
    document.querySelector("#signal")?.remove();
    document.querySelector("#check").insertAdjacentHTML("beforeend", `<div id="signal" style="position: fixed; left: 154px; top: 9px; z-index: 99; display: grid; place-items: center; width: 52px; height: 52px; border: 3px solid #12140f; border-radius: 50%; background: ${isOn ? "#c8f423" : "#fff"}">${html}</div>`);
  }, [isOn, isOn ? icon("offline", 30).replace("M4 3l16 18", "") : icon("offline", 30)]);
  await page.locator("#submit").click();
  await isChecked(page);
  await internet(false);
  await film.scene("offline", { hold: 0.8 });
  await film.tap("#send", { until: () => page.waitForFunction(() => document.querySelector("#send").textContent.includes("ម្តងទៀត")), hold: 1.5 });
  await film.slowly();
  await internet(true);
  await film.look({ hold: 0.3 });
  await film.follow("#send", isDone, { seconds: 0.8, hold: 1.2 });
}

// The person who checks the report, on their own phone
async function checking(film) {
  const { page } = film;
  await page.evaluate(() => addEventListener("message", (e) => { if (e.data?.kind === "asked") window.asked = e.data; }));
  await page.locator("#more summary").click();
  await page.locator("#ask-checker").click();
  await page.locator("#team-list .use").nth(1).click();
  const name = await page.locator("#file-name").textContent();
  await page.locator("#submit").click();
  await isChecked(page);
  await page.locator("#send").click();
  await page.locator("#done").waitFor();
  // Their phone, on top of this one
  const theirs = async () => {
    await page.evaluate(() => {
      document.querySelector("iframe")?.remove();
      const phone = Object.assign(document.createElement("iframe"), { src: `phone.html?km#${new URLSearchParams({ check: asked.details.id, name: asked.name })}` });
      phone.style.cssText = "position: fixed; inset: 0; z-index: 9; width: 100%; height: 100%; border: 0";
      addEventListener("message", ({ source, data }) => { if (source === phone.contentWindow && data?.kind === "request?") source.postMessage({ ...asked, details: { ...asked.details, from: asked.details.author }, kind: "request" }, "*"); });
      document.body.append(phone);
    });
    const view = page.frameLocator("iframe");
    await view.locator("#request-next").waitFor();
    await page.waitForTimeout(800);
    return view;
  };

  let view = await theirs();
  await film.cover(chat(report(name, [TITLE, `${PROJECT}  |  001`]) + says("សុខា សុំឱ្យអ្នកពិនិត្យ និងចុះហត្ថលេខាលើរបាយការណ៍នេះ។", ["ពិនិត្យ និងចុះហត្ថលេខា"]), TOP));
  await film.scene("request", { hold: 1 });
  await film.tap("#choice", { act: film.cover, how: "up", hold: 0.8 });
  await film.tap("#request-next", { view, hold: 0.2 });
  await film.draw(strokesOn(await view.locator("#pad-ink").boundingBox()), { seconds: 1.1, hold: 0.2 });
  await film.tap("#pad-done", { view, hold: 0.7 });
  await film.tap("#request-next", { view, until: () => view.locator("#signed").waitFor(), hold: 1.2 });

  view = await theirs();
  await film.scene("return", { hold: 0.7 });
  await film.tap("#request-return", { view, hold: 0.3 });
  await film.write("#return-text", "រូបថតទី២ ត្រូវពិនិត្យម្តងទៀត", { view, seconds: 0.9, hold: 0.5 });
  await film.tap("#return-form button", { view, until: () => view.locator("#signed").waitFor(), hold: 1.3 });
}

const FILMING = [
  [["start"], starting], [["form", "projects", "lines"], form], [["drafts"], drafts], [["photos", "ai", "quick", "heading", "pair"], photos], [["chat"], chatting],
  [["plan"], plan], [["photo", "crop", "draw", "earlier"], onePhoto], [["sort"], sorting], [["several"], several], [["sign", "checker", "paper", "groups"], signing],
  [["check", "history", "join"], sending], [["week"], weekly], [["offline"], offline], [["request", "return"], checking],
];

// ---- Putting it together ----

// Seconds, at least: everything stays until the voice has said its words.
const OPENING = 1.7, COMPUTER = 2.6, FIRST_PAGE = 2.4, PAGE = 1.1, ENDING = 3.4;
const [BEFORE, AFTER] = [0.3, 0.35]; // the silence around these words
const RESULTS = [["report", "របាយការណ៍ <span>PDF</span>"], ...CHOICES];

const CSS = `#title { flex-direction: column; justify-content: center; align-items: flex-start; gap: 0; }
#title div { display: flex; align-items: center; gap: 16px; font-size: 42px; letter-spacing: -.02em; }
#title h1 { font-size: 128px; line-height: 1.32; }
.icon { background: #fff; }
.over { position: absolute; left: 0; bottom: 0; width: 720px; }
#computer-stage { height: 960px; background: #c8f423; }
#computer-stage div { width: 640px; height: 400px; margin: 120px auto 0; border: 12px solid #12140f; border-radius: 24px; box-sizing: border-box; overflow: hidden; background: #e9ebe5; }
#computer-stage img { display: block; width: 616px; height: 385px; }
#computer-stage i { display: block; width: 130px; height: 74px; margin: 0 auto; background: #12140f; }
#computer-stage b { display: block; width: 280px; height: 16px; margin: 0 auto; border-radius: 8px; background: #12140f; }
#results, #last { height: 1280px; }
#results { background: #12140f; color: #fff; }
.result p { position: absolute; left: 80px; top: 62px; font-size: 78px; line-height: 1.6; }
.result span { margin-left: 8px; padding: 0 22px; border-radius: 24px; background: #c8f423; color: #12140f; font-size: 56px; }
.result img { position: absolute; left: 73px; top: 262px; width: 560px; height: 792px; box-shadow: 14px 14px 0 #c8f423; }
.result .across { top: 392px; height: 396px; }
#last { background: #c8f423; text-align: center; }
#last div { display: flex; align-items: center; justify-content: center; gap: 26px; margin-top: 120px; font-size: 72px; letter-spacing: -.02em; }
#last svg[role] { display: block; width: 500px; height: 500px; margin: 70px auto 54px; border-radius: 44px; background: #fff; }
#last p { font-size: 58px; } #last small { display: block; font-size: 40px; font-weight: 500; }
`;

mkdirSync(folder, { recursive: true });
await withPhone(async (open, browser) => {
  const scenes = {};
  const wanted = Object.keys(SCENES).filter((name) => !only.length || only.includes(name));
  const isWhole = wanted.length === Object.keys(SCENES).length;
  let failed = false;
  await Promise.all([
    ...FILMING.filter(([names]) => names.some((name) => wanted.includes(name))).map(async ([names, use]) => {
      const film = recorder(await open("km", SCREEN), folder, scenes);
      await use(film).catch(async (err) => {
        failed = true;
        await film.page.screenshot({ path: `${folder}/stopped-${names[0]}.png` });
        console.log("FAIL", names[0], err.message.slice(0, 400));
      });
    }),
    ...(isWhole ? RESULTS.map(([name]) => takePage(open, name, folder)) : []),
    wanted.includes("computer") && (async () => {
      const page = await open("km", { width: 1280, height: 800, scale: 1 });
      await hideOwn(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${folder}/computer.png` });
      scenes.computer = { shots: [], path: [], clips: {}, length: COMPUTER };
    })(),
  ]);

  // One scene after the other
  const turns = [[0, "title"]], screens = [], path = [], clips = {}, starts = {}, sounds = [];
  let now = 0;
  const speak = (name, atLeast) => {
    const { file, seconds } = spoken(name);
    sounds.push([now + BEFORE, file]);
    now += Math.max(atLeast, BEFORE + seconds + AFTER);
  };
  speak("title", OPENING);
  for (const name of wanted) {
    const { length, ...scene } = scenes[name];
    starts[name] = now;
    turns.push([now, name]);
    screens.push(...scene.shots.map((shot) => ({ ...shot, from: now + shot.from })));
    path.push(...scene.path.map((place) => ({ ...place, at: now + place.at })));
    Object.assign(clips, scene.clips);
    speak(name, length);
  }
  screens[0].from = 0;
  path.unshift({ at: 0, to: [250, 520] });

  // Each numbered step has a bar, as long as its scenes.
  const words = (name) => {
    if (name === "start") return ["១", FIRST];
    const [cell, mark] = SCENES[name];
    const [, text] = ROWS.flatMap(({ cells }) => cells).find((one) => one.name === cell).words.find(([one]) => one === mark);
    return [mark, inLines(text)];
  };
  const steps = wanted.filter((name) => isStep(words(name)[0]));
  const bars = steps.map((name, i) => [starts[name], starts[steps[i + 1]] ?? now]).map(([from, to]) => [from, to, +(to - from).toFixed(2)]);

  const stages = [], results = [];
  if (starts.computer) stages.push([starts.computer + 0.1, "computer-stage"]);
  if (isWhole) {
    stages.push([now, "results"]);
    for (const [i, [name]] of RESULTS.entries()) {
      results.push([now, `result-${name}`]);
      speak(`page-${name}`, i ? PAGE : FIRST_PAGE);
    }
    stages.push([now, "last"]);
    speak("last", ENDING);
  }
  const page = (name) => `data:image/jpeg;base64,${readFileSync(`${folder}/page-${name}.jpg`).toString("base64")}`;
  await makeFilm(browser, {
    folder, length: now, title: "Photo Report, the full guide, Khmer", css: CSS, turns: [turns, results], bars, screens, clips, path, stages, sounds,
    seen: [[-1, starts.computer ?? now + 1]],
    words: `<div class="head" id="title"><div>${logo(52)}Photo Report</div><h1>${HEADING}</h1></div>
${wanted.map((name) => { const [mark, text] = words(name); return step(name, isStep(mark) ? mark : icon(mark, 84), text); }).join("\n")}`,
    over: `${starts.computer ? `<div class="over" id="computer-stage"><div><img alt="" src="computer.png"></div><i></i><b></b></div>` : ""}
${isWhole ? `<div class="over" id="results">${RESULTS.map(([name, text]) => `<div class="result" id="result-${name}"><p>${text}</p><img alt="" src="${page(name)}"${name === "landscape" ? ' class="across"' : ""}></div>`).join("")}</div>
<div class="over" id="last"><div>${logo(104)}Photo Report</div>${qrCode("", "")}<p>ស្កេន ចុច Start<small>${BOT}</small></p></div>` : ""}`,
    ...(isWhole && !failed && { copies: ["../../guide/photo-report-guide-film-khmer.mp4"], forBot: "../../app/public/guide/film-guide" }),
  });
  console.log(wanted.map((name) => `${name} ${starts[name].toFixed(1)}`).join(", "), `, end ${now.toFixed(1)}`);
});
