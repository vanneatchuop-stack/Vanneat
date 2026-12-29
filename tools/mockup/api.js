// Stands in for the bot's server. Everything stays in this page and starts from samples.
import { createPdf } from "./pdf.js";
import { formatPlace, formatTaken, toGlance, toJpeg } from "./photo.js";
import * as samples from "./samples.js";
import { fileName } from "../shared/file-name.js";
import { projectKey, scopeOf } from "../shared/project.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const failure = (status, message) => Object.assign(new Error(message), { status });
const { groups, reports, photos: samplePhotos } = samples;

// The page around the phone can take its internet away, and give it back.
let isOffline = false;
addEventListener("message", ({ source, data }) => {
  if (source !== parent || data?.kind !== "internet") return;
  isOffline = !data.isOn;
  dispatchEvent(new Event(data.isOn ? "online" : "offline"));
});
async function connected(ms) {
  await wait(ms);
  if (isOffline) throw new Error("no connection");
}

const member = (id, username, name, userId) => ({ id, username, name, userId });
let members = samples.members.map((m) => member(...m));
let evening = (18 * 60 + new Date().getTimezoneOffset() + 24 * 60) % (24 * 60); // 18:00 here, when the owner gets the list of new reports
const membersPage = () => ({ members, evening });
const titles = (ids) => groups.filter((g) => ids.includes(g.id)).map((g) => g.title);
const { id: myId, first_name, last_name } = window.Telegram.WebApp.initDataUnsafe.user;
const me = [first_name, last_name].filter(Boolean).join(" ");
const toBase64 = (bytes) => btoa(Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join(""));

const numbers = new Map(samples.numbers); // the last one for each project, as scopeOf calls them
const taken = new Map(reports.map((r) => [`${scopeOf(r.project, r.groups, myId)} ${r.number}`, r.id]));
const hasKhmer = ({ title, project, location, author, overview, headings, photos }) =>
  /[\u1780-\u17ff]/.test(JSON.stringify([title, project, location, author, overview, headings, photos.map((p) => samplePhotos[p]?.caption ?? p)]));

const logosOf = (report) => samples.projects.find((p) => p.name === report.project).logos; // for the sample reports

let projects = samples.projects.map((p) => ({ lines: [], ...p, logos: p.logos.map(toBase64), plan: p.plan && toBase64(p.plan) }));
const projectList = () => ({
  projects: [...projects].sort((a, b) => a.name.localeCompare(b.name))
    .map(({ id, name, location, groups: ids, lines }) => ({ id, name, location, groups: titles(ids), lines, mine: true })),
});

// The page around the phones has what one of them passes on to another: a report to check, or an unfinished one.
const given = (kind) => new Promise((resolve) => {
  addEventListener("message", ({ source, data }) => source === parent && data?.kind === kind && resolve(data));
  parent.postMessage({ kind: `${kind}?` }, "*");
});
let request;
const asked = () => (request ??= given("request"));
addEventListener("message", ({ source, data }) => {
  const report = source === parent && data?.kind === "signed" && reports.find((r) => r.id === data.id);
  if (report) Object.assign(report, { waiting: undefined, pdf: data.pdf });
});
addEventListener("message", ({ source, data }) => {
  const report = source === parent && data?.kind === "returned" && reports.find((r) => r.id === data.id);
  if (report) Object.assign(report, { waiting: undefined, returned: { name: data.name, note: data.note } });
});

// Photos that were "sent" in the chat beside the phone: some of the samples, the second one without words
let waiting = [];
addEventListener("message", ({ source, data }) => {
  if (source === parent && data?.kind === "chat") waiting = [0, 1, 3].map((i) => ({ id: i + 1, jpeg: samplePhotos[i].jpeg, caption: samplePhotos[i].caption }));
});
// The app draws a photo from the chat anew, so the AI sees it a little different.
const looks = async (jpeg) => [await toGlance(jpeg), await toGlance(await toJpeg(new Blob([jpeg], { type: "image/jpeg" })))];

const answers = {
  inbox: ({ project }) => ({
    photos: waiting.map(({ id, caption }) => ({ id, caption })),
    title: reports.find((r) => r.project === projects.find((p) => p.id === project)?.name)?.title ?? "",
  }),
  "inbox/photo": ({ id }) => waiting.find((photo) => photo.id === id).jpeg,
  "inbox/done": () => { waiting = []; return {}; },
  async caption({ photo, language }) {
    await wait(900);
    for (const { jpeg, written } of samplePhotos) if (written && (await looks(jpeg)).includes(photo)) return { text: written[language] };
    return { text: language === "km" ? "ការពិពណ៌នាគំរូ។ កម្មវិធីពិតនឹងពណ៌នាអ្វីដែលមានក្នុងរូបថត។" : "Sample caption. The real app describes what is in the photo." };
  },
  async translate({ texts }) {
    await wait(900);
    return { texts: texts.map((text) => samples.english[text] ?? "Sample translation. The real app translates what you wrote.") };
  },
  team: () => ({ team: members.filter((m) => m.name).map(({ id, username, name }) => ({ id, username, name })) }),
  "check/details": async () => (await asked()).details,
  "check/pdf": async () => (await asked()).pdf,
  "check/return"({ id, note }) {
    parent.postMessage({ kind: "returned", id, note }, "*");
    return {};
  },
  setup: () => ({
    bot: "your_bot", owner: true, groups, numbers: [...numbers], lines: projects.map(({ name, lines }) => [projectKey(name), lines]),
    projects: projects.map(({ id, name, location }) => ({ id, name, location })), now: Date.now(),
  }),
  "draft/open": async () => (await given("unfinished")).file,
  place: () => ({ name: "Street 12, Phnom Penh" }),
  members: membersPage,
  "members/evening": ({ at }) => { evening = at; return membersPage(); },
  "members/add"({ who }) {
    const text = String(who).trim().replace(/^@/, "");
    if (!/^([a-z]\w{3,31}|[1-9]\d{4,12})$/i.test(text)) throw failure(400, "");
    if (members.some((m) => m.username === text.toLowerCase() || String(m.userId) === text)) throw failure(409, "");
    members = [member(Date.now(), /^\d/.test(text) ? null : text.toLowerCase(), "", /^\d/.test(text) ? Number(text) : null), ...members];
    return membersPage();
  },
  "members/remove": ({ id }) => { members = members.filter((m) => m.id !== id); return membersPage(); },
  projects: projectList,
  "projects/open": ({ id }) => projects.find((p) => p.id === id),
  "projects/save"(project) {
    const earlier = projects.find((p) => p.name.toLowerCase() === project.name.toLowerCase());
    projects = [...projects.filter((p) => p !== earlier), { ...project, lines: earlier?.lines ?? [], id: earlier?.id ?? Date.now() }];
    return projectList();
  },
  "projects/lines"({ id, lines }) {
    projects.find((p) => p.id === id).lines = lines;
    return projectList();
  },
  "projects/remove"({ id }) {
    projects = projects.filter((p) => p.id !== id);
    return projectList();
  },
  history: ({ search = "", since = 0 }) => ({
    more: false,
    reports: reports.filter((r) => r.sentAt >= since).filter((r) => {
      const text = [r.number, r.title, r.project, r.location, r.author, r.date, r.date.split("-").reverse().join("/")].join("\n").toLowerCase();
      return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
    }).sort((a, b) => b.sentAt - a.sentAt)
      .map((report) => {
        const { id, number, project, title, date, author, groups: ids, mine, sentAt, waiting, returned, photos, copy, joined } = report;
        return {
          id, number, project, title, date, author, groups: titles(ids), mine, sentAt, waiting, returned, photos: photos.length,
          canTakeBack: mine && Boolean(ids.length || waiting) && !returned, isCopy: Boolean(copy), isJoined: Boolean(joined), hasKhmer: hasKhmer(report),
        };
      }),
  }),
  "history/takeback"({ id }) {
    const report = reports.find((r) => r.id === id);
    Object.assign(report, { groups: [], waiting: undefined });
    const { title, project, number, suffix = "" } = report;
    parent.postMessage({ kind: "takenBack", title, line: [project, number].filter(Boolean).join("  |  "), file: fileName(report, suffix) }, "*");
    return { left: false };
  },
  "history/send": () => ({}),
  "history/share": ({ id }) => ({ id }),
  "history/details"({ id }) {
    const report = reports.find((r) => r.id === id);
    if (report.pdf) return { ...report, pdf: undefined };
    const words = ({ jpeg, marks, ...photo }) => ({ ...photo, marks: marks.map(({ jpeg: picture, ...mark }) => mark) });
    return { stamp: true, paper: "landscape", ...report, logos: logosOf(report).length, photos: report.photos.map((i) => words(samplePhotos[i])) };
  },
  async "history/pdf"({ id }) {
    const report = reports.find((r) => r.id === id);
    if (report.pdf) return report.pdf;
    const photos = report.photos.map((i) => samplePhotos[i])
      .map((p) => ({ ...p, taken: formatTaken(p.taken), place: formatPlace(p.place) }));
    // Only its pictures matter: they come back out when the report is opened.
    const labels = { number: String, page: () => "", continued: String, summary: "", sign: "" };
    return (await createPdf({
      paper: "landscape", perPage: 6, title: report.title, details: "", lines: [], summary: "", date: "", file: "", logos: logosOf(report), photos, headings: [], signers: [], labels,
    })).pdf;
  },
};

export async function api(path, body = {}, { signal } = {}) {
  await connected(220);
  const result = await answers[path](body);
  signal?.throwIfAborted();
  return {
    json: async () => structuredClone(result), arrayBuffer: async () => new Uint8Array(result).slice().buffer, blob: async () => new Blob([result], { type: "image/jpeg" }),
  };
}

export async function upload(path, info, pdf, { onProgress, signal } = {}) {
  await connected(100);
  if (!pdf) throw failure(404, ""); // after a lost connection, the app asks whether it has arrived
  for (const p of [20, 55, 85, 100]) {
    onProgress?.(p);
    await connected(160);
    signal?.throwIfAborted();
  }
  if (path === "check/sign") {
    parent.postMessage({ kind: "signed", id: info.id, pdf }, "*");
    return { missed: [] };
  }
  if (path === "draft") {
    parent.postMessage({ kind: "unfinished", ...info, file: await pdf.arrayBuffer() }, "*");
    return {};
  }
  const { details, check, passed, ...rest } = info;
  const scope = scopeOf(info.project, info.groups, myId);
  const key = `${scope} ${info.number}`;
  const counts = info.number && reports.find((r) => r.id === details.copy?.of)?.number !== info.number; // an English copy has the same one
  if (counts && (taken.get(key) ?? info.id) !== info.id) throw failure(409, JSON.stringify({ last: numbers.get(scope) ?? "" }));
  if (counts && !taken.has(key)) {
    taken.set(key, info.id);
    numbers.set(scope, info.number);
  }
  const old = reports.findIndex((r) => r.id === info.id);
  const [earlier] = old >= 0 ? reports.splice(old, 1) : [];
  const replaces = !check && earlier?.groups.length > 0;
  if (replaces) parent.postMessage({ kind: "renewed" }, "*");
  const checker = members.find((m) => m.id === check?.who)?.name;
  reports.push({ ...details, ...rest, mine: true, sentAt: Date.now(), waiting: checker, pdf: pdf.slice() });
  if (check) {
    const { signature, at, ...data } = check.data;
    parent.postMessage({
      kind: "asked", name: checker, pdf,
      details: { ...details, ...rest, ...data, from: me, signatures: { author: signature && { strokes: signature, at } }, version: 1, groups: titles(info.groups) },
    }, "*");
  }
  return { failed: [], replaces, last: numbers.get(scope) ?? "", at: Date.now() };
}
