// What the mock-up starts with: made-up people, projects and photos.
import column from "../../samples/concrete-column.jpg";
import rebar from "../../samples/rebar.jpg";
import wall from "../../samples/wall.jpg";
import pipe from "../../samples/pipe.jpg";
import plan from "../../samples/plan.jpg";
import cvn from "../../logo/cvn-construction-logo-small.png";
import signature from "./signature.js";

const day = (daysAgo) => {
  const d = new Date(Date.now() - daysAgo * 864e5);
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

const photo = (jpeg, caption, daysAgo, time, more) => ({
  jpeg, caption, taken: `${day(daysAgo)}T${time}`, place: { lat: 11.5564, lon: 104.9282 }, marks: [], ...more,
});
// written is what the AI says about a photo.

export const photos = [
  photo(rebar, "Rebar for the slab. Checked, OK", 0, "08:42"),
  photo(column, "", 0, "08:31", { written: { en: "Concrete pillar and orange traffic cone", km: "សសរបេតុង និងកោណចរាចរណ៍ពណ៌ទឹកក្រូច" } }),
  photo(wall, "Water pipe", 3, "08:20", { pair: true }), // before
  photo(pipe, "New water pipe and valve", 0, "09:10", { // and after
    marks: [
      { tool: "arrow", color: "yellow", points: [790, 610, 615, 465] },
      { tool: "text", color: "yellow", text: "New valve", lines: ["New valve"], points: [620, 616, 963, 725] },
    ],
  }),
];

export const groups = [{ id: "-1", title: "Riverside site team" }, { id: "-2", title: "ក្រុមការងារ" }];
export const numbers = [["project:riverside tower", "RT-006"], ["project:market street school", "012"]]; // the last one of each project

// id, username, name and Telegram's number. Without a name, that person has not opened the bot yet.
export const members = [[3, "dara_sample", "Dara Sample", 700000001], [2, "sokha_sample", "", null], [1, null, "សុខា", 700000003]];

export const projects = [
  { id: 1, name: "Market Street School", location: "Market Street", groups: ["-2"], logos: [cvn] },
  { id: 2, name: "Riverside Tower", location: "Street 12, Phnom Penh", groups: ["-1", "-2"], logos: [cvn], plan, lines: ["Weather", "Workers", "Machines"] },
];

const linesOf = (...values) => ["Weather", "Workers", "Machines"].slice(0, values.length).map((name, i) => ({ name, value: values[i] }));

// Reports that were sent earlier. photos are positions in the list above.
export const reports = [
  { daysAgo: 1, number: "RT-006", project: "Riverside Tower", title: "Slab preparation, level 3", location: "Level 3, zone B", photos: [0], lines: linesOf("Cloudy", "22") },
  { daysAgo: 4, number: "RT-005", project: "Riverside Tower", title: "Water pipes in the basement", location: "Basement 1", photos: [2, 3], mine: false, author: "Dara Sample", lines: linesOf("Rain until 10:00", "18") },
  { daysAgo: 9, number: "012", project: "Market Street School", title: "វឌ្ឍនភាពការងារប្រចាំសប្តាហ៍", location: "", photos: [0, 1], groups: ["-2"] },
].map(({ daysAgo, ...report }, i) => ({
  id: `s${i}`, groups: ["-1"], mine: true, author: "Site supervisor", date: day(daysAgo), sentAt: Date.now() - daysAgo * 864e5, ...report,
}));

// What the AI makes of the Khmer in them
export const english = { "វឌ្ឍនភាពការងារប្រចាំសប្តាហ៍": "Weekly work progress" };

// The report on the screen, half done. Whatever a visitor changes is kept in their browser.
export const keepsChanges = true;
// Where its photos were taken on the plan. The second one still has to be put there.
const spots = [[0.225, 0.36], undefined, [0.78, 0.36], [0.78, 0.36]];
export const report = {
  language: "en", sent: false, reportId: "sample", numberFixed: true, logos: [cvn], groups: [groups[0]], stamp: true,
  paper: "landscape", suffix: "_CVN", title: "Weekly progress", project: "Riverside Tower", number: "RT-007", date: day(0),
  location: "Street 12, Phnom Penh", author: "Site supervisor", perPage: "6", lines: linesOf("Sunny, 31 °C", "24", "1 crane, 2 excavators"),
  plan, photos: photos.map((photo, i) => ({ ...photo, spot: spots[i] })), headings: [{ at: 0, text: "Level 2" }, { at: 2, text: "Level 2, east side" }],
  summary: "The column on level 2 is ready and the new water pipe is in. Next: concrete for the slab.",
  sign: true, checker: "", signatures: { author: { strokes: signature, words: "Site supervisor", at: `${day(0)}T09:20` } },
};
