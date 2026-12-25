import { chromium } from "playwright-core"; import { readFileSync } from "node:fs";
const [out, h, ...f] = process.argv.slice(2); const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 1600, height: +h } });
await p.setContent(`<body style="margin:0;background:#888;display:flex;gap:10px">${f.map((x) => `<img height="${h}" src="data:image/png;base64,${readFileSync(x).toString("base64")}">`).join("")}`); await p.waitForTimeout(200); await p.screenshot({ path: out }); await b.close();
