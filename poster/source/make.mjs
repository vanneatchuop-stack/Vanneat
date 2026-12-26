// Makes the two posters, English and Khmer, for A4 and for A3 paper.
//
//   node poster/source/capture.mjs /tmp/poster    first takes the pictures
//   node poster/source/make.mjs /tmp/poster       then makes poster/*.pdf and *.png with them
//
// /tmp/poster/canvas/project gets the same posters for the design canvas on claude.ai, next to
// the guide from guide/source/make.mjs. There the pictures are loaded from the addresses in
// urls.json, so upload new ones first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { canvasPage, logo, print, qrCode } from "./sheet.mjs";

const folder = process.argv[2];
const urls = JSON.parse(readFileSync(new URL("urls.json", import.meta.url)));
const LANGS = {
  en: { file: "Main", title: "Photo Report poster, English", kind: "New bot for Telegram", one: "Photos<br>in.", two: "PDF<br>out.", head: "92px; line-height: 0.96; letter-spacing: -0.035em", lh: 1.4,
    a: "Take them or choose them from your phone, and give each one a caption.", b: "With your logos, project name and date. Sent to you and your Telegram groups.", scan: "Scan, press Start and wait for approval.",
    phone: "The Photo Report app with a list of photos and the Create PDF button", sheet: "The finished PDF: Weekly progress at Riverside Tower, with headings, before and after, and a signature", qr: "QR code that opens the Photo Report bot in Telegram" },
  km: { file: "Khmer", title: "Photo Report poster, Khmer", kind: "Bot ថ្មីសម្រាប់ Telegram", one: "ថតរូប", two: "ទទួល<br>PDF", head: "88px; line-height: 1.26; letter-spacing: 0", lh: 1.65,
    a: "ថតរូប ឬជ្រើសរើសពីទូរសព្ទ រួចសរសេរ<span style=\"white-space: nowrap\">ការពិពណ៌នា</span>សម្រាប់រូបនីមួយៗ។", b: "មានឡូហ្គោ ឈ្មោះគម្រោង និងកាលបរិច្ឆេទ។ ផ្ញើទៅអ្នក និងក្រុម Telegram របស់អ្នក។", scan: "ស្កេន ចុច Start រួចរង់ចាំការអនុម័ត។",
    phone: "កម្មវិធី Photo Report មានបញ្ជីរូបថត និងប៊ូតុងបង្កើត PDF", sheet: "ឯកសារ PDF ដែលរួចរាល់ មានចំណងជើង រូបថតមុន និងក្រោយ និងហត្ថលេខា", qr: "កូដ QR សម្រាប់បើក Photo Report ក្នុង Telegram" },
};
const design = (l, c, src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #c8f423; color: #12140f; font-family: 'Kantumruy Pro', 'Noto Sans Khmer', Arial, sans-serif">
<img src="${src("sheet-" + l)}" alt="${c.sheet}" style="position: absolute; left: 388px; top: 574px; width: 352px; height: 498px; display: block; box-shadow: 10px 10px 0 #98bb14">
<div style="position: absolute; left: 374px; top: -65px; width: 380px; height: 646px; box-sizing: border-box; padding: 0 12px 12px; background: #12140f; border-radius: 0 0 50px 50px">
<div style="position: relative; width: 356px; height: 634px; overflow: hidden; border-radius: 0 0 39px 39px; background: #e9ebe5">
<img src="${src("phone-" + l)}" alt="${c.phone}" style="position: absolute; left: 0; bottom: 0; width: 356px; height: 730px; display: block">
</div>
</div>
<div style="position: absolute; left: 44px; top: 44px; width: 310px; height: 1035px; display: flex; flex-direction: column; justify-content: space-between">
<div style="display: flex; flex-direction: column; gap: 56px">
<div style="display: flex; align-items: center; gap: 14px">
${logo(68)}
<div style="display: flex; flex-direction: column; gap: 2px">
<p style="margin: 0; font-size: 34px; line-height: 1.15; font-weight: 700; letter-spacing: -0.02em">Photo Report</p>
<p style="margin: 0; font-size: 19px; line-height: ${c.lh}; font-weight: 500">${c.kind}</p>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 18px">
<h1 style="margin: 0; font-weight: 700; font-size: ${c.head}">${c.one}</h1>
<p style="margin: 0; font-size: 19px; line-height: ${c.lh}; text-wrap: pretty">${c.a}</p>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 36px">
<div style="display: flex; flex-direction: column; gap: 18px">
<h2 style="margin: 0; font-weight: 700; font-size: ${c.head}">${c.two}</h2>
<p style="margin: 0; font-size: 19px; line-height: ${c.lh}; text-wrap: pretty">${c.b}</p>
</div>
<div style="display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 18px">
${qrCode(c.qr, "flex: none; width: 146px; height: 146px; background: #ffffff; border-radius: 16px")}
<p style="margin: 0; font-size: 19px; line-height: ${c.lh}; font-weight: 700">${c.scan}</p>
</div>
<a href="https://t.me/PhotoReportbyCVN_Bot" style="font-size: 20px; line-height: 1.3; font-weight: 700; letter-spacing: -0.01em; text-decoration: none">@PhotoReportbyCVN_Bot</a>
</div>
</div>
</div>
</div>`;

const canvas = `${folder}/canvas/project`;
mkdirSync(canvas, { recursive: true });
for (const [l, c] of Object.entries(LANGS)) writeFileSync(`${canvas}/${c.file}.dc.html`, canvasPage(l, c.title, design(l, c, (name) => urls[name])));
const boards = Object.fromEntries([["Main", "Poster, English"], ["Khmer", "Poster, Khmer"], ["Guide", "Guide, Khmer"]]
  .map(([name, title], i) => [`${name}.dc.html`, { x: i * 874, y: 0, w: 794, h: 1123, title }]));
writeFileSync(`${canvas}/canvas.json`, JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: "2026-12-25T07:25:38Z" }, title: "Photo Report poster",
  launch: { view: "canvas" }, pages: [], boards, order: Object.keys(boards), notes: {}, designSystems: [] }, null, 1));

const browser = await chromium.launch({ channel: "chrome" });
await Promise.all(Object.entries(LANGS).map(([l, c]) => print(browser, {
  language: l, title: c.title, file: `poster/photo-report-poster-${l === "en" ? "english" : "khmer"}`,
  design: design(l, c, (name) => `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString("base64")}`),
})));
await browser.close();
