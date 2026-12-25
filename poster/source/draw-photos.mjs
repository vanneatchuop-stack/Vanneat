// Draws the six pictures of a made-up building site for the posters and the guide, into site/.
//
//   cd poster/source && node draw-photos.mjs
import { chromium } from "playwright-core";

const C = {
  night: "#0e4a48", teal: "#1f7a72", coral: "#ff6a3d", brick: "#d9481f", sky: "#bfe2f5", pink: "#ffc4d1", cream: "#fff2da", sand: "#f0d9ae",
  wood: "#b9763f", bark: "#7c4a26", white: "#ffffff", ink: "#16201c", leaf: "#2f9a55", sun: "#ffc933", concrete: "#ddd7c8", shade: "#bdb6a4", steel: "#cfd6d2",
};
const n = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
const box = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cone = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-20-150h40l44 130h-128z" fill="${C.coral}"/><path d="M-31-116h62l15 44h-92z" fill="${C.white}"/>${box(-84, -24, 168, 24, C.brick, 8)}</g>`;
const helmet = (x, y, color, dark) => `<g transform="translate(${x} ${y})"><path d="M-150 0q0-170 150-170t150 170z" fill="${color}"/><path d="M-26-168q26-14 52 0V0h-52z" fill="${dark}"/><path d="M-84-138q-34 50-30 138M84-138q34 50 30 138" fill="none" stroke="${dark}" stroke-width="12"/>${box(-184, -14, 368, 40, color, 20)}${box(-184, 10, 368, 16, dark, 8)}</g>`;

const scenes = {
  building: `${box(0, 0, 1280, 960, C.sky)}<circle cx="150" cy="150" r="72" fill="${C.sun}"/>
    <g fill="#a5cfe6">${box(40, 520, 150, 300)}${box(196, 610, 70, 200)}${box(1090, 470, 160, 350)}</g>${box(0, 800, 1280, 160, C.sand)}${box(0, 800, 1280, 22, "#dcc08d")}
    ${box(310, 560, 540, 240, C.night)}${n(2, (f) => n(5, (i) => box(340 + i * 100, 588 + f * 120, 66, 66, f && i === 2 ? C.coral : "#ffd98c", 4)))}${box(540, 708, 66, 92, C.coral, 4)}
    ${n(2, (f) => n(5, (i) => box(322 + i * 122, 340 + f * 120, 30, 110, C.shade)))}${line("M352 418H810M352 538H810", C.coral, 8)}
    ${[320, 440, 560].map((y) => box(290, y - 12, 580, 26, C.concrete) + box(290, y + 10, 580, 8, C.shade)).join("")}
    ${n(5, (i) => line(`M${326 + i * 122} 304V256M${337 + i * 122} 304V248M${348 + i * 122} 304V256`, C.brick, 7))}
    ${line(`M990 800V150M1050 800V150${n(10, (i) => `M990 ${800 - i * 65}L1050 ${735 - i * 65}M1050 ${800 - i * 65}L990 ${735 - i * 65}`)}`, C.coral, 11)}${box(940, 776, 160, 40, C.shade, 6)}
    ${line(`M400 132H1220M400 164H1000${n(20, (i) => `M${400 + i * 30} ${i % 2 ? 164 : 132}L${430 + i * 30} ${i % 2 ? 132 : 164}`)}`, C.coral, 9)}${line("M990 150L1020 60 1050 150M1020 60L560 132M1020 60L1190 132", C.coral, 9)}
    ${box(1130, 132, 92, 84, C.ink, 6)}${box(976, 164, 88, 74, C.night, 8)}${box(988, 176, 40, 34, C.sky, 4)}
    ${line("M590 164V196M590 196L520 226M590 196L660 226", C.ink, 6)}${box(490, 226, 200, 16, C.wood, 3)}${box(490, 244, 200, 16, C.bark, 3)}`,

  columns: `${box(0, 0, 1280, 960, C.sky)}${line(`M60 90V760M330 90V760M640 90V760M860 90V760M1210 90V760${n(4, (i) => `M20 ${150 + i * 170}H1260`)}M60 660L330 490M640 490L860 320M860 660L1210 490`, "#8fc2dc", 12)}
    ${box(0, 730, 1280, 230, C.concrete)}${box(0, 730, 1280, 20, C.shade)}
    ${box(150, 120, 200, 650, C.concrete)}${box(300, 120, 50, 650, C.shade)}${line("M150 330H350M150 540H350", "#a8a08c", 6)}
    ${n(4, (i) => line(`M${540 + i * 56} 60V260`, C.brick, 14))}${box(510, 230, 230, 540, C.wood)}${box(690, 230, 50, 540, C.bark)}${[290, 430, 570, 700].map((y) => box(480, y, 290, 34, C.bark, 4) + box(500, y + 8, 18, 18, C.steel, 9) + box(732, y + 8, 18, 18, C.steel, 9)).join("")}
    ${n(5, (i) => line(`M${930 + i * 46} 60V764`, C.brick, 15))}${n(12, (i) => line(`M916 ${120 + i * 56}H1128`, "#a93212", 9))}${cone(430, 890)}`,

  bricks: `${box(0, 0, 1280, 960, C.teal)}${box(0, 356, 1280, 610, C.sand)}${n(7, (row) => n(8, (i) => {
    const x = i * 196 - (row % 2 ? 98 : 0), y = 876 - row * 86;
    return row > 5 && i > 4 ? "" : box(x, y, 184, 74, [C.coral, C.brick, "#f0592c"][(i * 2 + row) % 3], 6);
  }))}${box(882, 0, 400, 434, C.teal)}${box(786, 348, 98, 86, C.teal)}${line("M0 340H1280", C.cream, 5)}
    <path d="M880 434q30-62 110-52 70-34 130 14 60-6 72 38z" fill="${C.sand}"/><g transform="translate(1010 330) rotate(-16)"><path d="M0 0L-230 58 0 116z" fill="${C.steel}"/>${line("M0 58h46v-40h34", "#97a29d", 16)}${box(76, -6, 150, 48, C.bark, 22)}</g>
    <g transform="translate(120 262)">${box(0, 0, 470, 74, C.sun, 10)}${box(196, 16, 78, 42, C.leaf, 8)}${line("M222 16v42M248 16v42", C.ink, 5)}${box(24, 18, 46, 38, C.ink, 8)}${box(400, 18, 46, 38, C.ink, 8)}</g>`,

  mixer: `${box(0, 0, 1280, 960, C.sun)}<g fill="#f0b41c">${box(60, 260, 180, 470)}${box(270, 150, 200, 580)}${box(1000, 200, 220, 530)}</g>${box(0, 730, 1280, 230, C.night)}${line("M60 880H260M360 880H560M660 880H860M960 880H1160", C.cream, 14)}
    ${box(190, 640, 1000, 60, C.ink, 10)}<path d="M930 380h150q30 0 44 30l66 140v130H930z" fill="${C.coral}"/><path d="M966 420h100q18 0 26 18l46 104H966z" fill="${C.sky}"/>${box(930, 620, 270, 60, C.brick, 10)}
    <clipPath id="drum"><path d="M250 330L400 262Q640 190 860 330 930 480 850 600 640 690 420 590L250 490z"/></clipPath><g clip-path="url(#drum)">${box(200, 150, 760, 560, C.white)}<g fill="${C.teal}"><path d="M330 150h110l150 560H480z"/><path d="M600 150h110l150 560H750z"/></g><path d="M200 560h760v160H200z" fill="${C.ink}" opacity=".12"/></g>
    <path d="M150 270h130v70l-44 60h-52z" fill="${C.brick}"/><path d="M236 480L120 650l40 26 130-150z" fill="${C.steel}"/>${box(270, 560, 60, 90, C.brick)}${box(820, 560, 50, 90, C.brick)}
    ${[380, 560, 1060].map((x) => `<circle cx="${x}" cy="730" r="78" fill="${C.ink}"/><circle cx="${x}" cy="730" r="34" fill="${C.cream}"/>`).join("")}`,

  excavator: `${box(0, 0, 1280, 960, C.pink)}<g fill="#f7adbf">${box(40, 380, 150, 380)}${box(210, 470, 110, 290)}</g><path d="M700 760Q900 470 1280 640V960H700z" fill="${C.wood}"/><path d="M0 740H760L850 960H0z" fill="${C.sand}"/><path d="M0 740H760l9 22H0z" fill="#dcc08d"/><path d="M850 960L800 838Q960 800 1090 850T1280 840V960z" fill="${C.bark}"/>
    ${line("M590 500L790 210 1010 330", C.sun, 74)}${line("M1010 330L1060 600", C.sun, 52)}${line("M640 360L800 280M900 230L1010 300", C.steel, 20)}<circle cx="790" cy="214" r="20" fill="${C.ink}"/><circle cx="1010" cy="330" r="20" fill="${C.ink}"/><path d="M990 580h140l30 60q-10 110-120 130l-30-34-30 24-24-60q50-30 34-120z" fill="${C.ink}"/>
    ${box(180, 430, 470, 170, C.sun, 26)}<path d="M180 456q0-26 26-26h74v170h-74q-26 0-26-26z" fill="${C.ink}"/><path d="M450 270h150q30 0 38 26l42 304H450z" fill="${C.night}"/><path d="M482 304h104q12 0 16 12l26 160H482z" fill="${C.sky}"/>${box(300, 470, 110, 16, "#e0a81a", 8)}${box(300, 502, 110, 16, "#e0a81a", 8)}
    ${box(330, 596, 200, 40, C.ink)}${box(150, 630, 560, 130, C.ink, 65)}${n(5, (i) => `<circle cx="${216 + i * 107}" cy="695" r="${i % 4 ? 26 : 38}" fill="${C.steel}"/>`)}`,

  helmets: `${box(0, 0, 1280, 960, C.coral)}<g transform="rotate(-3 640 300)">${box(230, 70, 820, 470, C.night, 10)}<g opacity=".95">${line("M330 450V240L520 140 710 240V450zM330 240H710M470 450V340H570V450M800 170H970M800 230H970M800 290H920M800 450H970V360H800z", C.cream, 10)}</g></g>
    ${box(0, 740, 1280, 220, C.brick)}${box(0, 740, 1280, 26, "#a93212")}${helmet(280, 780, C.sun, "#e0a81a")}${helmet(660, 820, C.white, C.steel)}${helmet(1030, 780, C.teal, C.night)}`,
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
for (const [name, drawing] of Object.entries(scenes)) {
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg width="1280" height="960" viewBox="0 0 1280 960">${drawing}</svg>`);
  await page.screenshot({ path: `site/${name}.jpg`, type: "jpeg", quality: 90 });
}
await browser.close();
