// Makes the short guide for beginners: a report in three steps, on one page in Khmer, for A4 and for A3 paper.
//
//   node guide/source/steps.mjs <folder>
//
// The bot sends the same page as a picture, public/steps.jpg.
//
// The first picture, of the chat, is drawn here, because it belongs to Telegram. The others come from the real app, with
// the made-up report of the posters. They go to <folder>, and <folder>/canvas/project gets the page for the design canvas on claude.ai.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withPhone } from "../../poster/source/phone.mjs";
import { canvasPage, finger, logo, print, qrCode, saveForChat } from "../../poster/source/sheet.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const folder = process.argv[2];
const TITLE = "Photo Report in three steps, Khmer";
const LEFT = 44, EDGE = 4, HEIGHT = 276; // of the pictures, on the page
const WIDTH = 213, GAP = 12;

// The button of the app that opens the saved projects
const FOLDER = `<span style="display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: #ffffff; vertical-align: middle"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#12140f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${/<symbol id="i-folder" viewBox="0 0 24 24">(.*?)<\/symbol>/.exec(read("../../public/index.html"))[1].replace(/<(\w+)([^>]*)\/>/g, "<$1$2></$1>")}</svg></span>`;

// Each step has two pictures, with a finger on what to tap.
const STEPS = [
  { words: "ចុច Report<br>រួចថតរូប", more: "ឬផ្ញើរូបថតទៅ bot<br>ក្នុងការជជែក", pictures: ["report", "photos"] },
  { words: "បញ្ចូលចំណងជើង", more: `ចុច ${FOLDER} រួចជ្រើសរើស<br>គម្រោង`, pictures: ["title", "project"] },
  { words: "ពិនិត្យ រួចផ្ញើ", more: "ចុច បង្កើត PDF<br>រួចចុច ផ្ញើ", pictures: ["check", "pdf"] },
];

// The bottom of the chat, with the button that opens the app
const CHAT = `<div style="display: grid; align-content: space-between; height: 100vh; box-sizing: border-box; padding: 26px 20px 24px">
<div style="width: 300px; border-radius: 26px 26px 26px 8px; overflow: hidden; background: #fff">
<div style="display: grid; place-items: center; height: 150px; background: #c8f423">${logo(96)}</div>
<p style="margin: 0; padding: 14px 20px 18px; font-size: 24px; line-height: 1.6; font-weight: 700">ថតរូប ទទួល PDF</p></div>
<div style="display: flex; align-items: center; gap: 10px">
<b id="tap" style="flex: none; display: flex; align-items: center; gap: 10px; height: 68px; padding: 0 24px 0 20px; border-radius: 34px; background: #12140f; color: #c8f423; font-size: 27px"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Report</b>
<span style="flex: 1; height: 68px; padding: 0 22px; border-radius: 34px; background: #fff; color: #5b6055; font-size: 24px; line-height: 68px">សារ</span></div>
</div>`;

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

  const HIGH = Math.round((390 * HEIGHT) / WIDTH); // of the phone, so that its whole screen is in the picture
  const phone = async () => {
    const page = await open("km");
    await page.setViewportSize({ width: 390, height: HIGH });
    return page;
  };

  async function chat() {
    const page = await phone();
    await page.evaluate((html) => { document.body.innerHTML = html; }, CHAT);
    await shoot(page, "report", "#tap", [0.62, 0.66]);
  }

  async function app() {
    const page = await phone();
    // Only the owner sees one of them, and the other one counts reports that are not in the pictures.
    // Nothing shows below the bar at the bottom.
    await page.addStyleTag({ content: `#open-members, #other-count { display: none !important; }
      body::after { content: ""; position: fixed; z-index: 1; right: 0; bottom: 0; left: 0; height: 30px; background: var(--page); }
      .photos ~ :not(.bar) { visibility: hidden; }` });
    await page.locator("#open-drafts").click();
    await page.locator("#new-draft").click();
    await page.waitForFunction(() => !document.querySelector("#form").hidden && !document.querySelector(".thumb"));
    await page.setInputFiles("#picker", ["columns", "bricks"].map((name) => fileURLToPath(new URL(`../../poster/source/site/${name}.jpg`, import.meta.url))));
    await page.waitForFunction(() => document.querySelectorAll(".thumb").length === 2 && !document.querySelector("#submit").disabled);
    const words = page.locator("#photos textarea");
    await words.nth(0).fill("សសរ");
    await words.nth(1).fill("រៀបឥដ្ឋ");
    await page.evaluate(() => document.querySelectorAll("#groups input:checked").forEach((group) => group.click())); // the project brings its group
    await page.locator("h2").first().click();
    await page.locator("#add").evaluate((e) => scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 124));
    await shoot(page, "photos", ".camera", [0.66, 0.6]);
    await page.locator("#title").fill("វឌ្ឍនភាពប្រចាំសប្តាហ៍");
    await page.locator("#project").fill("");
    const later = await page.addStyleTag({ content: ".photos { visibility: hidden; }" }); // the bar would cut it
    await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
    await shoot(page, "title", "#open-projects", [0.86, 0.86]);
    await later.evaluate((style) => style.remove());
    await page.locator("#open-projects").click();
    await page.locator("#project-list li").nth(1).waitFor();
    await shoot(page, "project", "#project-list li:last-child", [0.6, 0.6]);
    await page.locator("#project-list li:last-child .use").click();
    await page.locator("#form").waitFor();
    await page.locator(".photos").evaluate((e) => scrollBy(0, e.getBoundingClientRect().top));
    await shoot(page, "check", "#submit", [0.72, 0.6]);
    await page.locator("#submit").click();
    await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
    await shoot(page, "pdf", "#send", [0.62, 0.62]);
  }
  await Promise.all([chat(), app()]);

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
<div style="display: flex; gap: ${GAP}px">
${pictures.map((name) => `<div style="position: relative; width: ${WIDTH}px; height: ${HEIGHT}px; padding: ${EDGE}px; background: #12140f; border-radius: 26px">
<img src="${src(`steps-${name}`)}" alt="${words.replace("<br>", " ")}" style="display: block; width: ${WIDTH}px; height: ${HEIGHT}px; border-radius: 22px">
${finger(taps[name][0] * WIDTH + EDGE, taps[name][1] * HEIGHT + EDGE, 50)}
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
  await saveForChat(browser, fileURLToPath(new URL("../photo-report-steps-khmer.png", import.meta.url)), fileURLToPath(new URL("../../public/steps.jpg", import.meta.url)));
});
