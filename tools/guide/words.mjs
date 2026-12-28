// The words of the full guide, for its page (make.mjs) and for its film (film-guide.mjs), so that both say the same.
import { readFileSync } from "node:fs";

// The pictures of the page, row by row, with their height there. The words above a picture start with the number of the
// step, or with the icon to tap for something that is not always needed. | is where the film begins a new line.
export const ROWS = [
  { height: 99, cells: [
    { name: "form", words: [["២", "ចុច Report| បញ្ចូលចំណងជើង"]] },
    { name: "projects", words: [["folder", "គម្រោង"], ["lines", "ព័ត៌មាន|បន្ថែម"]] },
    { name: "drafts", words: [["drafts", "របាយការណ៍|មិនទាន់រួច"]] },
  ] },
  { height: 93, cells: [
    { name: "chat", words: [["chat", "ឬផ្ញើរូបថត|ទៅ bot"]] },
    { name: "photos", words: [["៣", "ថតរូប| ឬជ្រើសរើសរូបថត"]] },
    { name: "ai", words: [["star", "AI"], ["quick", "ឃ្លាប្រើ|ញឹកញាប់"]] },
  ] },
  { height: 134, cells: [
    { name: "pair", words: [["heading", "ចំណងជើង"], ["pair", "មុន| និងក្រោយ"]] },
    { name: "plan", words: [["plan", "ប្លង់ដែលមាន|លេខរូបថត"]] },
    { name: "photo", words: [["edit", "ចុចលើរូបថត|ដើម្បីកែ"]] },
  ] },
  { height: 94, cells: [
    { name: "draw", words: [["crop", "បង្វិល| ច្រឹប"], ["arrow", "គូរ| និងសរសេរ"]] },
    { name: "earlier", words: [["earlier", "រូបថតមុន| ពីរបាយការណ៍ចាស់"]] },
    { name: "several", words: [["by-time", "តម្រៀប|តាមម៉ោង"], ["join", "កែច្រើន"]] },
  ] },
  { height: 100, cells: [
    { name: "sign", words: [["pen", "ហត្ថលេខា"], ["checker", "អ្នកពិនិត្យ"]] },
    { name: "paper", words: [["paper", "ក្រដាស| និងទំព័រក្រប"]] },
    { name: "groups", words: [["៤", "ផ្ញើទៅក្រុម| ឬអ្នកផ្សេង"]] },
  ] },
  { height: 93, cells: [
    { name: "check", words: [["៥", "បង្កើត PDF| ពិនិត្យ រួចផ្ញើ"]] },
    { name: "offline", words: [["offline", "គ្មានអ៊ីនធឺណិត|ក៏ផ្ញើបាន"]] },
    { name: "history", words: [["clock", "របាយការណ៍|ដែលបានផ្ញើ"]] },
  ] },
  { height: 93, cells: [
    { name: "join", words: [["week", "ប្រចាំសប្តាហ៍"], ["join", "បញ្ចូលគ្នា"]] },
    { name: "request", words: [["phone", "អ្នកពិនិត្យ"], ["return", "បញ្ជូនត្រឡប់"]] },
    { name: "computer", words: [["computer", "ប្រើលើកុំព្យូទ័រ|ក៏បាន"]] },
  ] },
];
export const TITLE = "របៀបប្រើ";
export const FIRST = "ស្កេន ចុច Start<br>រួចរង់ចាំការអនុម័ត"; // step 1, beside the QR code

export const inOneLine = (words) => words.replace("|", "");
export const inLines = (words) => words.replace(/\| ?/, "<br>");
export const isStep = (mark) => /[០-៩]/.test(mark);

// The icons that the app does not have
const OWN_ICONS = {
  paper: `<rect x="5" y="2.5" width="14" height="19" rx="1.5"/><path d="M12 2.5v19M5 12h14"/>`,
  chat: `<path d="M21 4L3 11l6.5 2.5L12 20z"/><path d="M9.5 13.5L21 4"/>`,
  offline: `<path d="M2.5 9a14 14 0 0 1 19 0M6 12.8a9 9 0 0 1 12 0M9.3 16.5a4.2 4.2 0 0 1 5.4 0M12 20h.01M4 3l16 18"/>`,
  computer: `<rect x="2.5" y="4" width="19" height="13" rx="1.5"/><path d="M8 21h8M12 17v4"/>`,
};
const symbols = readFileSync(new URL("../../app/public/index.html", import.meta.url), "utf8");
// An icon of the app or one of these, this many pixels high
export const icon = (name, size) => {
  const drawing = OWN_ICONS[name] ?? new RegExp(`<symbol id="i-${name}" viewBox="0 0 24 24">(.*?)</symbol>`).exec(symbols)[1];
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#12140f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing.replace(/<(\w+)([^>]*)\/>/g, "<$1$2></$1>")}</svg>`;
};
