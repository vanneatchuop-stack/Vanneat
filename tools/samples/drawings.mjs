// Draws the five pictures of a made-up building site for the poster, the guides and the films into samples/.
//
//   node tools/samples/drawings.mjs
import { chromium } from "playwright-core";
import { sample } from "./sample.mjs";

const C = {
  night: "#0e4a48", teal: "#1f7a72", coral: "#ff6a3d", brick: "#d9481f", sky: "#bfe2f5", cream: "#fff2da", sand: "#f0d9ae",
  wood: "#b9763f", bark: "#7c4a26", white: "#ffffff", ink: "#16201c", leaf: "#2f9a55", sun: "#ffc933", concrete: "#ddd7c8", shade: "#bdb6a4", steel: "#cfd6d2",
};
const n = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
const box = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cone = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-20-150h40l44 130h-128z" fill="${C.coral}"/><path d="M-31-116h62l15 44h-92z" fill="${C.white}"/>${box(-84, -24, 168, 24, C.brick, 8)}</g>`;

// The building site with its crane, whose load hangs this low.
const site = (work, low) => `${box(0, 0, 1280, 960, C.sky)}<circle cx="150" cy="150" r="72" fill="${C.sun}"/>
    <g fill="#a5cfe6">${box(40, 520, 150, 300)}${box(196, 610, 70, 200)}${box(1090, 470, 160, 350)}</g>${box(0, 800, 1280, 160, C.sand)}${box(0, 800, 1280, 22, "#dcc08d")}
    ${work}
    ${line(`M990 800V150M1050 800V150${n(10, (i) => `M990 ${800 - i * 65}L1050 ${735 - i * 65}M1050 ${800 - i * 65}L990 ${735 - i * 65}`)}`, C.coral, 11)}${box(940, 776, 160, 40, C.shade, 6)}
    ${line(`M400 132H1220M400 164H1000${n(20, (i) => `M${400 + i * 30} ${i % 2 ? 164 : 132}L${430 + i * 30} ${i % 2 ? 132 : 164}`)}`, C.coral, 9)}${line("M990 150L1020 60 1050 150M1020 60L560 132M1020 60L1190 132", C.coral, 9)}
    ${box(1130, 132, 92, 84, C.ink, 6)}${box(976, 164, 88, 74, C.night, 8)}${box(988, 176, 40, 34, C.sky, 4)}
    ${line(`M590 164V${low}M590 ${low}L520 ${low + 30}M590 ${low}L660 ${low + 30}`, C.ink, 6)}${box(490, low + 30, 200, 16, C.wood, 3)}${box(490, low + 48, 200, 16, C.bark, 3)}`;

const scenes = {
  foundation: site(`<path d="M250 800L300 880H860L910 800z" fill="${C.wood}"/><path d="M288 862L300 880H860L872 862z" fill="${C.bark}"/>
    ${n(5, (i) => box(322 + i * 122, 800, 34, 66, C.concrete) + line(`M${330 + i * 122} 800V722M${339 + i * 122} 800V712M${348 + i * 122} 800V722`, C.brick, 7))}`, 560),

  building: site(`${box(310, 560, 540, 240, C.night)}${n(2, (f) => n(5, (i) => box(340 + i * 100, 588 + f * 120, 66, 66, f && i === 2 ? C.coral : "#ffd98c", 4)))}${box(540, 708, 66, 92, C.coral, 4)}
    ${n(2, (f) => n(5, (i) => box(322 + i * 122, 340 + f * 120, 30, 110, C.shade)))}${line("M352 418H810M352 538H810", C.coral, 8)}
    ${[320, 440, 560].map((y) => box(290, y - 12, 580, 26, C.concrete) + box(290, y + 10, 580, 8, C.shade)).join("")}
    ${n(5, (i) => line(`M${326 + i * 122} 304V256M${337 + i * 122} 304V248M${348 + i * 122} 304V256`, C.brick, 7))}`, 196),

  columns: `${box(0, 0, 1280, 960, C.sky)}${line(`M60 90V760M330 90V760M640 90V760M860 90V760M1210 90V760${n(4, (i) => `M20 ${150 + i * 170}H1260`)}M60 660L330 490M640 490L860 320M860 660L1210 490`, "#8fc2dc", 12)}
    ${box(0, 730, 1280, 230, C.concrete)}${box(0, 730, 1280, 20, C.shade)}
    ${box(150, 120, 200, 650, C.concrete)}${box(300, 120, 50, 650, C.shade)}${line("M150 330H350M150 540H350", "#a8a08c", 6)}
    ${n(4, (i) => line(`M${540 + i * 56} 60V260`, C.brick, 14))}${box(510, 230, 230, 540, C.wood)}${box(690, 230, 50, 540, C.bark)}${[290, 430, 570, 700].map((y) => box(480, y, 290, 34, C.bark, 4) + box(500, y + 8, 18, 18, C.steel, 9) + box(732, y + 8, 18, 18, C.steel, 9)).join("")}
    ${n(5, (i) => line(`M${930 + i * 46} 60V764`, C.brick, 15))}${n(12, (i) => line(`M916 ${120 + i * 56}H1128`, "#a93212", 9))}${cone(430, 890)}`,

  stairs: `${box(0, 0, 1280, 960, C.night)}${box(860, 90, 230, 250, C.sky, 4)}${line("M975 90V340M860 215H1090", C.cream, 10)}${box(0, 800, 1280, 160, C.concrete)}${box(0, 800, 1280, 20, C.shade)}
    <path d="M150 800${n(7, (i) => `V${730 - i * 70}H${270 + i * 120}`)}H1280V430H1100L520 800z" fill="${C.concrete}"/><path d="M1280 430H1100L520 800H600L1130 462H1280z" fill="${C.shade}"/>
    ${n(7, (i) => box(150 + i * 120, 730 - i * 70, i > 5 ? 420 : 128, 14, C.white) + box(150 + i * 120, 744 - i * 70, 12, 56, C.shade))}
    ${n(4, (i) => line(`M${206 + i * 240} ${726 - i * 140}V${560 - i * 140}`, C.coral, 14))}${line("M206 560L926 140H1280M206 640L926 220H1280M1190 306V140", C.coral, 14)}${cone(1010, 890)}`,

  bricks: `${box(0, 0, 1280, 960, C.teal)}${box(0, 356, 1280, 610, C.sand)}${n(7, (row) => n(8, (i) => {
    const x = i * 196 - (row % 2 ? 98 : 0), y = 876 - row * 86;
    return row > 5 && i > 4 ? "" : box(x, y, 184, 74, [C.coral, C.brick, "#f0592c"][(i * 2 + row) % 3], 6);
  }))}${box(882, 0, 400, 434, C.teal)}${box(786, 348, 98, 86, C.teal)}${line("M0 340H1280", C.cream, 5)}
    <path d="M880 434q30-62 110-52 70-34 130 14 60-6 72 38z" fill="${C.sand}"/><g transform="translate(1010 330) rotate(-16)"><path d="M0 0L-230 58 0 116z" fill="${C.steel}"/>${line("M0 58h46v-40h34", "#97a29d", 16)}${box(76, -6, 150, 48, C.bark, 22)}</g>
    <g transform="translate(120 262)">${box(0, 0, 470, 74, C.sun, 10)}${box(196, 16, 78, 42, C.leaf, 8)}${line("M222 16v42M248 16v42", C.ink, 5)}${box(24, 18, 46, 38, C.ink, 8)}${box(400, 18, 46, 38, C.ink, 8)}</g>`,
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
for (const [name, drawing] of Object.entries(scenes)) {
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg width="1280" height="960" viewBox="0 0 1280 960">${drawing}</svg>`);
  await page.screenshot({ path: sample(name), type: "jpeg", quality: 90 });
}
await browser.close();
