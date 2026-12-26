// Makes the guide: one page in Khmer, in the style of the poster, for A4 and for A3 paper.
//
//   node guide/source/make.mjs <folder>
//
// It takes its pictures from the real app, with the made-up report of the posters. They go to <folder>.
// <folder>/canvas/project gets the same page for the design canvas on claude.ai. There the pictures
// are loaded from the addresses in poster/source/urls.json, so upload new ones first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { withPhone } from "../../poster/source/phone.mjs";
import { canvasPage, logo, print, qrCode } from "../../poster/source/sheet.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const folder = process.argv[2];
const TITLE = "Photo Report guide, Khmer";

// Each step is as high as the piece of the app next to it. The words of an icon: [icon, words].
const STEPS = [
  { height: 256, words: "ស្កេន ចុច Start<br>រួចរង់ចាំការអនុម័ត" },
  { height: 204, piece: "form", words: "ចុច Report<br>រួចបញ្ចូលចំណងជើង", about: "ឡូហ្គោ គម្រោង និងទីតាំង",
    rows: [[["logo", "ឡូហ្គោ"], ["pin", "ទីតាំង"]], [["folder", "គម្រោងដែលបានរក្សាទុក"]]] },
  { height: 214, piece: "photos", words: "បន្ថែមរូបថត និងការពិពណ៌នា", about: "រូបថតមុន និងក្រោយ និងប៊ូតុងកាមេរ៉ា",
    rows: [[["camera", "ថតរូប"], ["image", "ជ្រើសរើស"]], [["star", "AI"], ["quick", "ឃ្លាប្រើញឹកញាប់"]], [["heading", "ចំណងជើង"], ["drag", "ប្តូរលំដាប់"]], [["pair", "មុន និងក្រោយ"]]] },
  { height: 202, piece: "photo", words: "ចុចលើរូបថត<br>ដើម្បីកែ ឬគូរ", about: "រូបថតមានអក្សរ និងព្រួញ",
    rows: [[["crop", "បង្វិល និងច្រឹប"]], [["text", "អក្សរ"], ["image", "រូបភាព"]], [["edit", "ព្រួញ រង្វង់ និងចតុកោណ"]]] },
  { height: 167, piece: "send", words: "ចុច បង្កើត PDF<br>ពិនិត្យ រួចចុច ផ្ញើ", about: "ហត្ថលេខាក្នុង PDF និងប៊ូតុងផ្ញើ",
    rows: [[["pen", "ចុះហត្ថលេខា"], ["checker", "អ្នកពិនិត្យ"]], [["clock", "របាយការណ៍ដែលបានផ្ញើ"]]] },
];
const GAP = 12, WIDTH = 356; // of the pieces on the page
const PHONE = 390; // the app is this wide in the pictures

await withPhone(async (open, browser) => {
  const page = await open("km");
  await page.evaluate(() => { document.getElementById("open-members").hidden = true; }); // only the owner sees it
  mkdirSync(`${folder}/canvas/project`, { recursive: true });
  const shoot = async (piece, top) => {
    const height = STEPS.find((step) => step.piece === piece).height * (PHONE / WIDTH);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${folder}/guide-${piece}.png`, clip: { x: 0, y: top(height), width: PHONE, height } });
  };
  const topOf = (selector) => page.locator(selector).evaluate((e) => e.getBoundingClientRect().top);

  await shoot("form", () => 78);
  await page.locator("#photos li").last().evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 100));
  const card = await topOf("#photos li:last-child");
  await shoot("photos", () => card - 58); // with the buttons of the photo before, which is joined to this one
  await page.locator("#photos .thumb").nth(1).click(); // the one with an arrow and a text
  await page.waitForTimeout(500);
  const tools = await topOf(".photo-tools");
  await shoot("photo", (height) => tools + 62 - height); // down to the end of the photo
  await page.locator("#sheet-close").click();
  await page.setViewportSize({ width: PHONE, height: 722 }); // the signature is right above the button then
  await page.locator("#submit").click();
  await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
  await shoot("send", (height) => page.viewportSize().height - height);

  const symbols = read("../../public/index.html");
  const icon = (name) => {
    const [, drawing] = new RegExp(`<symbol id="i-${name}" viewBox="0 0 24 24">(.*?)</symbol>`).exec(symbols);
    return `<span style="flex: none; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: #ffffff"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#12140f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg></span>`;
  };
  const row = (parts) => `<div style="display: flex; gap: 16px">
${parts.map(([name, words]) => `<div style="display: flex; align-items: center; gap: 10px">${icon(name)}<p style="margin: 0; font-size: 19px; line-height: 1.5; white-space: nowrap">${words}</p></div>`).join("\n")}
</div>`;
  let top = 0;
  const places = STEPS.map((step) => { const place = top; top += step.height + GAP; return place; });
  const design = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Kantumruy Pro', 'Noto Sans Khmer', Arial, sans-serif">
<div style="position: absolute; left: 374px; top: 0; width: 380px; box-sizing: border-box; padding: 0 12px 12px; display: flex; flex-direction: column; gap: ${GAP}px; background: #12140f; border-radius: 0 0 50px 50px">
<div style="height: ${STEPS[0].height}px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: #ffffff; border-radius: 0 0 18px 18px">
${qrCode("កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram", "width: 200px; height: 200px")}
<a href="https://t.me/PhotoReportbyCVN_Bot" style="font-size: 20px; line-height: 1.3; font-weight: 700; letter-spacing: -0.01em; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
${STEPS.slice(1).map((step, i) => `<img src="${src(`guide-${step.piece}`)}" alt="${step.about}" style="display: block; width: ${WIDTH}px; height: ${step.height}px; border-radius: ${i === STEPS.length - 2 ? "18px 18px 39px 39px" : "18px"}">`).join("\n")}
</div>
<div style="position: absolute; left: 44px; top: 30px; width: 310px">
<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 6px">
${logo(32)}
<p style="margin: 0; font-size: 26px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
</div>
<h1 style="margin: 0; font-size: 84px; line-height: 1.26; font-weight: 700; white-space: nowrap">របៀបប្រើ</h1>
</div>
${STEPS.map((step, i) => `<div style="position: absolute; left: 44px; top: ${i ? places[i] : 184}px; width: 318px; display: flex; gap: 12px">
<p style="margin: -11px 0 0; flex: none; width: 50px; font-size: 54px; line-height: 1.3; font-weight: 700">${"១២៣៤៥"[i]}</p>
<div style="flex: 1; display: flex; flex-direction: column; gap: 8px">
<h2 style="margin: 0; font-size: 22px; line-height: 1.55; font-weight: 700">${step.words}</h2>
${(step.rows ?? []).map(row).join("\n")}
</div>
</div>`).join("\n")}
</div>`;

  const urls = JSON.parse(read("../../poster/source/urls.json"));
  writeFileSync(`${folder}/canvas/project/Guide.dc.html`, canvasPage("km", TITLE, design((name) => urls[name])));
  await print(browser, {
    language: "km", title: TITLE, file: "guide/photo-report-guide-khmer",
    design: design((name) => `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString("base64")}`),
  });
});
