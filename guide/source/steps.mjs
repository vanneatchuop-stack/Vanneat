// Makes the short guide for beginners: a report in three steps, on one page in Khmer, for A4 and for A3 paper.
//
//   node guide/source/steps.mjs <folder>
//
// The bot sends the same page as a picture, public/steps.jpg.
//
// The chat is drawn here, because it belongs to Telegram. The other pictures come from the real app, with the made-up
// report of the posters. They go to <folder>, and <folder>/canvas/project gets the page for the design canvas on claude.ai.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { withPhone } from "../../poster/source/phone.mjs";
import { canvasPage, finger, logo, print, qrCode, saveForChat } from "../../poster/source/sheet.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const folder = process.argv[2];
const TITLE = "Photo Report in three steps, Khmer";
const LEFT = 44, EDGE = 4, HEIGHT = 276; // of the pictures, on the page
const WIDE = 446, HALF = 213;

const STEPS = [
  { words: "ផ្ញើរូបថតទៅ bot", more: "អក្សរក្រោមរូបថត<br>ក្លាយជាការពិពណ៌នា", pictures: [{ name: "send", width: WIDE }] },
  { words: "ចុចលើគម្រោង", more: "AI សរសេរការពិពណ៌នាដែលខ្វះ", pictures: [{ name: "project", width: WIDE }] },
  { words: "ពិនិត្យ រួចផ្ញើ", more: "ចុច បង្កើត PDF<br>រួចចុច ផ្ញើ", pictures: [{ name: "check", width: HALF }, { name: "pdf", width: HALF }] },
];

const jpeg = (name) => `data:image/jpeg;base64,${readFileSync(new URL(`../../poster/source/site/${name}.jpg`, import.meta.url)).toString("base64")}`;
const album = (width) => `<div style="justify-self: end; width: ${width}px; border-radius: 20px 20px 6px 20px; overflow: hidden; background: #fff">
<div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px">${["columns", "bricks", "building"].map((name) => `<img alt="" src="${jpeg(name)}" style="display: block; width: 100%; aspect-ratio: 1; object-fit: cover">`).join("")}</div>`;

// What stands in the chat, and what the finger is on
const CHATS = {
  send: `<div style="display: grid; align-content: space-between; height: 100%">
${album(330)}<p style="margin: 0; padding: 7px 14px 9px; font-size: 19px; font-weight: 600">សសរ ជាន់ទី ៣</p></div>
<div style="display: grid; grid-template-columns: 1fr auto; gap: 8px">
<div style="display: flex; align-items: center; justify-content: space-between; height: 56px; padding: 0 8px 0 20px; border-radius: 28px; background: #fff; color: #5b6055; font-size: 18px">សារ
<b id="tap" style="display: grid; place-items: center; width: 42px; height: 42px; border-radius: 50%; background: #eef0ea; color: #12140f"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5l-8.3 8.3a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg></b></div>
<b style="display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: #c8f423"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4L3 11l6.5 2.5L12 20z"/><path d="M9.5 13.5L21 4"/></svg></b></div></div>`,
  project: `<div style="display: grid; align-content: center; height: 100%">
<div style="width: 370px; padding: 16px 18px 18px; border-radius: 20px 20px 20px 6px; background: #fff">
<p style="margin: 0 0 12px; font-size: 21px; line-height: 1.6; font-weight: 700">រូបថត 3 រួចរាល់ហើយ។<br>តើរបាយការណ៍សម្រាប់គម្រោងណា?</p>
${["Riverside Tower", "Market Street School"].map((name, i) => `<b ${i ? "" : 'id="tap"'} style="display: grid; place-items: center; height: 50px; margin-top: 8px; border-radius: 16px; background: #12140f; color: #c8f423; font-size: 20px">${name}</b>`).join("")}
</div></div>`,
};

await withPhone(async (open, browser) => {
  mkdirSync(`${folder}/canvas/project`, { recursive: true });
  const taps = {}; // where the finger points, in parts of the picture

  async function shoot(page, name, tap, [across, down] = [0.5, 0.5]) {
    await page.waitForTimeout(500);
    const { width, height } = page.viewportSize();
    const box = await page.locator(tap).boundingBox();
    taps[name] = [(box.x + box.width * across) / width, (box.y + box.height * down) / height];
    await page.screenshot({ path: `${folder}/steps-${name}.png` });
  }

  async function chat(name, across) {
    const page = await open("km");
    await page.setViewportSize({ width: 480, height: Math.round((480 * HEIGHT) / WIDE) });
    await page.evaluate((html) => { document.body.innerHTML = `<div style="height: 100vh; box-sizing: border-box; padding: 14px 18px">${html}</div>`; }, CHATS[name]);
    await shoot(page, name, "#tap", across);
  }

  // The photos of the chat go into the app, as with the button in Telegram.
  async function app() {
    const page = await open("km");
    await page.setViewportSize({ width: 390, height: Math.round((390 * HEIGHT) / HALF) });
    await page.evaluate(() => postMessage({ kind: "chat", project: 1 }, "*"));
    await page.locator(".ask button").first().click(); // a new report
    await page.waitForFunction(() => document.querySelectorAll(".thumb").length === 3 && !document.querySelector("#submit").disabled);
    await page.locator(".photos").evaluate((e) => scrollBy(0, e.getBoundingClientRect().top));
    await shoot(page, "check", "#submit", [0.62, 0.62]);
    await page.locator("#submit").click();
    await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
    await shoot(page, "pdf", "#send", [0.62, 0.62]);
  }
  await Promise.all([chat("send", [0.7, 0.7]), chat("project", [0.88, 0.62]), app()]);

  const design = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Kantumruy Pro', 'Noto Sans Khmer', Arial, sans-serif">
<div style="position: absolute; left: ${LEFT}px; top: 28px; width: 320px">
<div style="display: flex; align-items: center; gap: 10px">
${logo(32)}
<p style="margin: 0; font-size: 26px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
</div>
<h1 style="margin: 0; font-size: 84px; line-height: 1.26; font-weight: 700; white-space: nowrap">៣ ជំហាន</h1>
</div>
<div style="position: absolute; left: 384px; top: 46px; width: 208px; display: flex; flex-direction: column; gap: 8px">
<h2 style="margin: 0; font-size: 20px; line-height: 1.6; font-weight: 700">ស្កេន ចុច Start<br>រួចរង់ចាំការអនុម័ត</h2>
<a href="https://t.me/PhotoReportbyCVN_Bot" style="font-size: 15px; line-height: 1.4; font-weight: 500; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
<div style="position: absolute; right: ${LEFT}px; top: 0; width: 158px; height: 158px; display: flex; align-items: flex-end; justify-content: center; background: #ffffff; border-radius: 0 0 20px 20px">
${qrCode("កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram", "width: 158px; height: 158px")}
</div>
${STEPS.map(({ words, more, pictures }, i) => `<div style="position: absolute; left: ${LEFT}px; top: ${186 + i * (HEIGHT + EDGE * 2 + 18)}px; right: ${LEFT}px; display: flex; justify-content: space-between">
<div style="width: 238px; display: flex; flex-direction: column; gap: 6px">
<span style="display: flex; align-items: center; justify-content: center; width: 74px; height: 74px; margin-bottom: 6px; border-radius: 50%; background: #12140f; color: #c8f423; font-size: 46px; line-height: 1; font-weight: 700">${"១២៣"[i]}</span>
<h2 style="margin: 0; font-size: 31px; line-height: 1.5; font-weight: 700">${words}</h2>
<p style="margin: 0; font-size: 19px; line-height: 1.6; font-weight: 500">${more}</p>
</div>
<div style="display: flex; gap: ${WIDE + EDGE * 2 - (HALF + EDGE * 2) * 2}px">
${pictures.map(({ name, width }) => `<div style="position: relative; width: ${width}px; height: ${HEIGHT}px; padding: ${EDGE}px; background: #12140f; border-radius: 26px">
<img src="${src(`steps-${name}`)}" alt="${words}" style="display: block; width: ${width}px; height: ${HEIGHT}px; border-radius: 22px">
${finger(taps[name][0] * width + EDGE, taps[name][1] * HEIGHT + EDGE, 52)}
</div>`).join("\n")}
</div>
</div>`).join("\n")}
</div>`;

  const urls = JSON.parse(read("../../poster/source/urls.json"));
  writeFileSync(`${folder}/canvas/project/Steps.dc.html`, canvasPage("km", TITLE, design((name) => urls[name])));
  await print(browser, {
    language: "km", title: TITLE, file: "guide/photo-report-steps-khmer",
    design: design((name) => `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString("base64")}`),
  });
  await saveForChat(browser, "guide/photo-report-steps-khmer.png", "public/steps.jpg");
});
