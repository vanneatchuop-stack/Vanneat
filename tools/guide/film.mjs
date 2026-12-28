// Makes the film for beginners: a report in three steps, about 20 seconds in Khmer.
//
//   node tools/guide/film.mjs <folder>
//
// It needs a Mac, because film.swift turns the pictures into the film. The voice comes from voice.py. The bot sends the film
// after Start.
//
// What the phone shows is the real app with the made-up building site of the poster. Only the chat and the camera are
// drawn here, because they belong to Telegram and to the phone.
import { mkdirSync } from "node:fs";
import { withPhone } from "../poster/phone.mjs";
import { logo } from "../poster/sheet.mjs";
import { chat, opened, report, START, TOP } from "./chat.mjs";
import { camera, ease, emptyReport, file, fill, FPS, growing, makeFilm, photo, SCREEN, spoken, step } from "./reel.mjs";

const folder = process.argv[2];
const TITLE = "វឌ្ឍនភាពប្រចាំសប្តាហ៍";
const PHOTOS = [["columns", "សសរ", "50%"], ["bricks", "រៀបឥដ្ឋ", "10%"]]; // the last one says which part the camera shows
const PROJECT = "Riverside Tower";

// Takes all pictures of the phone. Resolves to where the finger taps, and to the number of pictures of whatever moves.
async function takePictures(open) {
  const taps = {}, clips = {}, places = {};
  const shoot = (page, name) => page.screenshot({ path: `${folder}/${name}.png` });
  const point = async (page, name, query, [across, down] = [0.5, 0.5]) => {
    const { x, y, width, height } = await page.locator(query).boundingBox();
    taps[name] = [x + width * across, y + height * down];
  };

  let sent; // { name, page }: what the PDF is called, and a picture of its first page
  async function drawn(isEnd) {
    const page = await open("km", SCREEN);
    const show = async (name, html) => {
      await page.evaluate((html) => { document.body.innerHTML = html; }, html);
      await page.waitForTimeout(200);
      await shoot(page, name);
    };
    if (isEnd) {
      await show("chat-end", chat(report(sent.name, [TITLE, `${PROJECT}  |  001`]), TOP));
      await point(page, "file", "#file", [0.55, 0.6]);
      await show("pdf", opened(sent.name, sent.page));
      return;
    }
    await show("chat", chat(START, TOP));
    await point(page, "report", "#tap", [0.6, 0.6]);
    for (const [name, , part] of PHOTOS) await show(`camera-${name}`, camera(photo(`../poster/site/${name}.jpg`), part));
    await point(page, "shutter", "#shutter", [0.55, 0.6]);
  }

  async function app() {
    const page = await open("km", SCREEN);
    const typing = async (name, query, text) => {
      const steps = growing(text);
      for (const [i, words] of steps.entries()) {
        await fill(page, query, words);
        await shoot(page, `${name}-${i}`);
      }
      clips[name] = steps.length;
    };
    const scrolling = async (name, from, to, seconds) => {
      const last = Math.round(seconds * FPS) - 1;
      for (let i = 0; i <= last; i++) {
        await page.evaluate((y) => scrollTo(0, y), from + (to - from) * ease(i / last));
        await shoot(page, `${name}-${i}`);
      }
      clips[name] = last + 1;
      places[name] = from - to;
    };

    await emptyReport(page);

    // 1. Photos
    const down = await page.locator(".photos").evaluate((e) => Math.round(e.getBoundingClientRect().top - 14));
    await scrolling("down", 0, down, 0.7);
    for (const [i, [name, words]] of PHOTOS.entries()) {
      await point(page, `camera-${i}`, ".camera", [0.6, 0.6]);
      await page.setInputFiles("#camera", file(`../poster/site/${name}.jpg`));
      await page.waitForFunction((n) => document.querySelectorAll(".thumb").length === n && !document.querySelector("#submit").disabled, i + 1);
      await page.waitForTimeout(300);
      await typing(name, `#photos li:nth-child(${i + 1}) textarea`, words);
    }

    // 2. The title and the project
    await scrolling("up", await page.evaluate(() => scrollY), 0, 0.7);
    await point(page, "title", "#title", [0.5, 0.6]);
    await page.locator("#title").focus();
    await typing("title", "#title", TITLE);
    await point(page, "folder", "#open-projects", [0.6, 0.6]);
    await page.locator("#open-projects").click();
    const project = page.locator("#project-list li", { hasText: PROJECT });
    await project.waitFor();
    await page.waitForTimeout(200);
    await shoot(page, "projects");
    await point(page, "project", "#project-list li:last-child .use", [0.6, 0.6]);
    await project.locator(".use").click();
    await page.locator("#form").waitFor();
    await page.waitForTimeout(300);
    await shoot(page, "chosen");
    const name = await page.locator("#file-name").textContent();

    // 3. The PDF
    await point(page, "create", "#submit", [0.66, 0.6]);
    await page.locator("#submit").click();
    await page.waitForFunction(() => [...document.querySelectorAll("#sheets img")].some((img) => img.naturalWidth));
    await page.waitForTimeout(300);
    sent = { name, page: await page.evaluate(async () => {
      const data = await (await fetch(document.querySelector("#sheets img").src)).blob();
      return new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(data); });
    }) };
    await scrolling("check", 0, await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 1);
    await point(page, "send", "#send", [0.62, 0.6]);
    await page.evaluate(() => { // so that there is time for a picture of each step
      const set = setTimeout;
      window.setTimeout = (f, ms, ...more) => set(f, ms * 4, ...more);
    });
    await page.locator("#send").click();
    let step = 0;
    for (let words = ""; await page.locator("#send").isVisible(); ) {
      const now = await page.locator("#send").textContent();
      if (now !== words && /\d/.test(now)) await shoot(page, `send-${step++}`);
      words = now;
    }
    clips.send = step;
    await page.locator("#done").waitFor();
    await page.waitForTimeout(600);
    await shoot(page, "done");
  }
  await Promise.all([drawn(false), app()]);
  await drawn(true);
  return { taps, clips, places };
}

// What happens when, in seconds (reel.mjs says what each word means)
const HEADS = [[0, "start"], [1.4, "one"], [7.6, "two"], [12.9, "three"], [17, "end"]];
const SCREENS = [
  { from: 0, name: "chat" },
  { from: 1.95, name: "down", how: "up", wait: 0.75, length: 0.7 },
  { from: 4.05, name: "camera-columns", how: "fade" },
  { from: 4.85, name: "columns", how: "flash", wait: 0.3, length: 0.3 },
  { from: 6, name: "camera-bricks", how: "fade" },
  { from: 6.75, name: "bricks", how: "flash", wait: 0.25, length: 0.4 },
  { from: 7.85, name: "up", length: 0.7 },
  { from: 9.05, name: "title", wait: 0.15, length: 0.95 },
  { from: 10.65, name: "projects", how: "fade" },
  { from: 11.85, name: "chosen", how: "fade" },
  { from: 13.75, name: "check", how: "fade", wait: 0.7, length: 1 },
  { from: 16.1, name: "send", length: 0.8 },
  { from: 16.95, name: "done", how: "fade" },
  { from: 18.5, name: "chat-end", how: "down" },
  { from: 19.75, name: "pdf", how: "up" },
];
const path = ({ taps, places }) => [
  { at: 0, to: [taps.report[0] + 8, taps.report[1] + 14] },
  { at: 1.9, to: taps.report, move: 0.3, tap: true },
  { at: 2.6, to: [190, 480], move: 0.5 },
  { at: 3.4, to: [190, 480 + places.down], move: 0.7, press: true },
  { at: 4, to: taps["camera-0"], move: 0.45, tap: true },
  { at: 4.8, to: taps.shutter, move: 0.4, tap: true },
  { at: 5.95, to: taps["camera-1"], move: 0.5, tap: true },
  { at: 6.7, to: taps.shutter, move: 0.4, tap: true },
  { at: 7.75, to: [190, 110], move: 0.6 },
  { at: 8.55, to: [190, 110 + places.up], move: 0.7, press: true },
  { at: 9, to: taps.title, move: 0.4, tap: true },
  { at: 10.6, to: taps.folder, move: 0.45, tap: true },
  { at: 11.8, to: taps.project, move: 0.5, tap: true },
  { at: 13.7, to: taps.create, move: 0.6, tap: true },
  { at: 14.4, to: [190, 400], move: 0.45 },
  { at: 15.45, to: [190, 400 + places.check], move: 1, press: true },
  { at: 16.05, to: taps.send, move: 0.45, tap: true },
  { at: 19, to: [250, 420], move: 0.1 },
  { at: 19.7, to: taps.file, move: 0.5, tap: true },
];
const SEEN = [[-1, 16.6], [19, 20.2]];
const SOUNDS = HEADS.map(([from, id]) => [from + 0.25, spoken(`steps-${id}`).file]);
const LENGTH = 22.5;

const CSS = `#start { flex-direction: column; justify-content: center; align-items: flex-start; gap: 0; }
#start div { display: flex; align-items: center; gap: 16px; font-size: 42px; letter-spacing: -.02em; }
#start h1 { font-size: 128px; line-height: 1.32; }
#end p { font-size: 45px; } #end small { display: block; font-size: 29px; font-weight: 500; }
`;
const WORDS = `<div class="head" id="start"><div>${logo(52)}Photo Report</div><h1>៣ ជំហាន</h1></div>
${step("one", "១", "ចុច Report<br>រួចថតរូប")}
${step("two", "២", "បញ្ចូលចំណងជើង<br>រួចជ្រើសរើសគម្រោង")}
${step("three", "៣", "បង្កើត PDF<br>ពិនិត្យ រួចផ្ញើ")}
<div class="head" id="end"><span class="number"><svg width="78" height="78" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg></span><p>បានផ្ញើរបាយការណ៍<small>@PhotoReportbyCVN_Bot</small></p></div>`;

mkdirSync(folder, { recursive: true });
await withPhone(async (open, browser) => {
  const { clips, ...found } = await takePictures(open);
  await makeFilm(browser, {
    folder, length: LENGTH, title: "Photo Report in three steps, Khmer", css: CSS, words: WORDS,
    turns: [HEADS], bars: [1, 2, 3].map((i) => [HEADS[i][0], HEADS[i + 1][0]]), screens: SCREENS, clips, path: path(found), seen: SEEN,
    sounds: SOUNDS, copies: ["../../guide/photo-report-film-khmer.mp4"], forBot: "../../app/public/guide/film",
  });
});
