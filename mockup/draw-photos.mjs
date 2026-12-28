// Draws the four sample "photos", two made-up logos and a made-up floor plan into site-photos/.
//
//   cd mockup && node draw-photos.mjs
import { chromium } from "playwright-core";
import { FACES } from "../poster/source/sheet.mjs"; // the app's font
const tex = (id, f, dark, seed) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="5" seed="${seed}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${dark} 0 0 0 -${dark * 0.42}"/><feComposite in2="SourceGraphic" operator="in"/><feBlend in2="SourceGraphic" mode="multiply"/></filter>`;
const rough = `<filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="8"/><feDisplacementMap in="SourceGraphic" scale="26"/></filter><filter id="soft"><feGaussianBlur stdDeviation="22"/></filter><filter id="soft2"><feGaussianBlur stdDeviation="7"/></filter>`;
const wall = `<defs><linearGradient id="wall" x2="1" y2=".3"><stop stop-color="#d9d3c3"/><stop offset="1" stop-color="#bdb5a2"/></linearGradient><linearGradient id="pipe2"><stop stop-color="#eef0ee"/><stop offset=".5" stop-color="#c3c8c6"/><stop offset="1" stop-color="#7f8583"/></linearGradient><linearGradient id="pipe" x2="0" y2="1"><stop stop-color="#eef0ee"/><stop offset=".5" stop-color="#c3c8c6"/><stop offset="1" stop-color="#7f8583"/></linearGradient></defs>
    <g filter="url(#c)"><rect width="1280" height="960" fill="url(#wall)"/><path d="M0 0h1280v150H0z" fill="#a09a8c"/><path d="M0 846h1280v114H0z" fill="#8c8577"/></g><path d="M0 150h1280v40H0z" fill="#5b5548" opacity=".35" filter="url(#soft2)"/>
    <path d="M0 226h1280v14H0z" fill="#3c382f" opacity=".35" filter="url(#soft2)"/><rect y="168" width="1280" height="58" fill="url(#pipe)"/>
    <g fill="#77736a"><rect x="240" y="150" width="26" height="92" rx="4"/><rect x="1040" y="150" width="26" height="92" rx="4"/></g>`;
const scenes = {
  column: `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#a9c6dc"/><stop offset="1" stop-color="#e9e6dc"/></linearGradient><linearGradient id="col"><stop stop-color="#7f7d77"/><stop offset=".18" stop-color="#b9b6ad"/><stop offset=".62" stop-color="#cbc8bf"/><stop offset="1" stop-color="#8f8c84"/></linearGradient></defs>
    <rect width="1280" height="960" fill="url(#sky)"/><path d="M0 420h330v-90h210v60h260v-140h190v170h290v540H0z" fill="#93a09f" opacity=".55" filter="url(#soft2)"/>
    <g filter="url(#c)"><path d="M0 0h1280v120L0 190z" fill="#8a8780"/><path d="M0 190L1280 120v46L0 250z" fill="#6c6963"/><path d="M0 770h1280v190H0z" fill="#a39c8d"/></g>
    <path d="M840 800l440 60v100H700z" fill="#3d3a34" opacity=".4" filter="url(#soft)"/>
    <g filter="url(#c)"><rect x="440" y="140" width="400" height="720" fill="url(#col)"/></g>
    <g stroke="#7b776d" stroke-width="3" opacity=".55"><path d="M440 330h400M440 560h400M440 762h400"/></g>
    <g fill="#77736a"><circle cx="500" cy="400" r="8"/><circle cx="780" cy="400" r="8"/><circle cx="500" cy="640" r="8"/><circle cx="780" cy="640" r="8"/></g>
    <g transform="translate(120 610)"><path d="M0 250h190M95 250V60" stroke="#d8d4c8" stroke-width="0"/><path d="M60 250L88 30h22l28 220z" fill="#e2581f"/><path d="M74 150h50l5 38H69zM82 82h34l3 28H79z" fill="#f3efe6"/><rect x="34" y="244" width="130" height="20" rx="6" fill="#b84413"/></g>`,
  wall,
  pipe: `${wall}
    <rect x="640" y="154" width="150" height="86" rx="10" fill="url(#pipe)"/><path d="M640 170h150M640 224h150" stroke="#8d9391" stroke-width="4"/>
    <path d="M690 240h50v606h-50z" fill="url(#pipe2)"/><rect x="676" y="470" width="78" height="60" rx="8" fill="url(#pipe2)"/><rect x="664" y="640" width="102" height="22" rx="4" fill="#77736a"/><circle cx="715" cy="560" r="34" fill="none" stroke="#c22a1c" stroke-width="12"/><path d="M715 526v68M681 560h68" stroke="#c22a1c" stroke-width="9"/>`,
  rebar: `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#b8a98c"/><stop offset="1" stop-color="#8f7d5e"/></linearGradient><linearGradient id="bar" x2="0" y2="1"><stop stop-color="#c07a4c"/><stop offset=".5" stop-color="#8d4a28"/><stop offset="1" stop-color="#4c2513"/></linearGradient></defs>
    <g filter="url(#c)"><rect width="1280" height="960" fill="url(#g)"/><path d="M0 0h1280v120L0 180z" fill="#cda56a"/><path d="M0 180L1280 120v30L0 214z" fill="#8a6a3b"/></g>
    ${[0,1,2,3,4,5,6].map(i=>{const x=-60+i*220;return `<path d="M${x+18} 214L${x+18+(x-640)*.32} 960" stroke="#2e2212" stroke-width="26" opacity=".35" filter="url(#soft2)"/><path d="M${x} 200L${x+(x-640)*.34} 960" stroke="#7d4124" stroke-width="24"/><path d="M${x-5} 200L${x-5+(x-640)*.34} 960" stroke="#c98455" stroke-width="6" stroke-dasharray="9 8"/>`}).join('')}
    ${[250,340,450,585,750,930].map((y,i)=>`<path d="M0 ${y+20}h1280" stroke="#2e2212" stroke-width="${18+i*3}" opacity=".32" filter="url(#soft2)"/><rect y="${y-8-i}" width="1280" height="${18+i*3}" fill="url(#bar)"/><path d="M0 ${y-3}h1280" stroke="#d79a6d" stroke-width="${3+i*.7}" stroke-dasharray="8 9" opacity=".8"/>`).join('')}
    <g fill="#c9c6bd">${[[230,470],[690,470],[1090,610],[380,775],[880,775]].map(([x,y])=>`<path d="M${x} ${y}h54l12 44h-78z"/><path d="M${x-12} ${y+44}h78v12h-78z" fill="#8d8a81"/>`).join('')}</g>
    <g transform="translate(560 640) rotate(-9)"><rect width="430" height="42" rx="4" fill="#f0c21b"/><path d="${Array.from({length:21},(_,i)=>`M${10+i*20} 0v${i%5?14:26}`).join('')}" stroke="#2a2410" stroke-width="3"/></g>`,
};
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 1280, height: 960 } });
const seeds = { column: 3, wall: 4, pipe: 4, rebar: 5 }; // the same wall before and after the work
for (const [name, body] of Object.entries(scenes)) {
  await p.setContent(`<style>body{margin:0}svg{display:block}</style><svg width="1280" height="960" viewBox="0 0 1280 960"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .5 0 0 0 -.12"/></filter>${tex("c", ".022 .034", 0.95, seeds[name])}${rough}${body}<radialGradient id="v" r=".78"><stop offset=".55" stop-opacity="0"/><stop offset="1" stop-opacity=".42"/></radialGradient><rect width="1280" height="960" filter="url(#grain)" opacity=".3"/><rect width="1280" height="960" fill="url(#v)"/></svg>`);
  await p.screenshot({ path: `site-photos/${name}.jpg`, type: "jpeg", quality: 82 });
}
// Two made-up company logos.
const logos = {
  tower: [520, `<svg width="520" height="150" viewBox="0 0 520 150"><path d="M20 130V52l36-24v102zM64 130V20l40 26v84z" fill="#0b5c6b"/><path d="M12 138c26-12 40 10 62 0s26-10 40 0" stroke="#2aa7b8" stroke-width="7" fill="none"/><text x="132" y="78" font-size="58" font-weight="700" fill="#0b5c6b">Riverside</text><text x="134" y="122" font-size="34" fill="#2aa7b8">Tower</text></svg>`],
  north: [180, `<svg width="180" height="150" viewBox="0 0 180 150"><path d="M90 8l72 34v66l-72 34-72-34V42z" fill="#e2581f"/><path d="M60 104V46l60 58V46" stroke="#fff" stroke-width="13" fill="none"/></svg>`],
};
for (const [name, [width, svg]] of Object.entries(logos)) {
  await p.setViewportSize({ width, height: 150 });
  await p.setContent(`<style>body{margin:0;font-family:"Google Sans",Arial}svg{display:block}</style>${svg}`);
  await p.screenshot({ path: `site-photos/${name}.png`, omitBackground: true });
}
// The floor plan
const line = "#3a3f36", thin = "#8d9485";
const door = (x, y, r, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0H${r}" stroke="#fff" stroke-width="11"/><path d="M0 0V${r}A${r} ${r} 0 0 0 ${r} 0" fill="none" stroke="${thin}" stroke-width="1.6"/></g>`;
const plan = `<g fill="none" stroke-linecap="square">
${[["A", 60], ["B", 220], ["C", 420], ["D", 580]].map(([n, x]) => `<path d="M${x} 34V420" stroke="#c9cec2" stroke-width="1.2" stroke-dasharray="9 5 2 5"/><circle cx="${x}" cy="20" r="13" stroke="${thin}" stroke-width="1.6" fill="#fff"/><text x="${x}" y="25" fill="${line}" font-size="14" font-weight="500" text-anchor="middle">${n}</text>`).join("")}
${[[1, 80], [2, 230], [3, 390]].map(([n, y]) => `<path d="M34 ${y}H606" stroke="#c9cec2" stroke-width="1.2" stroke-dasharray="9 5 2 5"/><circle cx="20" cy="${y}" r="13" stroke="${thin}" stroke-width="1.6" fill="#fff"/><text x="20" y="${y + 5}" fill="${line}" font-size="14" font-weight="500" text-anchor="middle">${n}</text>`).join("")}
<path d="M60 80H580V390H60z" stroke="${line}" stroke-width="9"/>
<path d="M220 80V230H60M420 80V230H580M220 390V300M420 390V300H580" stroke="${line}" stroke-width="6"/>
${[[100, 80], [280, 80], [460, 80], [100, 390], [460, 390]].map(([x, y]) => `<path d="M${x} ${y}h80" stroke="#fff" stroke-width="10"/><path d="M${x} ${y - 4}h80M${x} ${y}h80M${x} ${y + 4}h80" stroke="${thin}" stroke-width="1.4"/>`).join("")}
${door(220, 190, 34, 90)}${door(420, 230, 34, 180)}${door(290, 390, 44, -90)}${door(220, 348, 34, 90)}
<g stroke="${thin}" stroke-width="1.6">${Array.from({ length: 9 }, (_, i) => `<path d="M${440 + i * 15} 306V384"/>`).join("")}<path d="M436 345H574"/></g>
</g><g fill="${line}">${[60, 220, 420, 580].flatMap((x) => [80, 230, 390].map((y) => `<rect x="${x - 9}" y="${y - 9}" width="18" height="18"/>`)).join("")}</g>`;
const sheet = await b.newPage({ viewport: { width: 640, height: 440 }, deviceScaleFactor: 2.5 });
await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>${FACES} body{margin:0;background:#fff}</style><svg viewBox="0 0 640 440" style="display:block;width:640px" font-family="Google Sans">${plan}</svg>`);
await sheet.evaluate(() => document.fonts.ready);
await sheet.screenshot({ path: "site-photos/plan.jpg", type: "jpeg", quality: 88 });
await b.close();
