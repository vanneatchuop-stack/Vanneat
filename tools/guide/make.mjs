// Makes the full guide in Khmer, two pages like an open book: every screen of the app, cropped, on the left, and on the
// right what the finished report looks like (pages.mjs). One picture, for A3 paper across.
//
//   node tools/guide/make.mjs <folder>
//
// The bot sends the same pages as pictures, app/public/guide/guide.jpg and report.jpg.
//
// It takes its pictures from the real app, with the made-up report of the poster. They go to <folder>.
// <folder>/canvas/project gets the same page for the design canvas on claude.ai. There the pictures
// are loaded from the addresses in tools/poster/urls.json, so upload new ones first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withPhone } from "../poster/phone.mjs";
import { canvasPage, finger, logo, printBook, qrCode, saveForChat, spread } from "../poster/sheet.mjs";
import { PAGES, placeOf, placePhotos, reportPage, SPOTS, takePage } from "./pages.mjs";
import { FIRST, icon, inOneLine, isStep, ROWS, TITLE as HEADING } from "./words.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const folder = process.argv[2];
const TITLE = "Photo Report guide, Khmer";
const PHONE = 390, NEAR = 350; // The app is this wide in the pictures. NEAR makes it as large on A4 paper as on a real phone.
const WIDTH = 224, EDGE = 3, GAP = 12, LEFT = 40; // of the pictures on the page

async function report({ page, from, tall, shoot }) {
  await tall(800, 365);
  await shoot("form", from(".pages", 6), "#title", 0.93);
  await tall(800);
  await page.locator("#open-projects").click();
  await page.locator("#project-list li").nth(1).waitFor();
  await shoot("projects", from("#save-project", 3), "#project-list li:nth-child(1)", 0.62);
  await page.locator("#projects-back").click();
  await page.locator("#open-drafts").click();
  await page.locator("#new-draft").click();
  await page.locator("#project").fill("Market Street School");
  await page.locator("#title").fill("គ្រឹះអគារ");
  await page.setInputFiles("#picker", fileURLToPath(new URL("../poster/site/foundation.jpg", import.meta.url)));
  await page.locator(".thumb").waitFor();
  await page.locator("#open-drafts").click();
  await page.locator("#draft-list li").nth(1).waitFor();
  await shoot("drafts", from("#draft-list", 6), "#draft-list li:nth-child(2)", 0.62);
}

// Photos in the chat, and what the bot answers. This one is drawn here, because the chat belongs to Telegram.
async function chat({ page, tall, shoot }) {
  const thumbs = ["columns", "bricks", "building"].map((name) => readFileSync(new URL(`../poster/site/${name}.jpg`, import.meta.url)).toString("base64"));
  await tall(800);
  await page.evaluate((thumbs) => {
    document.body.innerHTML = `<div id="talk" style="display: grid; gap: 8px; padding: 9px 14px">
      <div style="justify-self: end; display: flex; gap: 3px; border-radius: 16px 16px 4px 16px; overflow: hidden">${thumbs.map((data) => `<img alt="" src="data:image/jpeg;base64,${data}" style="width: 66px; height: 52px; object-fit: cover">`).join("")}</div>
      <div style="justify-self: start; width: 330px; padding: 9px 12px 12px; border-radius: 16px 16px 16px 4px; background: #fff">
        <p style="margin: 0 0 8px; font-size: 15px; font-weight: 600">រូបថត 3 រួចរាល់ហើយ។ គម្រោងណា?</p>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px">${["Riverside Tower", "Market Street"].map((name) => `<b class="answer" style="display: grid; place-items: center; height: 40px; border-radius: 12px; background: #12140f; color: #c8f423; font-size: 15px">${name}</b>`).join("")}</div>
      </div></div>`;
  }, thumbs);
  await shoot("chat", () => 0, ".answer:first-child", 0.93);
}

async function photos({ page, topOf, from, scrollTo, tall, shoot }) {
  await tall(800, NEAR);
  await scrollTo("#add", 200);
  await shoot("photos", async (height) => (await topOf("#add")) + 72 - height, ".camera");
  await tall(800);
  await scrollTo("#photos .head >> nth=1", 100);
  await shoot("pair", from("#photos .head >> nth=1", 1));
  await page.locator("#photos .drop").first().click(); // without the first heading, the first photo is right below the star
  await page.locator("#photos li:not(.head) textarea").first().fill("");
  await page.locator("h2").first().click();
  await scrollTo("#describe", 100);
  await shoot("ai", from("#describe", 6), "#describe");
}

async function onePhoto({ page, topOf, from, tall, shoot }) {
  await tall(800, NEAR);
  await page.locator("#photos .thumb").nth(1).click(); // the one with an arrow and a text
  await shoot("photo", async (height) => (await topOf(".photo-tools")) + 62 - height, "#draw-open");
  await page.locator("#draw-open").click();
  await tall(300, 410);
  await shoot("draw", (height) => 300 - height);
  await page.locator("#draw-done").click();
  await tall(800);
  await page.locator("#earlier-open").click();
  await page.locator("#earlier-reports .use").nth(1).click();
  await page.locator("#earlier-photos button").nth(1).waitFor();
  await shoot("earlier", from("#earlier-photos", -8), "#earlier-photos button:first-child", 0.7);
}

// The second photo still has to be put on the plan.
async function plan({ page, tall, shoot }) {
  await tall(560, NEAR);
  await placePhotos(page, [SPOTS[0], undefined, SPOTS[2]]);
  await page.locator("#plan-photos label").nth(1).click();
  const board = await page.locator("#plan-board").boundingBox();
  await shoot("plan", (height) => board.y + (board.height - height) / 2, await placeOf(page, SPOTS[1]), 1);
}

// Two photos are ticked, and the buttons change both.
async function severalPhotos({ page, tall, shoot }) {
  await tall(340);
  await page.locator("#select").click();
  for (const i of [0, 1]) await page.locator("#photos li:not(.head) .tick-off").nth(i).click();
  await page.evaluate(() => { // the tick of the second one right above the buttons
    const [box, bar] = [document.querySelectorAll("#photos li:not(.head) .tick-off input")[1], document.querySelector("#several")].map((e) => e.getBoundingClientRect());
    scrollBy(0, box.bottom + 10 - bar.top);
  });
  await shoot("several", (height) => 340 - height, "#several-caption");
}

async function withoutInternet({ page, tall, shoot }) {
  await page.locator("#submit").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
  await page.evaluate(() => postMessage({ kind: "internet", isOn: false }, "*"));
  await page.locator("#send").click();
  await page.waitForFunction(() => document.querySelector("#send").textContent.includes("ម្តងទៀត"));
  await tall(340);
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("offline", (height) => 340 - height);
}

const onComputer = ({ shoot }) => shoot("computer", () => 0);

async function signatures({ page, from, scrollTo, tall, shoot }) {
  await page.locator("#more summary").click();
  await tall(800, 430); // so that the paper and the numbers stand beside each other
  await scrollTo("#more", 100);
  await shoot("paper", from("#more", 0), "#per-page label:last-child");
  await tall(800);
  await scrollTo("#checked-by", 100);
  await shoot("sign", from("#checked-by", -6), "#ask-checker");
  await tall(800, NEAR);
  await scrollTo("#send-to", 100);
  await shoot("groups", from("#send-to", -36), "#groups input");
}

// With someone who signs on their own phone.
async function sending({ page, topOf, from, tall, shoot }) {
  await page.evaluate(() => addEventListener("message", (e) => { if (e.data?.kind === "asked") window.asked = e.data; }));
  await page.locator("#more summary").click();
  await page.locator("#ask-checker").click();
  await page.locator("#team-list .use").nth(1).click();
  await page.locator("#submit").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
  await tall(280, NEAR); // the first page begins right above the button then
  await page.evaluate(() => scrollTo(0, 0));
  await shoot("check", (height) => 280 - height, "#send", 0.72);
  await tall(800, 430); // so that all six buttons are in the picture
  await page.locator("#send").click();
  await page.locator("#done").waitFor();
  await page.locator("#done-history").click();
  await page.locator("#reports li").nth(2).waitFor();
  await page.locator("#reports summary").nth(1).click();
  const lastButton = await page.locator("#reports li:nth-child(2) details button:visible").last().boundingBox();
  await shoot("history", (height) => lastButton.y + lastButton.height + 6 - height, "#reports li:nth-child(2) .edit", 0.7);
  await page.locator("#join").click();
  await page.locator("#reports .tick-off").nth(1).click();
  await page.locator("#reports .tick-off").nth(2).click();
  await tall(500, 430);
  await page.evaluate(() => { // a ticked one right above the button
    const [report, bar] = [document.querySelectorAll("#reports li")[1], document.querySelector("#make-one").closest(".bar")].map((e) => e.getBoundingClientRect());
    scrollBy(0, report.bottom + 8 - bar.top);
  });
  await shoot("join", (height) => 500 - height, "#make-one", 0.78);
  await tall(800);

  // Their phone, on top of this one
  await page.evaluate(() => {
    const phone = Object.assign(document.createElement("iframe"), { src: `phone.html?km#${new URLSearchParams({ check: asked.details.id, name: asked.name })}` });
    phone.style.cssText = "position: fixed; inset: 0; z-index: 9; width: 100%; height: 100%; border: 0";
    addEventListener("message", ({ source, data }) => { if (source === phone.contentWindow && data?.kind === "request?") source.postMessage({ ...asked, details: { ...asked.details, from: asked.details.author }, kind: "request" }, "*"); });
    document.body.append(phone);
  });
  const checker = page.frameLocator("iframe");
  await checker.locator("#request-next").waitFor();
  await page.waitForTimeout(800);
  await checker.locator("#request-sheets").evaluate((e) => scrollTo(0, e.getBoundingClientRect().bottom + scrollY - innerHeight + 100)); // down to the signatures
  await shoot("request", (height) => 800 - height, "#request-next", 0.78, checker);
}

await withPhone(async (open, browser) => {
  mkdirSync(`${folder}/canvas/project`, { recursive: true });
  const taps = {}; // where the finger points in each picture, in parts of its width and height

  // Opens the app and takes some of the pictures. tools has what they need.
  async function pictures(take, size) {
    const page = await open("km", size);
    page.setDefaultTimeout(5000);
    const tall = (height, width = PHONE) => page.setViewportSize({ width, height });
    if (!size) await tall(800);
    await page.evaluate(() => { document.getElementById("open-members").hidden = true; }); // only the owner sees it
    const topOf = async (selector, view = page) => (await view.locator(selector).boundingBox()).y;
    await take({
      page, topOf, tall,
      from: (selector, more = 8) => async () => (await topOf(selector)) - more,
      scrollTo: (selector, y) => page.locator(selector).evaluate((e, to) => scrollBy(0, e.getBoundingClientRect().top - to), y),
      // Takes a picture from top(height) down. The finger is on the element or the box tap: this far across it, or
      // else beside its middle, so that its icon stays visible.
      async shoot(name, top, tap, across, view = page) {
        await page.waitForTimeout(450);
        const { width } = page.viewportSize();
        const height = (ROWS.find((row) => row.cells.some((cell) => cell.name === name)).height * width) / WIDTH;
        const y = await top(height);
        if (tap) {
          const box = tap.width === undefined ? await view.locator(tap).boundingBox() : tap;
          const [x, down] = across ? [box.width * across, 4] : [box.width / 2 + 13, 13];
          taps[name] = [(box.x + x) / width, (box.y + box.height / 2 + down - y) / height];
        }
        await page.screenshot({ path: `${folder}/guide-${name}.png`, clip: { x: 0, y, width, height } });
      },
    });
  }

  await Promise.all([
    pictures(report), pictures(chat), pictures(photos), pictures(onePhoto), pictures(plan), pictures(signatures), pictures(sending),
    pictures(severalPhotos), pictures(withoutInternet), pictures(onComputer, { width: 1280, height: 800, scale: 2 }), ...Object.keys(PAGES).map((name) => takePage(open, name, folder)),
  ]);

  const button = (name) => `<span style="flex: none; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: #ffffff">${icon(name, 16)}</span>`;
  const step = (number, size = 24) => `<span style="flex: none; display: flex; align-items: center; justify-content: center; width: ${size}px; height: ${size}px; border-radius: 50%; background: #12140f; color: #c8f423; font-size: ${size * 0.62}px; line-height: 1; font-weight: 700">${number}</span>`;
  const label = ([mark, words]) => `<div style="display: flex; align-items: center; gap: 7px">${isStep(mark) ? step(mark) : button(mark)}<p style="margin: 0; font-size: 16px; line-height: 1.5; font-weight: ${isStep(mark) ? 700 : 500}; white-space: nowrap">${inOneLine(words)}</p></div>`;
  const design = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Google Sans', 'Noto Sans Khmer', Arial, sans-serif">
<div style="position: absolute; left: ${LEFT}px; top: 20px; width: 300px">
<div style="display: flex; align-items: center; gap: 10px">
${logo(30)}
<p style="margin: 0; font-size: 25px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
</div>
<h1 style="margin: 0; font-size: 66px; line-height: 1.26; font-weight: 700; white-space: nowrap">${HEADING}</h1>
</div>
<div style="position: absolute; left: 384px; top: 28px; width: 224px; display: flex; flex-direction: column; gap: 8px">
<div style="display: flex; gap: 10px">
${step("១", 34)}
<h2 style="margin: -2px 0 0; font-size: 20px; line-height: 1.6; font-weight: 700">${FIRST}</h2>
</div>
<a href="https://t.me/PhotoReportbyCVN_Bot" style="margin-left: 44px; font-size: 14px; line-height: 1.4; font-weight: 500; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
<div style="position: absolute; right: ${LEFT}px; top: 0; width: 130px; height: 130px; display: flex; align-items: flex-end; justify-content: center; background: #ffffff; border-radius: 0 0 18px 18px">
${qrCode("កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram", "width: 130px; height: 130px")}
</div>
<div style="position: absolute; left: ${LEFT}px; top: 133px; width: ${(WIDTH + EDGE * 2) * 3 + GAP * 2}px; display: flex; flex-direction: column; gap: 6px">
${ROWS.map(({ height, cells }) => `<div style="display: flex; gap: ${GAP}px">
${cells.map((cell) => `<div style="flex: none; width: ${WIDTH + EDGE * 2}px; display: flex; flex-direction: column; gap: 2px">
<div style="display: flex; gap: 8px">${cell.words.map(label).join("")}</div>
<div style="position: relative; height: ${height}px; padding: ${EDGE}px; background: #12140f; border-radius: 16px">
<img src="${src(`guide-${cell.name}`)}" alt="${cell.words.map(([, words]) => inOneLine(words)).join(" ")}" style="display: block; width: ${WIDTH}px; height: ${height}px; border-radius: 13px">
${taps[cell.name] ? finger(taps[cell.name][0] * WIDTH + EDGE, taps[cell.name][1] * height + EDGE, 30) : ""}
</div>
</div>`).join("\n")}
</div>`).join("\n")}
</div>
</div>`;

  const urls = JSON.parse(read("../poster/urls.json"));
  const online = (name) => urls[name];
  writeFileSync(`${folder}/canvas/project/Guide.dc.html`, canvasPage("km", TITLE, spread(design(online), reportPage(online)), 1588));
  const file = (type, ending) => (name) => `data:image/${type};base64,${readFileSync(`${folder}/${name}.${ending}`).toString("base64")}`;
  await printBook(browser, { language: "km", title: TITLE, file: "guide/photo-report-guide-khmer", folder, left: design(file("png", "png")), right: reportPage(file("jpeg", "jpg")) });

  const site = fileURLToPath(new URL("../../app/public/guide/", import.meta.url));
  await Promise.all([["page-1", "guide"], ["page-2", "report"]].map(([page, name]) => saveForChat(browser, `${folder}/${page}.png`, `${site}${name}.jpg`)));
});
