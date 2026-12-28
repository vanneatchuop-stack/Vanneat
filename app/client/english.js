import { api } from "./api.js";
import { inEnglish, lineName } from "./i18n.js";
import { fit, letterSize, markSpace } from "./marks.js";
import { loadImage } from "./photo.js";
import { measureLabel } from "./raster.js";

// Translates a report from Khmer into English, with the AI on the server.
const MAX_TEXTS = 12; // in one question
const MAX_LETTERS = 800;
const AT_ONCE = 3;
const NO_ANSWER = 502; // the other texts can still be translated
const ROOM = { title: 200, project: 100, location: 200, author: 80, checker: 80 }; // letters in the form

export const isKhmer = (text) => /[\u1780-\u17ff]/.test(text ?? "");

// Every text with Khmer letters, once
function khmerIn({ overview, headings = [], lines = [], photos, ...report }) {
  const words = photos.flatMap(({ caption, marks = [] }) => [caption, ...marks.map(({ text }) => text)]);
  return [...new Set([...Object.keys(ROOM).map((name) => report[name]), overview, ...headings.map(({ text }) => text),
    ...lines.flatMap(({ name, value }) => [lineName(name, inEnglish), value]), ...words])].filter(isKhmer);
}
export const hasKhmer = (report) => khmerIn(report).length > 0;

function inParts(texts) {
  const parts = [];
  for (const text of texts) {
    const last = parts.at(-1);
    if (last && last.length < MAX_TEXTS && last.join("").length + text.length <= MAX_LETTERS) last.push(text);
    else parts.push([text]);
  }
  return parts;
}

// report is as fetchReport returns it, and known has the English for some of its texts already. onStep(i, n) says how
// far this is. Resolves to { report, missed }, with the number of texts that are still in Khmer. It fails if the AI
// could translate none of them.
export async function toEnglish(report, known, onStep) {
  const english = new Map(known);
  const isLeft = (text) => !english.has(text);
  const wanted = khmerIn(report).filter(isLeft);
  const waiting = inParts(wanted);
  const count = waiting.length;
  let [done, failure] = [0, null];
  const showStep = () => onStep(Math.min(done + 1, count), count);
  if (count) showStep();
  const work = async () => {
    while (waiting.length) {
      const texts = waiting.shift();
      try {
        const answer = await (await api("translate", { texts })).json();
        for (const [i, text] of texts.entries()) if (!isKhmer(answer.texts[i])) english.set(text, answer.texts[i]);
      } catch (err) {
        failure = err;
        if (err.status !== NO_ANSWER) waiting.length = 0;
      }
      done++;
      showStep();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const missed = wanted.filter(isLeft).length;
  if (failure && (failure.status !== NO_ANSWER || missed === wanted.length)) throw failure;

  const say = (text, max) => english.get(text)?.slice(0, max) ?? text;
  const line = (text, max) => say(text, max)?.replace(/\s+/g, " ");
  return {
    missed,
    report: {
      ...report, ...Object.fromEntries(Object.entries(ROOM).map(([name, max]) => [name, line(report[name], max)])),
      overview: say(report.overview, 2000), lines: report.lines?.map(({ name, value }) => ({ name: line(lineName(name, inEnglish), 40), value: line(value, 200) })),
      headings: report.headings?.map(({ at, text }) => ({ at, text: line(text, 100) })),
      photos: await Promise.all(report.photos.map(async (photo) => ({
        ...photo, caption: say(photo.caption, 500), marks: await relabel(photo, (text) => say(text, 200)),
      }))),
    },
  };
}

// The texts on a photo, with labels that fit around the new words. The letters stay as large as they were.
async function relabel({ jpeg, marks = [] }, say) {
  if (!marks.some(({ text }) => isKhmer(text))) return marks;
  const space = markSpace(await loadImage(new Blob([jpeg], { type: "image/jpeg" })));
  return Promise.all(marks.map(async (mark) => {
    if (!isKhmer(mark.text)) return mark;
    const text = say(mark.text);
    const { lines, width, height } = await measureLabel(text, letterSize(mark), space.width * 0.92);
    return { ...mark, text, lines, points: fit(space, mark.points[0], mark.points[1], width, height) };
  }));
}
