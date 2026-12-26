// Makes the guide: every screen of the app, cropped, on one page in Khmer, for A4 and for A3 paper.
//
//   node guide/source/make.mjs <folder>
//
// The bot sends the same page as a picture, public/guide.jpg.
//
// It takes its pictures from the real app, with the made-up report of the posters. They go to <folder>.
// <folder>/canvas/project gets the same page for the design canvas on claude.ai. There the pictures
// are loaded from the addresses in poster/source/urls.json, so upload new ones first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withPhone } from "../../poster/source/phone.mjs";
import { canvasPage, logo, print, qrCode } from "../../poster/source/sheet.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const folder = process.argv[2];
const TITLE = "Photo Report guide, Khmer";
const PHONE = 390, NEAR = 350; // The app is this wide in the pictures. NEAR makes it as large on A4 paper as on a real phone.
const WIDTH = 224, EDGE = 3, GAP = 12, LEFT = 40; // of the pictures on the page

// The pictures, row by row, with their height on the page. The words above a picture start with the
// number of the step, or with the icon to tap for something that is not always needed.
const ROWS = [
  { height: 113, cells: [
    { name: "form", words: [["២", "ចុច Report បញ្ចូលចំណងជើង"]] },
    { name: "projects", words: [["folder", "គម្រោងដែលបានរក្សាទុក"]] },
    { name: "drafts", words: [["drafts", "របាយការណ៍មិនទាន់រួច"]] },
  ] },
  { height: 100, cells: [
    { name: "chat", words: [["chat", "ឬផ្ញើរូបថតទៅ bot"]] },
    { name: "photos", words: [["៣", "ថតរូប ឬជ្រើសរើសរូបថត"]] },
    { name: "ai", words: [["star", "AI"], ["quick", "ឃ្លាប្រើញឹកញាប់"]] },
  ] },
  { height: 168, cells: [
    { name: "pair", words: [["heading", "ចំណងជើង"], ["pair", "មុន និងក្រោយ"]] },
    { name: "photo", words: [["edit", "ចុចលើរូបថតដើម្បីកែ"]] },
    { name: "crop", words: [["crop", "បង្វិល និងច្រឹប"]] },
  ] },
  { height: 104, cells: [
    { name: "draw", words: [["arrow", "គូរ និងបន្ថែមអក្សរ"]] },
    { name: "earlier", words: [["earlier", "រូបថតមុន ពីរបាយការណ៍ចាស់"]] },
    { name: "sign", words: [["pen", "ហត្ថលេខា"], ["checker", "អ្នកពិនិត្យ"]] },
  ] },
  { height: 104, cells: [
    { name: "paper", words: [["paper", "ក្រដាស និងទំព័រក្រប"]] },
    { name: "groups", words: [["៤", "ផ្ញើទៅក្រុម ឬអ្នកផ្សេង"]] },
    { name: "check", words: [["៥", "បង្កើត PDF ពិនិត្យ រួចផ្ញើ"]] },
  ] },
  { height: 115, cells: [
    { name: "history", words: [["clock", "របាយការណ៍ដែលបានផ្ញើ"]] },
    { name: "join", words: [["join", "បញ្ចូលគ្នាប្រចាំសប្តាហ៍"]] },
    { name: "request", words: [["phone", "អ្នកពិនិត្យ"], ["return", "បញ្ជូនត្រឡប់"]] },
  ] },
];

// The icons that the app does not have
const OWN_ICONS = {
  paper: `<rect x="5" y="2.5" width="14" height="19" rx="1.5"/><path d="M12 2.5v19M5 12h14"/>`,
  chat: `<path d="M21 4L3 11l6.5 2.5L12 20z"/><path d="M9.5 13.5L21 4"/>`,
};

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
  await page.setInputFiles("#picker", fileURLToPath(new URL("../../poster/source/site/foundation.jpg", import.meta.url)));
  await page.locator(".thumb").waitFor();
  await page.locator("#open-drafts").click();
  await page.locator("#draft-list li").nth(1).waitFor();
  await shoot("drafts", from("#draft-list", 6), "#draft-list li:nth-child(2)", 0.62);
}

// Photos in the chat, and what the bot answers. This one is drawn here, because the chat belongs to Telegram.
async function chat({ page, tall, shoot }) {
  const thumbs = ["columns", "bricks", "building"].map((name) => readFileSync(new URL(`../../poster/source/site/${name}.jpg`, import.meta.url)).toString("base64"));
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
  await page.locator("#crop-open").click();
  await tall(320, NEAR);
  await shoot("crop", (height) => 320 - height, "#turn-right");
  await page.locator("#crop-done").click();
  await page.locator("#draw-open").click();
  await tall(300, 410);
  await shoot("draw", (height) => 300 - height);
  await page.locator("#draw-done").click();
  await tall(800);
  await page.locator("#earlier-open").click();
  await page.locator("#earlier-reports .use").nth(1).click();
  await page.locator("#earlier-photos button").nth(1).waitFor();
  await shoot("earlier", from("#earlier-photos", 5), "#earlier-photos button:first-child", 0.7);
}

async function signatures({ page, from, scrollTo, tall, shoot }) {
  await page.locator("#more summary").click();
  await scrollTo("#more", 100);
  await shoot("paper", from("#more", 0), "#per-page label:nth-child(3)");
  await scrollTo("#checked-by", 100);
  await shoot("sign", from("#checked-by", 0), "#ask-checker");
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
  await tall(800);
  await page.locator("#send").click();
  await page.locator("#done").waitFor();
  await page.locator("#done-history").click();
  await page.locator("#reports li").nth(2).waitFor();
  await page.locator("#reports summary").nth(1).click();
  await shoot("history", async (height) => (await topOf("#reports li:nth-child(3)")) - 4 - height, "#reports li:nth-child(2) .edit", 0.7);
  await page.locator("#join").click();
  await page.locator(".tick-off").nth(1).click();
  await page.locator(".tick-off").nth(2).click();
  await tall(500);
  await page.locator("#reports li").nth(1).evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 306)); // a ticked one right above the button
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
  async function pictures(take) {
    const page = await open("km");
    page.setDefaultTimeout(5000);
    const tall = (height, width = PHONE) => page.setViewportSize({ width, height });
    await tall(800);
    await page.evaluate(() => { document.getElementById("open-members").hidden = true; }); // only the owner sees it
    const topOf = async (selector, view = page) => (await view.locator(selector).boundingBox()).y;
    await take({
      page, topOf, tall,
      from: (selector, more = 8) => async () => (await topOf(selector)) - more,
      scrollTo: (selector, y) => page.locator(selector).evaluate((e, to) => scrollBy(0, e.getBoundingClientRect().top - to), y),
      // Takes a picture from top(height) down. The finger is on the element tap: this far across it, or else
      // beside its middle, so that its icon stays visible.
      async shoot(name, top, tap, across, view = page) {
        await page.waitForTimeout(450);
        const { width } = page.viewportSize();
        const height = (ROWS.find((row) => row.cells.some((cell) => cell.name === name)).height * width) / WIDTH;
        const y = await top(height);
        if (tap) {
          const box = await view.locator(tap).boundingBox();
          const [x, down] = across ? [box.width * across, 4] : [box.width / 2 + 13, 13];
          taps[name] = [(box.x + x) / width, (box.y + box.height / 2 + down - y) / height];
        }
        await page.screenshot({ path: `${folder}/guide-${name}.png`, clip: { x: 0, y, width, height } });
      },
    });
  }

  await Promise.all([pictures(report), pictures(chat), pictures(photos), pictures(onePhoto), pictures(signatures), pictures(sending)]);

  const symbols = read("../../public/index.html");
  const icon = (name) => {
    const drawing = OWN_ICONS[name] ?? new RegExp(`<symbol id="i-${name}" viewBox="0 0 24 24">(.*?)</symbol>`).exec(symbols)[1];
    return `<span style="flex: none; display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: #ffffff"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#12140f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing.replace(/<(\w+)([^>]*)\/>/g, "<$1$2></$1>")}</svg></span>`;
  };
  const isStep = (mark) => /[០-៩]/.test(mark);
  const step = (number, size = 26) => `<span style="flex: none; display: flex; align-items: center; justify-content: center; width: ${size}px; height: ${size}px; border-radius: 50%; background: #12140f; color: #c8f423; font-size: ${size * 0.62}px; line-height: 1; font-weight: 700">${number}</span>`;
  const label = ([mark, words]) => `<div style="display: flex; align-items: center; gap: 7px">${isStep(mark) ? step(mark) : icon(mark)}<p style="margin: 0; font-size: 16px; line-height: 1.6; font-weight: ${isStep(mark) ? 700 : 500}; white-space: nowrap">${words}</p></div>`;
  // The tip of the finger is on the point.
  const finger = ([x, y], height) => `<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" style="position: absolute; left: ${(x * WIDTH + EDGE - 12).toFixed(1)}px; top: ${(y * height).toFixed(1)}px"><path fill="#ffffff" stroke="#12140f" stroke-width="1.7" stroke-linejoin="round" d="M8 13.8V4.3a1.9 1.9 0 0 1 3.8 0V10l5.9 1.2a2.6 2.6 0 0 1 2.1 2.9l-.6 4.2A4.3 4.3 0 0 1 14.9 22h-3a4.3 4.3 0 0 1-3.3-1.5l-4.3-5a1.7 1.7 0 0 1 2.5-2.3z"></path></svg>`;
  const design = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Kantumruy Pro', 'Noto Sans Khmer', Arial, sans-serif">
<div style="position: absolute; left: ${LEFT}px; top: 24px; width: 300px">
<div style="display: flex; align-items: center; gap: 10px">
${logo(30)}
<p style="margin: 0; font-size: 25px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
</div>
<h1 style="margin: 0; font-size: 78px; line-height: 1.26; font-weight: 700; white-space: nowrap">របៀបប្រើ</h1>
</div>
<div style="position: absolute; left: 372px; top: 40px; width: 224px; display: flex; flex-direction: column; gap: 8px">
<div style="display: flex; gap: 10px">
${step("១", 34)}
<h2 style="margin: -2px 0 0; font-size: 20px; line-height: 1.6; font-weight: 700">ស្កេន ចុច Start<br>រួចរង់ចាំការអនុម័ត</h2>
</div>
<a href="https://t.me/PhotoReportbyCVN_Bot" style="margin-left: 44px; font-size: 14px; line-height: 1.4; font-weight: 500; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
<div style="position: absolute; right: ${LEFT}px; top: 0; width: 146px; height: 146px; display: flex; align-items: flex-end; justify-content: center; background: #ffffff; border-radius: 0 0 18px 18px">
${qrCode("កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram", "width: 146px; height: 146px")}
</div>
<div style="position: absolute; left: ${LEFT}px; top: 152px; width: ${(WIDTH + EDGE * 2) * 3 + GAP * 2}px; display: flex; flex-direction: column; gap: 7px">
${ROWS.map(({ height, cells }) => `<div style="display: flex; gap: ${GAP}px">
${cells.map((cell) => `<div style="flex: none; width: ${WIDTH + EDGE * 2}px; display: flex; flex-direction: column; gap: 2px">
<div style="display: flex; gap: 8px">${cell.words.map(label).join("")}</div>
<div style="position: relative; height: ${height}px; padding: ${EDGE}px; background: #12140f; border-radius: 16px">
<img src="${src(`guide-${cell.name}`)}" alt="${cell.words.map(([, words]) => words).join(" ")}" style="display: block; width: ${WIDTH}px; height: ${height}px; border-radius: 13px">
${taps[cell.name] ? finger(taps[cell.name], height) : ""}
</div>
</div>`).join("\n")}
</div>`).join("\n")}
</div>
</div>`;

  const urls = JSON.parse(read("../../poster/source/urls.json"));
  writeFileSync(`${folder}/canvas/project/Guide.dc.html`, canvasPage("km", TITLE, design((name) => urls[name])));
  await print(browser, {
    language: "km", title: TITLE, file: "guide/photo-report-guide-khmer",
    design: design((name) => `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString("base64")}`),
  });

  // The bot sends this picture to everyone who starts. Telegram shows at most 2560 pixels.
  const viewer = await browser.newPage();
  const jpeg = await viewer.evaluate(async (data) => {
    const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round((img.width * 2560) / img.height), height: 2560 });
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, readFileSync(new URL("../photo-report-guide-khmer.png", import.meta.url)).toString("base64"));
  writeFileSync(new URL("../../public/guide.jpg", import.meta.url), Buffer.from(jpeg, "base64"));
});
