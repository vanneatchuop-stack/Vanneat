// Makes the film for beginners: a report in three steps, about 20 seconds in Khmer, without sound.
//
//   node guide/source/film.mjs <folder>
//
// It needs a Mac, because film.swift turns the pictures into the film. The bot sends it after Start, as public/film.mp4.
//
// What the phone shows is the real app with the made-up building site of the posters. Only the chat and the camera are
// drawn here, because they belong to Telegram and to the phone.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withPhone } from "../../poster/source/phone.mjs";
import { FACES, finger, logo } from "../../poster/source/sheet.mjs";
import { chat, opened, report, START, TOP } from "./chat.mjs";

const folder = process.argv[2];
const FPS = 30, LENGTH = 22.5;
const SCREEN = { width: 360, height: 600, scale: 1.5 }; // of the phone
const [LEFT, HIGH, EDGE] = [90, 340, 10]; // where its screen is in the film, which is 720 by 1280, and the edge around it
const TITLE = "វឌ្ឍនភាពប្រចាំសប្តាហ៍";
const PHOTOS = [["columns", "សសរ", "50%"], ["bricks", "រៀបឥដ្ឋ", "10%"]]; // the last one says which part the camera shows
const PROJECT = "Riverside Tower";
const file = (path) => fileURLToPath(new URL(path, import.meta.url));

// The same in the film and here: a slow start and a slow end
const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

const jpeg = (data) => `data:image/jpeg;base64,${data.toString("base64")}`;
const camera = (photo, part) => `<div style="height: 100vh; background: #12140f">
<img alt="" src="${photo}" style="display: block; width: 100%; height: 470px; object-fit: cover; object-position: ${part}">
<div style="display: grid; place-items: center; height: 130px"><i id="shutter" style="width: 64px; height: 64px; border: 5px solid #12140f; border-radius: 50%; background: #fff; box-shadow: 0 0 0 4px #fff"></i></div></div>`;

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
    for (const [name, , part] of PHOTOS) await show(`camera-${name}`, camera(jpeg(readFileSync(file(`../../poster/source/site/${name}.jpg`))), part));
    await point(page, "shutter", "#shutter", [0.55, 0.6]);
  }

  async function app() {
    const page = await open("km", SCREEN);
    const type = (query, text) => page.locator(query).evaluate((box, text) => {
      box.value = text;
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }, text);
    // Letter by letter, as Khmer is written
    const typing = async (name, query, text) => {
      const letters = [...new Intl.Segmenter("km").segment(text)].map(({ segment }) => segment);
      for (let i = 0; i <= letters.length; i++) {
        await type(query, letters.slice(0, i).join(""));
        await shoot(page, `${name}-${i}`);
      }
      clips[name] = letters.length + 1;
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

    // An empty report. Only the owner sees one of the hidden buttons, and the other one counts reports that are not in the film.
    await page.addStyleTag({ content: "#open-members, #other-count { display: none !important; }" });
    await page.locator("#open-drafts").click();
    await page.locator("#new-draft").click();
    await page.waitForFunction(() => !document.querySelector("#form").hidden && !document.querySelector(".thumb"));
    while (await page.locator("#logos .logo").count()) {
      await page.locator("#logos .logo").first().click();
      await page.locator(".ask button").last().click();
    }
    for (const field of ["#project", "#location"]) await type(field, "");
    await page.evaluate(() => {
      for (const box of document.querySelectorAll("#groups input:checked, #sign:checked")) box.click();
      document.activeElement.blur();
      scrollTo(0, 0);
    });
    await page.waitForTimeout(400);

    // 1. Photos
    const down = await page.locator(".photos").evaluate((e) => Math.round(e.getBoundingClientRect().top - 14));
    await scrolling("down", 0, down, 0.7);
    for (const [i, [name, words]] of PHOTOS.entries()) {
      await point(page, `camera-${i}`, ".camera", [0.6, 0.6]);
      await page.setInputFiles("#camera", file(`../../poster/source/site/${name}.jpg`));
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

// What happens when, in seconds. length is for a picture that moves, and how for the way to the next one.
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
// The finger arrives there at that time, and then taps. move says how long it takes, and press that it drags the page along.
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
const SEEN = [[-1, 16.6], [19, 20.2]]; // when the finger is in the film

const step = (id, number, words) => `<div class="head" id="${id}"><span class="number">${number}</span><p>${words}</p></div>`;

const page = ({ taps, clips, places }) => {
  const pictures = SCREENS.flatMap(({ name }) => (clips[name] ? Array.from({ length: clips[name] }, (_, i) => `${name}-${i}`) : [name]));
  return `<!doctype html><html lang="km"><head><meta charset="utf-8"><title>Photo Report in three steps, Khmer</title><style>
${FACES}
body { position: relative; width: 720px; height: 1280px; margin: 0; overflow: hidden; background: #c8f423; color: #12140f; font: 700 50px/1.5 "Kantumruy Pro"; }
p, h1 { margin: 0; white-space: nowrap; }
.bars { position: absolute; top: 34px; left: 80px; display: flex; gap: 12px; width: 560px; }
.bars span { flex: 1; height: 9px; border-radius: 5px; overflow: hidden; background: rgb(18 20 15 / .18); }
.bars i { display: block; height: 100%; border-radius: 5px; background: #12140f; }
.head { position: absolute; top: 58px; left: 80px; display: flex; align-items: center; gap: 28px; width: 560px; height: 262px; }
#start { flex-direction: column; justify-content: center; align-items: flex-start; gap: 0; }
#start div { display: flex; align-items: center; gap: 16px; font-size: 42px; letter-spacing: -.02em; }
#start h1 { font-size: 128px; line-height: 1.32; }
.number { flex: none; display: grid; place-items: center; width: 134px; height: 134px; border-radius: 50%; background: #12140f; color: #c8f423; font-size: 84px; line-height: 1; }
#end p { font-size: 45px; } #end small { display: block; font-size: 29px; font-weight: 500; }
.phone { position: absolute; left: ${LEFT - EDGE}px; top: ${HIGH - EDGE}px; width: 540px; height: 900px; border: ${EDGE}px solid #12140f; border-radius: 62px; overflow: hidden; background: #e9ebe5; isolation: isolate; }
.phone img { position: absolute; inset: 0; width: 540px; height: 900px; visibility: hidden; }
#flash { position: absolute; inset: 0; z-index: 3; background: #fff; }
#ring { position: absolute; border-radius: 50%; border: 5px solid #fff; background: rgb(18 20 15 / .35); }
#finger { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
</style></head><body>
<div class="bars"><span><i></i></span><span><i></i></span><span><i></i></span></div>
<div class="head" id="start"><div>${logo(52)}Photo Report</div><h1>៣ ជំហាន</h1></div>
${step("one", "១", "ចុច Report<br>រួចថតរូប")}
${step("two", "២", "បញ្ចូលចំណងជើង<br>រួចជ្រើសរើសគម្រោង")}
${step("three", "៣", "បង្កើត PDF<br>ពិនិត្យ រួចផ្ញើ")}
<div class="head" id="end"><span class="number"><svg width="78" height="78" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg></span><p>បានផ្ញើរបាយការណ៍<small>@PhotoReportbyCVN_Bot</small></p></div>
<div class="phone">${pictures.map((name) => `<img alt="" id="${name}" src="${name}.png" decoding="sync">`).join("")}<div id="flash"></div></div>
<div id="ring"></div><div id="finger">${finger(0, 0, 118)}</div>
<script>
const heads = ${JSON.stringify(HEADS)}, screens = ${JSON.stringify(SCREENS)}, clips = ${JSON.stringify(clips)}, path = ${JSON.stringify(path({ taps, places }))}, seen = ${JSON.stringify(SEEN)};
const $ = (id) => document.getElementById(id);
const ease = ${ease};
const part = (t, from, length) => Math.min(1, Math.max(0, (t - from) / length));
const pictureOf = ({ from, name, wait = 0, length }, t) => {
  if (!clips[name]) return $(name);
  return $(name + "-" + Math.min(clips[name] - 1, Math.floor(part(t, from + wait, length) * clips[name])));
};
let shown = [];
function show(picture, z, more = "") {
  picture.style.cssText = "visibility: visible; z-index: " + z + "; " + more;
  shown.push(picture);
}

window.draw = (t) => {
  heads.forEach(([from, id], i) => {
    const come = i ? ease(part(t, from + 0.1, 0.35)) : 1;
    const go = heads[i + 1] ? ease(part(t, heads[i + 1][0] - 0.1, 0.25)) : 0;
    $(id).style.cssText = "opacity: " + come * (1 - go) + "; transform: translateY(" + ((1 - come) * 60 - go * 60) + "px)";
  });
  document.querySelectorAll(".bars i").forEach((bar, i) => {
    const [from, to] = [heads[i + 1][0], heads[i + 2][0]];
    bar.style.width = 100 * part(t, from, to - from) + "%";
  });

  for (const picture of shown) picture.style.cssText = "";
  shown = [];
  const i = screens.findLastIndex(({ from }) => from <= t);
  const [before, now] = [screens[i - 1], screens[i]];
  const picture = pictureOf(now, t);
  const way = ease(part(t, now.from, now.how === "fade" ? 0.15 : 0.45));
  if (before && way < 1 && now.how && now.how !== "flash") {
    const last = pictureOf(before, now.from);
    const round = "; border-radius: 40px 40px 0 0";
    show(last, now.how === "down" ? 2 : 1, now.how === "down" ? "transform: translateY(" + way * 900 + "px)" + round : "");
    show(picture, now.how === "down" ? 1 : 2, now.how === "up" ? "transform: translateY(" + (1 - way) * 900 + "px)" + round : now.how === "fade" ? "opacity: " + way : "");
  } else show(picture, 1);
  $("flash").style.opacity = now.how === "flash" ? 1 - part(t, now.from, 0.3) : 0;

  const k = path.findIndex(({ at }) => at > t);
  const [a, b] = k < 0 ? [path.at(-1)] : [path[k - 1], path[k]];
  const go = b ? ease(part(t, b.at - b.move, b.move)) : 0;
  const [x, y] = [0, 1].map((axis) => a.to[axis] + ((b ?? a).to[axis] - a.to[axis]) * go);
  const place = (x, y) => "translate(" + (${LEFT} + x * 1.5) + "px, " + (${HIGH} + y * 1.5) + "px)";
  let pressed = b?.press ? Math.min(part(t, b.at - b.move - 0.08, 0.08), 1) : 0;
  let ring = 1, where = [0, 0];
  for (const { at, to, tap, press } of path) {
    if (tap || press) pressed = Math.max(pressed, tap ? part(t, at - 0.08, 0.08) * (1 - part(t, at + 0.05, 0.12)) : t > at ? 1 - part(t, at, 0.12) : 0);
    if (tap && t >= at && t < at + 0.45) [ring, where] = [part(t, at, 0.45), to];
  }
  $("finger").style.cssText = "transform: " + place(x, y) + " scale(" + (1 - pressed * 0.12) + "); opacity: " + Math.max(...seen.map(([from, to]) => part(t, from, 0.2) * (1 - part(t, to - 0.25, 0.25))));
  const size = 40 + 110 * (1 - (1 - ring) ** 3);
  $("ring").style.cssText = "transform: " + place(...where) + "; width: " + size + "px; height: " + size + "px; margin: " + (-size / 2 - 5) + "px; opacity: " + (1 - ring);
};
</script></body></html>`;
};

mkdirSync(folder, { recursive: true });
await withPhone(async (open, browser) => {
  writeFileSync(`${folder}/film.html`, page(await takePictures(open)));
  const [frames, at] = [LENGTH * FPS, 8]; // this many are drawn at a time
  await Promise.all(Array.from({ length: at }, async (_, first) => {
    const view = await browser.newPage({ viewport: { width: 720, height: 1280 } });
    view.on("pageerror", (err) => console.log("FAIL", err.message));
    await view.goto(`file://${folder}/film.html`);
    await view.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
    });
    for (let i = first; i < frames; i += at) {
      await view.evaluate((t) => window.draw(t), i / FPS);
      await view.screenshot({ path: `${folder}/frame-${String(i).padStart(4, "0")}.png` });
    }
  }));
});
execFileSync("swift", ["-suppress-warnings", file("film.swift"), folder, String(FPS), `${folder}/film.mp4`], { stdio: "inherit" });
for (const path of ["../photo-report-film-khmer.mp4", "../../public/film.mp4"]) copyFileSync(`${folder}/film.mp4`, file(path));
