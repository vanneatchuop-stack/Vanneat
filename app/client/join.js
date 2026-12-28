import { projectKey } from "../shared/project.js";
import { sameFile } from "./spots.js";

// Makes one report from several that were sent, for example all of a week. They come in the order of their dates,
// and each day starts with its own heading.
//
// reports: as fetchReport returns them. day(date) writes a date as a heading, lineName(name) the name of a line of the
// project, and title is the title of the new one.
const MAX_HEADING = 100;
const MAX_SUMMARY = 2000;
const DAY = 24 * 60 * 60 * 1000;

export function joinReports(reports, { title, day, lineName = String }) {
  const sorted = [...reports].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const last = sorted.at(-1);
  const same = (key) => (sorted.every((report) => report[key] === last[key]) ? last[key] : "");
  const mixed = !sorted.every(({ project }) => project === last.project);
  const plan = sorted.findLast((report) => report.plan)?.plan; // of the latest one; photos on another plan lose their spot
  const photos = [];
  const headings = [];
  for (const [i, report] of sorted.entries()) {
    const newDay = report.date !== sorted[i - 1]?.date;
    const alone = newDay && report.date !== sorted[i + 1]?.date; // the only one of its day
    const own = (report.headings ?? []).filter(({ text }) => text.trim());
    const first = own.find(({ at }) => at === 0)?.text ?? (alone ? "" : report.title);
    const about = [mixed && report.project, first].filter(Boolean).join(", ");
    const words = [newDay && report.date && day(report.date), about].filter(Boolean).join(": ");
    if (words) headings.push({ at: photos.length, text: words.slice(0, MAX_HEADING) });
    for (const { at, text } of own) if (at > 0 && at < report.photos.length) headings.push({ at: photos.length + at, text });
    // The last photo of a report never belongs to the first one of the next.
    const isOnPlan = Boolean(plan) && sameFile(report.plan, plan);
    photos.push(...report.photos.map((photo, n) => ({
      ...photo, pair: Boolean(photo.pair) && n + 1 < report.photos.length, spot: isOnPlan ? photo.spot : undefined,
    })));
  }
  // The summary of each report with its date, and what its lines say, because that is different each day
  const summaries = sorted.map(({ date, overview, lines = [] }) => {
    const words = [date.split("-").reverse().join("/"), ...lines.map(({ name, value }) => `${lineName(name)}: ${value}`)].filter(Boolean).join("  |  ");
    return overview?.trim() ? [words, overview.trim()].filter(Boolean).join(lines.length ? "\n" : ": ") : lines.length ? words : "";
  }).filter(Boolean);
  const { checker, sign, asked, paper, perPage } = last;
  return {
    title, project: same("project"), location: same("location"), overview: summaries.join("\n").slice(0, MAX_SUMMARY),
    checker, sign, asked, paper, perPage, stamp: sorted.some(({ stamp }) => stamp ?? true), plan, photos, headings, joined: true,
  };
}

// The reports for a weekly report, as a list for each project that has several: those of the seven days up to its last
// one, so that on Monday morning it is still the week before. Copies in English and reports that were made from others
// are left out. reports: as the server lists them. today: "2026-12-28".
export function weeksOf(reports, today) {
  const before = (date, days) => new Date(Date.parse(date) - days * DAY).toISOString().slice(0, 10);
  const projects = new Map();
  for (const report of reports) {
    const { date, project, isCopy, isJoined } = report;
    if (isCopy || isJoined || !/^\d{4}-\d\d-\d\d$/.test(date) || date > today) continue;
    const key = projectKey(project);
    projects.set(key, [...(projects.get(key) ?? []), report]);
  }
  return [...projects.values()].map((all) => {
    const last = all.map(({ date }) => date).sort().at(-1);
    return last < before(today, 7) ? [] : all.filter(({ date }) => date > before(last, 7));
  }).filter((all) => all.length > 1);
}
