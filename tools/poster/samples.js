// The report on the posters and in the guide: a week on a made-up building site.
// phone.html?km has it in Khmer.
import columns from "../../samples/columns.jpg";
import bricks from "../../samples/bricks.jpg";
import foundation from "../../samples/foundation.jpg";
import stairs from "../../samples/stairs.jpg";
import building from "../../samples/building.jpg";
import cvn from "../../logo/cvn-construction-logo-small.png";
import signature from "../mockup/signature.js";

const km = location.search === "?km";
export const english = {}; // what the AI makes of the Khmer words
const say = (en, kh) => {
  english[kh] = en;
  return km ? kh : en;
};
// written is what the AI says about it.
const photo = (jpeg, caption, taken, more) => ({ jpeg, caption, written: { en: caption, km: caption }, taken, place: { lat: 11.5564, lon: 104.9282 }, marks: [], ...more });
const label = (color, text, points) => ({ tool: "text", color, text, lines: [text], points });

export const photos = [
  photo(columns, say("Columns", "សសរ"), "2026-12-25T08:12", { marks: [label("yellow", "C4", [410, 612, 569, 741])] }),
  photo(bricks, say("Brickwork", "រៀបឥដ្ឋ"), "2026-12-25T08:30", {
    marks: [
      { tool: "picture", jpeg: building, points: [640, 16, 848, 172] },
      { tool: "arrow", color: "blue", points: [235, 730, 235, 292] },
      label("blue", "1.5 m", [262, 440, 500, 569]),
    ],
  }),
  photo(stairs, say("Stairs", "ជណ្តើរ"), "2026-12-25T08:02"),
  photo(building, say("Building", "តួអគារ"), "2026-12-25T08:05"),
  photo(foundation, say("Foundation", "គ្រឹះអគារ"), "2026-12-22T08:10"), // only in a report that was sent
];

export const groups = [{ id: "-1", title: say("Site team", "ក្រុមការងារ") }];
export const numbers = [["project:market street school", "011"]]; // the last one of each project that has reports
export const members = [[2, "dara_sample", say("Dara", "ដារ៉ា"), 700000001], [1, null, say("Sophea", "សុភា"), 700000003]];
export const projects = [
  { id: 1, name: "Riverside Tower", location: say("Phnom Penh", "ភ្នំពេញ"), groups: ["-1"], logos: [cvn] },
  { id: 2, name: "Market Street School", location: say("Phnom Penh", "ភ្នំពេញ"), groups: ["-1"], logos: [cvn] },
];
export const reports = [ // sent earlier. photos are positions in the list above.
  { id: "s1", number: "", project: "Market Street School", title: say("Brickwork", "រៀបឥដ្ឋ"), date: "2026-12-24", photos: [1], mine: true },
  { id: "s2", number: "011", project: "Market Street School", title: say("Foundation", "គ្រឹះអគារ"), date: "2026-12-22", photos: [4, 0], mine: false },
].map((r) => ({ groups: ["-1"], location: "", author: r.mine ? say("Sokha", "សុខា") : say("Dara", "ដារ៉ា"), sentAt: Date.parse(`${r.date}T16:00`), ...r }));

const author = say("Sokha", "សុខា");
export const keepsChanges = false;
export const report = {
  language: km ? "km" : "en", sent: false, reportId: "sample", numberFixed: true, logos: [cvn], groups, stamp: true,
  paper: "portrait", perPage: "4", suffix: "", title: say("Weekly progress", "វឌ្ឍនភាពប្រចាំសប្តាហ៍"), project: "Riverside Tower",
  number: "001", date: "2026-12-25", location: say("Phnom Penh", "ភ្នំពេញ"), author, sign: true,
  signatures: { author: { strokes: signature, words: author, at: "2026-12-25T09:00" } },
  photos: photos.slice(0, 4), headings: [{ at: 0, text: say("Level 3", "ជាន់ទី 3") }, { at: 2, text: say("Outside", "ខាងក្រៅ") }],
};
