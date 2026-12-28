// The right page of the guide: what the finished report looks like. Its pictures are real pages, as the app shows them
// before a report is sent, in Khmer.
import { writeFileSync } from "node:fs";
import { sample } from "../samples/sample.mjs";

const MORE = [
  ["rebar", "ដែកកម្រាល"], ["concrete-column", "សសរបេតុង"], ["wall", "ជញ្ជាំង"], ["pipe", "បំពង់ទឹក"], ["stairs", "ជណ្តើរ"],
];

// Where the photos were taken, in parts of the plan. The fourth one belongs to the third.
export const SPOTS = [[0.225, 0.36], [0.5, 0.36], [0.78, 0.36]];

// What to choose in the app for each picture. lines are those of the project, with what to write there. plain leaves out
// the headings and before and after, so that the page is full. english is the copy that the app makes once a report is sent.
export const PAGES = {
  report: { lines: { "អាកាសធាតុ": "មេឃស្រឡះ", "ចំនួនកម្មករ": "24", "ម៉ោងធ្វើការ": "7:00 – 17:00" } },
  cover: { cover: true },
  plan: { plan: true },
  two: { perPage: 2 },
  nine: { more: 5, perPage: 9, plain: true },
  landscape: { more: 2, perPage: 6, plain: true, paper: "landscape" },
  english: { english: true },
};

// A place on the plan, as a box on the screen
export async function placeOf(page, [x, y]) {
  const plan = await page.locator("#plan-image").boundingBox();
  return { x: plan.x + x * plan.width, y: plan.y + y * plan.height, width: 0, height: 0 };
}

// Adds a plan to the report and puts the photos on it, except those without a spot.
export async function placePhotos(page, spots) {
  await page.setInputFiles("#plan-file", sample("plan"));
  await page.locator("#plan[open]").waitFor();
  for (const [i, spot] of spots.entries()) {
    if (!spot) continue;
    await page.locator("#plan-photos label").nth(i).click();
    const { x, y } = await placeOf(page, spot);
    await page.touchscreen.tap(x, y);
    await page.waitForFunction((n) => document.querySelectorAll("#plan-photos .placed").length > n, i);
  }
}

// Chooses the lines of a project in the list of saved projects, which stays open.
export async function chooseLines(page, project, names) {
  await page.locator("#open-projects").click();
  const row = page.locator("#project-list li", { hasText: project });
  await row.locator(".lines").click();
  for (const name of names) await page.locator("#line-list button", { hasText: name }).click();
  await page.locator("#line-form button[type=submit]").click();
  await row.filter({ hasText: names.at(-1) }).waitFor();
}

// Saves the first page of such a report as <folder>/page-<name>.jpg.
export async function takePage(open, name, folder) {
  const { cover, english, lines, more = 0, paper = "portrait", perPage = 4, plain, plan } = PAGES[name];
  const page = await open("km");
  const before = await page.locator(".thumb").count();
  if (lines) {
    await chooseLines(page, "Riverside Tower", Object.keys(lines));
    await page.locator("#projects-back").click();
    for (const [name, words] of Object.entries(lines)) await page.locator("#own-lines label", { hasText: name }).locator("textarea").fill(words);
  }
  if (plain) {
    while (await page.locator("#photos .head .drop").count()) await page.locator("#photos .head .drop").first().click();
    await page.locator("#photos .before .join").click();
  }
  if (more) {
    await page.setInputFiles("#picker", MORE.slice(0, more).map(([name]) => sample(name)));
    await page.waitForFunction((n) => document.querySelectorAll(".thumb").length === n && !document.querySelector("#submit").disabled, before + more);
    for (const [i, [, caption]] of MORE.slice(0, more).entries()) await page.locator("#photos li:not(.head) textarea").nth(before + i).fill(caption);
  }
  await page.locator("#more summary").click();
  await page.locator(`#paper [value=${paper}]`).check({ force: true });
  await page.locator(`#per-page [value="${perPage}"]`).check({ force: true });
  if (cover) await page.locator("#cover").check();
  if (plan) {
    await placePhotos(page, SPOTS);
    await page.locator("#plan-done").click();
  }
  await page.locator("#submit").click();
  if (english) {
    await page.locator("#send").click();
    await page.locator("#done #english").click();
    await page.waitForFunction(() => /^[A-Z]/.test(document.querySelector("#title").value));
    await page.locator("#submit").click();
  }
  await page.waitForFunction(() => document.querySelector("#sheets img")?.naturalWidth);
  const jpeg = await page.evaluate(async () => {
    const bytes = new Uint8Array(await (await fetch(document.querySelector("#sheets img").src)).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  });
  writeFileSync(`${folder}/page-${name}.jpg`, Buffer.from(jpeg, "base64"));
}

// The points on the large page, in parts of its width and height, and what they are.
const POINTS = [
  { x: 0.385, y: 0.05, words: "ចំណងជើង គម្រោង<br>លេខ និងទីតាំង" },
  { x: 0.605, y: 0.063, words: "ឡូហ្គោរបស់អ្នក" },
  { x: 0.24, y: 0.132, words: "ព័ត៌មានបន្ថែម<br>ដូចជាអាកាសធាតុ" },
  { x: 0.17, y: 0.173, words: "ចំណងជើងរង" },
  { x: 0.8, y: 0.389, words: "ព្រួញ អក្សរ និងរូបភាព<br>លើរូបថត" },
  { x: 0.35, y: 0.45, words: "ការពិពណ៌នា ម៉ោង<br>និងទីតាំងថតរូប" },
  { x: 0.498, y: 0.644, words: "មុន និងក្រោយ" },
  { x: 0.375, y: 0.9, words: "ហត្ថលេខា" },
  { x: 0.4, y: 0.965, words: "ឈ្មោះឯកសារ ទំព័រ<br>និងកាលបរិច្ឆេទ" },
];
// What can be chosen, with its word
export const CHOICES = [["cover", "ទំព័រក្រប"], ["plan", "ប្លង់"], ["two", "រូបថត ២"], ["nine", "រូបថត ៩"], ["landscape", "ក្រដាសផ្តេក"], ["english", "អង់គ្លេស"]];

const LEFT = 48, WIDTH = 452, SMALL = 132; // of the large page, and the height of the small ones
const A4 = Math.SQRT2;
const point = (i, style) => `<span style="${style}; display: flex; align-items: center; justify-content: center; width: 30px; height: 30px; box-sizing: border-box; border: 2px solid #12140f; border-radius: 50%; background: #c8f423; color: #12140f; font-size: 18px; line-height: 1; font-weight: 700">${"១២៣៤៥៦៧៨៩"[i]}</span>`;

// The page, 794 by 1123. src(name) is the address of a picture.
export const reportPage = (src) => `<div style="position: relative; width: 794px; height: 1123px; box-sizing: border-box; overflow: hidden; background: #12140f; color: #ffffff; font-family: 'Google Sans', 'Noto Sans Khmer', Arial, sans-serif">
<div style="position: absolute; left: ${LEFT}px; top: 24px; right: 40px; display: flex; align-items: center; justify-content: space-between">
<h1 style="margin: 0; font-size: 78px; line-height: 1.5; font-weight: 700; white-space: nowrap">របាយការណ៍</h1>
<p style="margin: 0; padding: 0 22px; border-radius: 20px; background: #c8f423; color: #12140f; font-size: 46px; line-height: 1.5; font-weight: 700">PDF</p>
</div>
<div style="position: absolute; left: ${LEFT}px; top: 162px; width: ${WIDTH}px; height: ${Math.round(WIDTH * A4)}px; box-shadow: 10px 10px 0 #c8f423">
<img src="${src("page-report")}" alt="ទំព័រមួយនៃរបាយការណ៍ PDF" style="display: block; width: 100%; height: 100%">
${POINTS.map(({ x, y }, i) => point(i, `position: absolute; left: ${(x * WIDTH - 15).toFixed(1)}px; top: ${(y * WIDTH * A4 - 15).toFixed(1)}px`)).join("\n")}
</div>
<div style="position: absolute; left: ${LEFT + WIDTH + 34}px; top: 162px; right: 24px; height: ${Math.round(WIDTH * A4)}px; display: flex; flex-direction: column; justify-content: space-between">
${POINTS.map(({ words }, i) => `<div style="display: flex; align-items: flex-start; gap: 12px">${point(i, "flex: none")}<p style="margin: 0; font-size: 19px; line-height: 1.6; font-weight: 500">${words}</p></div>`).join("\n")}
</div>
<h2 style="position: absolute; left: ${LEFT}px; top: 842px; margin: 0; color: #c8f423; font-size: 25px; line-height: 1.6; font-weight: 700">អ្នកអាចជ្រើសរើស</h2>
<div style="position: absolute; left: ${LEFT}px; right: 40px; top: 892px; display: flex; justify-content: space-between">
${CHOICES.map(([name, words]) => `<div style="display: flex; flex-direction: column; gap: 5px"><img src="${src(`page-${name}`)}" alt="${words}" style="display: block; width: ${Math.round(name === "landscape" ? SMALL * A4 : SMALL / A4)}px; height: ${SMALL}px"><p style="margin: 0; font-size: 17px; line-height: 1.6; font-weight: 500">${words}</p></div>`).join("\n")}
</div>
</div>`;
