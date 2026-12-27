// Makes the poster in Khmer, for A4 and for A3 paper.
//
//   node poster/source/capture.mjs /tmp/poster    first takes the pictures
//   node poster/source/make.mjs /tmp/poster       then makes poster/*.pdf and *.png with them
//
// /tmp/poster/canvas/project gets the same poster for the design canvas on claude.ai, next to the
// guides from guide/source. There the pictures are loaded from the addresses in urls.json, so
// upload new ones first. The canvas.json there says where the pages lie: leave it as it is.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { canvasPage, logo, print, qrCode } from "./sheet.mjs";

const folder = process.argv[2];
const urls = JSON.parse(readFileSync(new URL("urls.json", import.meta.url)));
const TITLE = "Photo Report poster, Khmer";
const HEAD = "margin: 0; font-weight: 700; font-size: 88px; line-height: 1.26";
const TEXT = "margin: 0; font-size: 19px; line-height: 1.65";

const design = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Google Sans', 'Noto Sans Khmer', Arial, sans-serif">
<img src="${src("sheet")}" alt="ឯកសារ PDF ដែលរួចរាល់ មានចំណងជើង រូបថតមុន និងក្រោយ និងហត្ថលេខា" style="position: absolute; left: 388px; top: 574px; width: 352px; height: 498px; display: block; box-shadow: 10px 10px 0 #98bb14">
<div style="position: absolute; left: 374px; top: -65px; width: 380px; height: 646px; box-sizing: border-box; padding: 0 12px 12px; background: #12140f; border-radius: 0 0 50px 50px">
<div style="position: relative; width: 356px; height: 634px; overflow: hidden; border-radius: 0 0 39px 39px; background: #e9ebe5">
<img src="${src("phone")}" alt="កម្មវិធី Photo Report មានបញ្ជីរូបថត និងប៊ូតុងបង្កើត PDF" style="position: absolute; left: 0; bottom: 0; width: 356px; height: 730px; display: block">
</div>
</div>
<div style="position: absolute; left: 44px; top: 44px; width: 310px; height: 1035px; display: flex; flex-direction: column; justify-content: space-between">
<div style="display: flex; flex-direction: column; gap: 56px">
<div style="display: flex; align-items: center; gap: 14px">
${logo(68)}
<div style="display: flex; flex-direction: column; gap: 2px">
<p style="margin: 0; font-size: 34px; line-height: 1.15; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
<p style="${TEXT}; font-weight: 500">Bot ថ្មីសម្រាប់ Telegram</p>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 18px">
<h1 style="${HEAD}">ថតរូប</h1>
<p style="${TEXT}; text-wrap: pretty">ថតរូប ឬជ្រើសរើសពីទូរសព្ទ។ AI អាចសរសេរ<span style="white-space: nowrap">ការពិពណ៌នា</span>ជូនអ្នក។</p>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 36px">
<div style="display: flex; flex-direction: column; gap: 18px">
<h2 style="${HEAD}">ទទួល<br>PDF</h2>
<p style="${TEXT}; text-wrap: pretty">មានឡូហ្គោ ឈ្មោះគម្រោង និងកាលបរិច្ឆេទ។ ផ្ញើទៅអ្នក និងក្រុម Telegram របស់អ្នក។</p>
</div>
<div style="display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 18px">
${qrCode("កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram", "flex: none; width: 146px; height: 146px; background: #ffffff; border-radius: 16px")}
<p style="${TEXT}; font-weight: 700">ស្កេន ចុច Start<br>រួចរង់ចាំការអនុម័ត។</p>
</div>
<a href="https://t.me/PhotoReportbyCVN_Bot" style="font-size: 20px; line-height: 1.3; font-weight: 700; letter-spacing: -0.01em; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
</div>
</div>
</div>`;

const canvas = `${folder}/canvas/project`;
mkdirSync(canvas, { recursive: true });
writeFileSync(`${canvas}/Khmer.dc.html`, canvasPage("km", TITLE, design((name) => urls[name])));

const browser = await chromium.launch({ channel: "chrome" });
await print(browser, {
  language: "km", title: TITLE, file: "poster/photo-report-poster-khmer", pdf: true,
  design: design((name) => `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString("base64")}`),
});
await browser.close();
