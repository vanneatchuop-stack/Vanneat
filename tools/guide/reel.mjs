// What the two films share: pictures of the phone become a film, with a few words above it and a finger that taps.
import { execFileSync } from "node:child_process";
import { copyFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FACES, finger } from "../poster/sheet.mjs";
import { sample } from "../samples/sample.mjs";

export const FPS = 30;
export const SCREEN = { width: 360, height: 600, scale: 1.5 }; // of the phone
const [LEFT, HIGH, EDGE] = [90, 340, 10]; // where its screen is in the film, which is 720 by 1280, and the edge around it
const [BROWSERS, PAGES] = [4, 2]; // that draw the film together. Each page of each browser draws its own part.
const SMALL = 320; // Telegram takes no larger picture for a film
const file = (path) => fileURLToPath(new URL(path, import.meta.url));

// The same in the film and here: a slow start and a slow end
export const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

// ---- In the app ----

export const fill = (page, query, text) => page.locator(query).evaluate((box, text) => {
  box.value = text;
  box.dispatchEvent(new Event("input", { bubbles: true }));
}, text);

// Letter by letter, as Khmer is written: { 0: nothing, 1: the first letter, ... }
export const growing = (text) => {
  const letters = [...new Intl.Segmenter("km").segment(text)].map(({ segment }) => segment);
  return Array.from({ length: letters.length + 1 }, (_, i) => letters.slice(0, i).join(""));
};

// Leaves the sample report for an empty one. Only the owner sees one of the hidden buttons, and the other one counts
// reports that are not in the film.
export async function emptyReport(page) {
  await page.addStyleTag({ content: "#open-members, #other-count { display: none !important; }" });
  await page.locator("#open-drafts").click();
  await page.locator("#new-draft").click();
  await page.waitForFunction(() => !document.querySelector("#form").hidden && !document.querySelector(".thumb"));
  while (await page.locator("#logos .logo").count()) {
    await page.locator("#logos .logo").first().click();
    await page.locator(".ask button").last().click();
  }
  for (const field of ["#project", "#location"]) await fill(page, field, "");
  await page.evaluate(() => {
    for (const box of document.querySelectorAll("#groups input:checked, #sign:checked")) box.click();
    document.activeElement.blur();
    scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
}

// ---- Drawn here, because it belongs to the phone ----

export const photo = (name) => `data:image/jpeg;base64,${readFileSync(sample(name)).toString("base64")}`;
// The camera, and what it sees
export const lens = (view) => `<div style="height: 100vh; background: #12140f">
${view}
<div style="display: grid; place-items: center; height: 130px"><i id="shutter" style="width: 64px; height: 64px; border: 5px solid #12140f; border-radius: 50%; background: #fff; box-shadow: 0 0 0 4px #fff"></i></div></div>`;
// part says which part of the photo it shows
export const camera = (photo, part) => lens(`<img alt="" src="${photo}" style="display: block; width: 100%; height: 470px; object-fit: cover; object-position: ${part}">`);
// The phone's own photos. chosen are the places of those that are ticked.
export const gallery = (photos, chosen) => `<div style="display: grid; grid-template-rows: 62px 1fr 96px; height: 100vh; background: #fff">
<b style="place-self: center; font-size: 22px">រូបថត</b>
<div style="display: grid; grid-template-columns: repeat(3, 1fr); grid-auto-rows: 118px; gap: 3px">${photos.map((photo, i) => `<span class="one" style="position: relative"><img alt="" src="${photo}" style="display: block; width: 100%; height: 100%; object-fit: cover">
<i style="position: absolute; right: 7px; bottom: 7px; box-sizing: border-box; display: grid; place-items: center; width: 30px; height: 30px; border: 2.5px solid #fff; border-radius: 50%; background: ${chosen.includes(i) ? "#12140f" : "rgb(18 20 15 / .25)"}; color: #c8f423; font: 700 17px/1 inherit">${chosen.includes(i) ? chosen.indexOf(i) + 1 : ""}</i></span>`).join("")}</div>
<b id="choose" style="place-self: center; width: 320px; border-radius: 30px; background: #12140f; color: #c8f423; font-size: 22px; line-height: 60px; text-align: center">រួចរាល់</b></div>`;

// ---- The film ----

// Words above the phone, beside the number of a step or an icon (its SVG)
export const step = (id, mark, words) => `<div class="head" id="${id}"><span class="number${mark.startsWith("<") ? " icon" : ""}">${mark}</span><p>${words}</p></div>`;

// The film as a page: draw(t) shows what it looks like after t seconds.
// turns: lists of [from, id]. In each list, one element after the other comes in, and the one before goes.
// bars: [from, to, share of the width] of each bar at the top.
// words: the elements above the phone, over: those that cover it, and css: their look.
// screens: { from, name, how, wait, length }: what the phone shows from then on. length is for a picture that moves (clips
// has their number of pictures), and how for the way to it from the one before: up, down, fade or flash.
// path: { at, to, move, tap, press }: the finger arrives there at that time, and then taps. move says how long it takes, and
// press that it drags the page along. seen: when the finger is in the film.
// stages: [from, id] of what slides up from the bottom, over everything before.
const page = ({ title, css = "", words, over = "", turns, bars, screens, clips, path, seen, stages = [] }) => `<!doctype html><html lang="km"><head><meta charset="utf-8"><title>${title}</title><style>
${FACES}
body { position: relative; width: 720px; height: 1280px; margin: 0; overflow: hidden; background: #c8f423; color: #12140f; font: 700 50px/1.5 "Google Sans"; }
p, h1 { margin: 0; white-space: nowrap; }
.bars { position: absolute; top: 34px; left: 80px; display: flex; gap: 12px; width: 560px; }
.bars span { flex: 1; height: 9px; border-radius: 5px; overflow: hidden; background: rgb(18 20 15 / .18); }
.bars i { display: block; height: 100%; border-radius: 5px; background: #12140f; }
.head { position: absolute; top: 58px; left: 80px; display: flex; align-items: center; gap: 28px; width: 560px; height: 262px; }
.number { flex: none; display: grid; place-items: center; width: 134px; height: 134px; border-radius: 50%; background: #12140f; color: #c8f423; font-size: 84px; line-height: 1; }
.phone { position: absolute; left: ${LEFT - EDGE}px; top: ${HIGH - EDGE}px; width: 540px; height: 900px; border: ${EDGE}px solid #12140f; border-radius: 62px; overflow: hidden; background: #e9ebe5; isolation: isolate; }
.phone img { position: absolute; inset: 0; width: 540px; height: 900px; }
#flash { position: absolute; inset: 0; z-index: 3; background: #fff; }
#ring { position: absolute; border-radius: 50%; border: 5px solid #fff; background: rgb(18 20 15 / .35); }
#finger { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
${css}</style></head><body>
<div class="bars">${bars.map(([, , share = 1]) => `<span style="flex-grow: ${share}"><i></i></span>`).join("")}</div>
${words}
<div class="phone"><div id="flash"></div></div>
<div id="ring"></div><div id="finger">${finger(0, 0, 118)}</div>
${over}
<script>
const turns = ${JSON.stringify(turns)}, bars = ${JSON.stringify(bars)}, screens = ${JSON.stringify(screens)}, clips = ${JSON.stringify(clips)}, path = ${JSON.stringify(path)}, seen = ${JSON.stringify(seen)}, stages = ${JSON.stringify(stages)};
const $ = (id) => document.getElementById(id);
const ease = ${ease};
const part = (t, from, length) => Math.min(1, Math.max(0, (t - from) / length));
const pictureOf = ({ from, name, wait = 0, length }, t) => {
  if (!clips[name]) return name;
  return name + "-" + Math.min(clips[name] - 1, Math.floor(part(t, from + wait, length) * clips[name]));
};

const pictures = new Map(); // those that are loaded: the ones on the phone now
let shown = [];
function show(name, z, more = "") {
  if (!pictures.has(name)) {
    const picture = Object.assign(new Image(), { alt: "", decoding: "sync", src: name + ".png" });
    document.querySelector(".phone").prepend(picture);
    pictures.set(name, picture);
  }
  pictures.get(name).style.cssText = "z-index: " + z + "; " + more;
  shown.push(name);
}

window.draw = async (t) => {
  for (const list of turns) list.forEach(([from, id], i) => {
    const come = i ? ease(part(t, from + 0.1, 0.35)) : 1;
    const go = list[i + 1] ? ease(part(t, list[i + 1][0] - 0.1, 0.25)) : 0;
    $(id).style.cssText = "opacity: " + come * (1 - go) + "; transform: translateY(" + ((1 - come) * 60 - go * 60) + "px)";
  });
  document.querySelectorAll(".bars i").forEach((bar, i) => {
    const [from, to] = bars[i];
    bar.style.width = 100 * part(t, from, to - from) + "%";
  });
  for (const [from, id] of stages) $(id).style.cssText = t < from ? "visibility: hidden" : "transform: translateY(" + (1 - ease(part(t, from, 0.6))) * 1280 + "px)";

  shown = [];
  const i = screens.findLastIndex(({ from }) => from <= t);
  const [before, now] = [screens[i - 1], screens[i]];
  const picture = pictureOf(now, t);
  const way = ease(part(t, now.from, now.how === "fade" ? 0.15 : 0.45));
  if (before && way < 1 && now.how && now.how !== "flash") {
    const last = pictureOf(before, now.from);
    const round = "; border-radius: 40px 40px 0 0";
    show(last, now.how === "down" ? 2 : 1, now.how === "down" ? "transform: translateY(" + way * 900 + "px)" + round : "");
    if (picture !== last) show(picture, now.how === "down" ? 1 : 2, now.how === "up" ? "transform: translateY(" + (1 - way) * 900 + "px)" + round : now.how === "fade" ? "opacity: " + way : "");
  } else show(picture, 1);
  $("flash").style.opacity = now.how === "flash" ? 1 - part(t, now.from, 0.3) : 0;

  const k = path.findIndex(({ at }) => at > t);
  const [a, b] = k < 0 ? [path.at(-1)] : [path[Math.max(0, k - 1)], path[k]];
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

  for (const [name, picture] of pictures) {
    if (shown.includes(name)) await picture.decode();
    else {
      picture.remove();
      pictures.delete(name);
    }
  }
};
</script></body></html>`;

// ---- The voice ----

const RATE = 48000; // samples per second
const HEAD = 44; // bytes before the samples of a WAV file

// What the voice says in a scene (voice.py makes these clips): { file, seconds }
export function spoken(name) {
  const path = file(`voice/${name}.m4a`);
  const [, seconds] = /estimated duration: ([\d.]+)/.exec(execFileSync("afinfo", [path], { encoding: "utf8" }));
  return { file: path, seconds: Number(seconds) };
}

// All clips as one sound, each from its second on: sounds is [from, file] of each
function soundtrack(folder, length, sounds) {
  const samples = new Int16Array(Math.round(length * RATE));
  for (const [i, [from, clip]] of sounds.entries()) {
    const wav = `${folder}/voice-${i}.wav`;
    execFileSync("afconvert", ["-f", "WAVE", "-d", `LEI16@${RATE}`, "-c", "1", clip, wav]);
    const data = readFileSync(wav), start = data.indexOf("data") + 8; // the samples come after that word and their number
    const said = new Int16Array(data.buffer.slice(data.byteOffset + start, data.byteOffset + data.length - ((data.length - start) % 2)));
    const at = Math.round(from * RATE);
    if (at + said.length > samples.length) console.log("FAIL the film ends before the words:", clip);
    said.subarray(0, samples.length - at).forEach((value, k) => { samples[at + k] += value; });
  }
  const head = Buffer.alloc(HEAD);
  head.write("RIFF", 0);
  head.writeUInt32LE(HEAD - 8 + samples.byteLength, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // samples as they are
  head.writeUInt16LE(1, 22); // one channel
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(samples.byteLength, 40);
  writeFileSync(`${folder}/voice.wav`, Buffer.concat([head, Buffer.from(samples.buffer)]));
  return `${folder}/voice.wav`;
}

// ---- Making it ----

// Draws the film, turns it into <folder>/film.mp4 and copies it to these places. It needs a Mac, because of film.swift.
// sounds: [from, file] of what is heard. forBot: the place for the bot's copy, without .mp4. A small picture comes beside it,
// for a chat that has not loaded the film yet.
export async function makeFilm(browser, { folder, length, copies = [], forBot, sounds = [], ...film }) {
  writeFileSync(`${folder}/film.html`, page(film));
  for (const name of readdirSync(folder)) if (name.startsWith("frame-")) rmSync(`${folder}/${name}`); // of an earlier film
  const frames = Math.round(length * FPS), parts = BROWSERS * PAGES;
  const others = await Promise.all(Array.from({ length: BROWSERS - 1 }, () => browser.browserType().launch({ channel: "chrome" })));
  await Promise.all(Array.from({ length: parts }, async (_, part) => {
    const view = await [browser, ...others][part % BROWSERS].newPage({ viewport: { width: 720, height: 1280 } });
    view.on("pageerror", (err) => console.log("FAIL", err.message));
    await view.goto(`file://${folder}/film.html`);
    await view.evaluate(() => document.fonts.ready);
    if (!part) {
      for (const words of await view.evaluate(() => [...document.querySelectorAll(".head p")].filter((p) => p.getBoundingClientRect().right > 660).map((p) => p.innerText))) console.log("FAIL too wide:", words);
    }
    const [first, end] = [part, part + 1].map((i) => Math.round((i * frames) / parts));
    for (let i = first; i < end; i++) {
      await view.evaluate((t) => window.draw(t), i / FPS);
      await view.screenshot({ path: `${folder}/frame-${String(i).padStart(4, "0")}.png` });
    }
    await view.close();
  }));
  await Promise.all(others.map((other) => other.close()));
  const made = `${folder}/film.mp4`, sound = sounds.length ? [soundtrack(folder, frames / FPS, sounds)] : [];
  execFileSync("swift", ["-suppress-warnings", file("film.swift"), folder, String(FPS), made, ...sound], { stdio: "inherit" });
  for (const place of forBot ? [...copies, `${forBot}.mp4`] : copies) copyFileSync(made, file(place));
  if (forBot) execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "80", "-Z", String(SMALL), `${folder}/frame-0025.png`, "--out", file(`${forBot}.jpg`)], { stdio: "ignore" });
}
