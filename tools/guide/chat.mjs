// The chat with the bot, as the guides and the films show it. It is drawn here, because it belongs to Telegram.
import { logo } from "../poster/sheet.mjs";

const line = (d, size, width = 2.2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const bubble = (content) => `<div style="width: 300px; border-radius: 26px 26px 26px 8px; overflow: hidden; background: #fff">${content}</div>`;

// What the bot says after Start
export const START = bubble(`<div style="display: grid; place-items: center; height: 150px; background: #c8f423">${logo(96)}</div>
<p style="margin: 0; padding: 14px 20px 18px; font-size: 24px; line-height: 1.6; font-weight: 700">ថតរូប ទទួល PDF</p>`);

// What the bot says, with buttons below it. The first of them is #choice.
export const says = (text, buttons = []) => bubble(`<p style="margin: 0; padding: 14px 18px; font-size: 20px; line-height: 1.6">${text}</p>
${buttons.map((button, i) => `<b ${i ? "" : 'id="choice"'} style="display: grid; place-items: center; min-height: 50px; margin: 0 12px ${i === buttons.length - 1 ? 14 : 8}px; border-radius: 16px; background: #12140f; color: #c8f423; font-size: 18px; line-height: 1.5">${button}</b>`).join("")}`);
// What the person sends
export const sends = (content) => `<div style="justify-self: end; border-radius: 26px 26px 8px 26px; overflow: hidden; background: #dff3a0; font-size: 20px">${content}</div>`;

// The report, once it was sent. words are the lines below the file.
export const report = (file, words) => bubble(`<div id="file" style="display: flex; align-items: center; gap: 14px; padding: 18px 18px 12px">
<span style="flex: none; display: grid; place-items: center; width: 58px; height: 58px; border-radius: 50%; background: #c8f423">${line("M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4", 30)}</span>
<b style="font-size: 18px; line-height: 1.4">${file}</b></div>
<p style="margin: 0; padding: 0 18px 18px; font-size: 20px; line-height: 1.6"><b>${words[0]}</b><br>${words.slice(1).join("<br>")}</p>`);

// The report, opened from the chat. page is the address of a picture.
export const opened = (file, page) => `<div style="display: grid; grid-template: 68px 1fr / 100%; height: 100vh">
<div style="display: flex; align-items: center; gap: 12px; padding: 0 16px; background: #fff">${line("M15 5l-7 7 7 7", 28)}<b style="flex: 1; overflow: hidden; font-size: 19px; white-space: nowrap; text-overflow: ellipsis">${file}</b></div>
<img alt="" src="${page}" style="display: block; align-self: center; width: 100%; box-shadow: 0 0 14px rgb(18 20 15 / .2)"></div>`;

// The bar at the top, with the name of the bot
export const TOP = `<div style="display: flex; align-items: center; gap: 12px; margin: 0 -20px; padding: 10px 20px; background: #fff">
<span style="display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: #c8f423">${logo(27)}</span>
<b style="font-size: 21px; line-height: 1.3">Photo Report<br><small style="color: #5b6055; font-size: 15px; font-weight: 400">bot</small></b></div>`;

// At the bottom: #tap, the button that opens the app
const BAR = `<div style="display: flex; align-items: center; gap: 10px">
<b id="tap" style="flex: none; display: flex; align-items: center; gap: 10px; height: 68px; padding: 0 24px 0 20px; border-radius: 34px; background: #12140f; color: #c8f423; font-size: 27px">${line("M4 7h16M4 12h16M4 17h16", 26, 2.6)}Report</b>
<span style="flex: 1; height: 68px; padding: 0 22px; border-radius: 34px; background: #fff; color: #5b6055; font-size: 24px; line-height: 68px">សារ</span></div>`;
// Before someone has pressed Start
export const START_BAR = `<b id="tap" style="display: grid; place-items: center; height: 68px; border-radius: 34px; background: #12140f; color: #c8f423; font-size: 30px">Start</b>`;

// The whole chat: messages, and the bar at the bottom
export const chat = (message, top = "", bar = BAR) => `<div style="display: grid; align-content: space-between; height: 100vh; box-sizing: border-box; padding: ${top ? 0 : 26}px 20px 24px">
<div style="display: grid; gap: 20px">${top}${message}</div>
${bar}
</div>`;
