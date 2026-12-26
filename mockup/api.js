// Stands in for the bot's server. Everything stays in this page and starts from samples.
import { createPdf } from "./pdf.js";
import { formatPlace, formatTaken, toGlance, toJpeg } from "./photo.js";
import * as samples from "./samples.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const failure = (status, message) => Object.assign(new Error(message), { status });
const { groups, reports, photos: samplePhotos } = samples;
let own = "003";
const member = (id, username, name, userId) => ({ id, username, name, userId });
let members = samples.members.map((m) => member(...m));
const taken = new Map(reports.map((r) => [`${r.groups[0] ?? ""} ${r.number}`, r.id]));
const titles = (ids) => groups.filter((g) => ids.includes(g.id)).map((g) => g.title);
const { first_name, last_name } = window.Telegram.WebApp.initDataUnsafe.user;
const me = [first_name, last_name].filter(Boolean).join(" ");
const toBase64 = (bytes) => btoa(Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join(""));

let projects = samples.projects.map((p) => ({ ...p, logos: p.logos.map(toBase64) }));
const projectList = () => ({
  projects: [...projects].sort((a, b) => a.name.localeCompare(b.name))
    .map(({ id, name, location, groups: ids }) => ({ id, name, location, groups: titles(ids), mine: true })),
});

// The phone of the person who checks a report gets that report from the page around both phones.
let request;
const asked = () => (request ??= new Promise((resolve) => {
  addEventListener("message", ({ source, data }) => source === parent && data?.kind === "request" && resolve(data));
  parent.postMessage({ kind: "request?" }, "*");
}));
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
  team: () => ({ team: members.filter((m) => m.name).map(({ id, username, name }) => ({ id, username, name })) }),
  "check/details": async () => (await asked()).details,
  "check/pdf": async () => (await asked()).pdf,
  "check/return"({ id, note }) {
    parent.postMessage({ kind: "returned", id, note }, "*");
    return {};
  },
  setup: () => ({ bot: "your_bot", owner: true, last: own, groups }),
  place: () => ({ name: "Street 12, Phnom Penh" }),
  members: () => ({ members }),
  "members/add"({ who }) {
    const text = String(who).trim().replace(/^@/, "");
    if (!/^([a-z]\w{3,31}|[1-9]\d{4,12})$/i.test(text)) throw failure(400, "");
    if (members.some((m) => m.username === text.toLowerCase() || String(m.userId) === text)) throw failure(409, "");
    members = [member(Date.now(), /^\d/.test(text) ? null : text.toLowerCase(), "", /^\d/.test(text) ? Number(text) : null), ...members];
    return { members };
  },
  "members/remove": ({ id }) => ({ members: (members = members.filter((m) => m.id !== id)) }),
  projects: projectList,
  "projects/open": ({ id }) => projects.find((p) => p.id === id),
  "projects/save"(project) {
    const earlier = projects.find((p) => p.name.toLowerCase() === project.name.toLowerCase());
    projects = [...projects.filter((p) => p !== earlier), { ...project, id: earlier?.id ?? Date.now() }];
    return projectList();
  },
  "projects/remove"({ id }) {
    projects = projects.filter((p) => p.id !== id);
    return projectList();
  },
  history: ({ search = "" }) => ({
    more: false,
    reports: reports.filter((r) => {
      const text = [r.number, r.title, r.project, r.location, r.author, r.date, r.date.split("-").reverse().join("/")].join("\n").toLowerCase();
      return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
    }).sort((a, b) => b.sentAt - a.sentAt)
      .map(({ id, number, project, title, date, author, groups: ids, mine, sentAt, waiting, returned, photos }) =>
        ({ id, number, project, title, date, author, groups: titles(ids), mine, sentAt, waiting, returned, photos: photos.length })),
  }),
  "history/send": () => ({}),
  "history/share": ({ id }) => ({ id }),
  "history/details"({ id }) {
    const report = reports.find((r) => r.id === id);
    if (report.pdf) return { ...report, pdf: undefined };
    const words = ({ jpeg, marks, ...photo }) => ({ ...photo, marks: marks.map(({ jpeg: picture, ...mark }) => mark) });
    return { stamp: true, paper: "landscape", ...report, photos: report.photos.map((i) => words(samplePhotos[i])) };
  },
  async "history/pdf"({ id }) {
    const report = reports.find((r) => r.id === id);
    if (report.pdf) return report.pdf;
    const photos = report.photos.map((i) => samplePhotos[i])
      .map((p) => ({ ...p, pair: false, taken: formatTaken(p.taken), place: formatPlace(p.place) }));
    // Only its photos matter: they come back out when the report is opened.
    const labels = { number: String, page: () => "", continued: String, summary: "", sign: "" };
    return (await createPdf({
      paper: "landscape", perPage: 6, title: report.title, details: "", summary: "", date: "", file: "", logos: [], photos, headings: [], signers: [], labels,
    })).pdf;
  },
};

export async function api(path, body = {}, { signal } = {}) {
  await wait(220);
  const result = await answers[path](body);
  signal?.throwIfAborted();
  return {
    json: async () => structuredClone(result), arrayBuffer: async () => new Uint8Array(result).slice().buffer, blob: async () => new Blob([result], { type: "image/jpeg" }),
  };
}

export async function sendPdf(path, info, pdf, onProgress) {
  for (const p of [20, 55, 85, 100]) { onProgress(p); await wait(160); }
  if (path === "check/sign") {
    parent.postMessage({ kind: "signed", id: info.id, pdf }, "*");
    return { missed: [] };
  }
  const group = groups.find((g) => g.id === info.groups[0]); // counts the numbers
  const last = () => (group ? group.last : own);
  const key = `${group?.id ?? ""} ${info.number}`;
  if (info.number && (taken.get(key) ?? info.id) !== info.id) throw failure(409, JSON.stringify({ last: last() }));
  if (info.number && !taken.has(key)) {
    taken.set(key, info.id);
    if (group) group.last = info.number; else own = info.number;
  }
  const old = reports.findIndex((r) => r.id === info.id);
  if (old >= 0) reports.splice(old, 1);
  const { details, check, ...rest } = info;
  const checker = members.find((m) => m.id === check?.who)?.name;
  reports.push({ ...details, ...rest, mine: true, sentAt: Date.now(), waiting: checker, pdf: pdf.slice() });
  if (check) {
    const { signature, at, ...data } = check.data;
    parent.postMessage({
      kind: "asked", name: checker, pdf,
      details: { ...details, ...rest, ...data, from: me, signatures: { author: signature && { strokes: signature, at } }, version: 1, groups: titles(info.groups) },
    }, "*");
  }
  return { failed: [], last: last() };
}
