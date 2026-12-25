// What the mock-up starts with: made-up people, projects and photos.
import column from "./site-photos/column.jpg";
import pipe from "./site-photos/pipe.jpg";
import rebar from "./site-photos/rebar.jpg";
import tower from "./site-photos/tower.png";
import north from "./site-photos/north.png";

const day = (daysAgo) => {
  const d = new Date(Date.now() - daysAgo * 864e5);
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

export const photos = [
  { jpeg: column, caption: "Column C4 on level 2. Work finished", taken: `${day(0)}T08:42`, place: { lat: 11.5564, lon: 104.9282 }, marks: [] },
  {
    jpeg: pipe, caption: "New water pipe and valve. Installation", taken: `${day(0)}T08:55`, place: { lat: 11.5564, lon: 104.9282 },
    marks: [
      { tool: "arrow", color: "yellow", points: [790, 610, 615, 465] },
      { tool: "text", color: "yellow", text: "New valve", lines: ["New valve"], points: [620, 616, 963, 725] },
    ],
  },
  { jpeg: rebar, caption: "Rebar for the level 3 slab. Checked, OK", taken: `${day(0)}T09:10`, place: { lat: 11.5565, lon: 104.9283 }, marks: [] },
];

export const groups = [{ id: "-1", title: "Riverside site team", last: "RT-006" }, { id: "-2", title: "ក្រុមការងារ", last: "012" }];

export const projects = [
  { id: 1, name: "Market Street School", location: "Market Street", groups: ["-2"], logos: [north] },
  { id: 2, name: "Riverside Tower", location: "Level 2, Street 12, Phnom Penh", groups: ["-1", "-2"], logos: [tower, north] },
];

// Reports that were sent earlier. photos are positions in the list above.
export const reports = [
  { daysAgo: 1, number: "RT-006", project: "Riverside Tower", title: "Slab preparation, level 3", location: "Level 3, zone B", photos: [2] },
  { daysAgo: 4, number: "RT-005", project: "Riverside Tower", title: "Water pipes in the basement", location: "Basement 1", photos: [1], mine: false, author: "Dara Sample" },
  { daysAgo: 9, number: "012", project: "Market Street School", title: "វឌ្ឍនភាពការងារប្រចាំសប្តាហ៍", location: "", photos: [0, 1], groups: ["-2"] },
].map(({ daysAgo, ...report }, i) => ({
  id: `s${i}`, groups: ["-1"], mine: true, author: "Site supervisor", date: day(daysAgo), sentAt: Date.now() - daysAgo * 864e5, ...report,
}));

// The report on the screen, half done. Whatever a visitor changes is kept in their browser.
export const keepsChanges = true;
export const report = {
  language: "en", sent: false, reportId: "sample", numberFixed: true, logos: [tower, north], groups: [groups[0]], stamp: true,
  paper: "landscape", suffix: "_CVN", title: "Weekly progress", project: "Riverside Tower", number: "RT-007", date: day(0),
  location: "Level 2, Street 12, Phnom Penh", author: "Site supervisor", photos, perPage: "6",
  summary: "The column on level 2 is ready and the new water pipe is in. Next: concrete for the level 3 slab.", sign: true, checker: "",
};
