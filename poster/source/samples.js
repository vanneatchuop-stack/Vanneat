// The report on the posters and in the guide: a week on a made-up building site.
// phone.html?km has it in Khmer.
import building from "./site/building.jpg";
import columns from "./site/columns.jpg";
import bricks from "./site/bricks.jpg";
import mixer from "./site/mixer.jpg";
import excavator from "./site/excavator.jpg";
import helmets from "./site/helmets.jpg";
import tower from "../../mockup/site-photos/tower.png";
import north from "../../mockup/site-photos/north.png";

const km = location.search === "?km";
const say = (en, kh) => (km ? kh : en);
const photo = (jpeg, caption, time, marks = []) => ({ jpeg, caption, taken: `2026-12-25T${time}`, place: { lat: 11.5564, lon: 104.9282 }, marks });
const label = (color, text, points) => ({ tool: "text", color, text, lines: [text], points });

export const photos = [
  photo(building, say("Overview", "ទិដ្ឋភាពទូទៅ"), "08:05", [
    { tool: "arrow", color: "red", points: [150, 590, 232, 400] },
    label("red", say("Level 3", "ជាន់ទី 3"), [28, 608, say(329, 300), 737]),
  ]),
  photo(columns, say("Columns, level 3", "សសរជាន់ទី 3"), "08:12", [label("yellow", "C4", [410, 612, 569, 741])]),
  photo(bricks, say("Brickwork", "រៀបឥដ្ឋ"), "08:30", [{ tool: "picture", jpeg: building, points: [632, 26, 856, 194] }]),
  photo(mixer, say("Pouring concrete", "ចាក់បេតុង"), "08:41"),
  photo(excavator, say("Earthworks", "ការងារដី"), "08:55"),
  photo(helmets, say("Equipment", "ឧបករណ៍"), "09:02"),
];

export const groups = [{ id: "-1", title: say("Site team", "ក្រុមការងារ"), last: "000" }];
export const projects = [];
export const reports = [];

export const keepsChanges = false;
export const report = {
  language: km ? "km" : "en", sent: false, reportId: "sample", numberFixed: true, logos: [tower, north], group: groups[0], stamp: true,
  paper: "portrait", suffix: "", title: say("Weekly progress", "វឌ្ឍនភាពប្រចាំសប្តាហ៍"), project: "Riverside Tower", number: "001", date: "2026-12-25",
  location: say("Phnom Penh", "ភ្នំពេញ"), author: "", photos,
};
