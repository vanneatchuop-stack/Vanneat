import { fileName } from "../shared/file-name.js";
import { createPdf } from "./pdf.js";
import { loadDraft, saveDraft } from "./draft.js";
import { api, sendReport } from "./api.js";
import { openCrop } from "./crop.js";
import { addPicture, addText, openDrawing } from "./draw.js";
import { growAll } from "./grow.js";
import { loadHistory, setUpHistory } from "./history.js";
import { showMarks } from "./marks.js";
import { loadMembers, setUpMembers } from "./members.js";
import { openPhrases } from "./phrases.js";
import { currentPlace, formatPlace, formatTaken, localTime, readStamp, toJpeg, toLogo } from "./photo.js";
import { clearPages, showPages } from "./preview.js";
import { loadProjects, setUpProjects } from "./projects.js";
import { glide, makeSortable } from "./reorder.js";
import { canShare, shareReport } from "./share.js";
import { openPad, showSignature } from "./sign.js";
import { getLanguage, hasText, setLanguage, setText, t, translate } from "./i18n.js";

const MAX_PHOTOS = 40;
const MAX_LOGOS = 3;
const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const form = $("form");
const list = $("photos"); // a card for each photo, and the headings between them
const submit = $("submit");
const check = $("check");
const sheet = $("sheet");
const bar = document.querySelector(".bar");
const fields = {
  title: $("title"), project: $("project"), number: $("number"), date: $("date"), location: $("location"), author: $("author"),
  summary: $("summary"), checker: $("checker"),
};

let selected = null; // the photo card open in the sheet
let removed = null; // { row, index, partner } of the photo or heading that Undo brings back
let made = null; // { info, pdf, scrolled } of the report on the check page, which can be sent
let sent = false; // the report has not changed since it was last sent
let reportId = crypto.randomUUID(); // lets a corrected report keep its number
let numberFixed = false; // the number was typed in or used for sending, so do not suggest another
let logos = []; // PNGs
let signatures = {}; // { author, checker }, each { strokes, words, at }: what was signed, and when
let phrases = []; // the user's own quick captions
let groups = []; // { id, title } of each group that also gets the report, in the order they were ticked
let directory = null; // { bot, owner, last, groups: [{ id, title, last }] }, once the server has answered

// ---- Messages ----

// The line above the main button.
const statusLine = () => (made ? $("check-status") : $("status"));

function say(key, ...args) {
  setText(statusLine(), key, ...args);
  statusLine().classList.remove("error");
  $("undo").hidden = true;
}

function sayError(key, ...args) {
  say(key, ...args);
  statusLine().classList.add("error");
}

function clearStatus() {
  statusLine().replaceChildren();
  $("undo").hidden = true;
}

// Points at the part of the form that needs attention.
function markInvalid(el, key) {
  sayError(key);
  el.classList.add("invalid");
  el.scrollIntoView({ block: "center" });
  tg.HapticFeedback?.notificationOccurred("error");
}

const clearInvalid = () => form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));

function show(screen) {
  for (const el of [form, check, $("done"), $("history"), $("projects"), $("members"), $("outside"), $("private")]) el.hidden = el !== screen;
  growAll();
  scrollTo(0, 0);
  showBackButton();
}

// ---- Choices with a button for each value ----

const choice = (id) => $(id).querySelector(":checked").value;

function choose(id, value) {
  for (const input of $(id).querySelectorAll("input")) if (input.value === value) input.checked = true;
}

// ---- Draft ----

let saveTimer;
const cards = () => [...list.children].filter((row) => row.photo);
const wordsOf = (row) => row.querySelector("textarea"); // the caption of a photo, or the heading itself

// A photo with a pair stands beside the next one, as before and after.
const photoOf = (card) => ({
  ...card.photo, caption: wordsOf(card).value, pair: Boolean(card.partner) && card.partner === card.nextElementSibling,
});

// Each heading, with the number of photos before it: [{ at, text }]
function headingsNow() {
  const rows = [...list.children];
  return rows.filter((row) => !row.photo).map((row) => ({
    at: rows.slice(0, rows.indexOf(row)).filter((other) => other.photo).length, text: wordsOf(row).value,
  }));
}

async function save() {
  clearTimeout(saveTimer);
  const saved = await saveDraft({
    language: getLanguage(),
    sent, reportId, numberFixed, logos, signatures, groups, other: $("other").checked,
    stamp: $("stamp").checked, sign: $("sign").checked,
    paper: choice("paper"), perPage: choice("per-page"), suffix: $("suffix").value, phrases,
    ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])),
    photos: cards().map(photoOf), headings: headingsNow(),
  });
  $("saved").hidden = !saved || $("restart").hidden;
}

// Whether there is something that starting over would clear.
const started = () => Boolean(list.children.length || fields.title.value || fields.summary.value);

function refresh() {
  const count = cards().length;
  cards().forEach(refreshCard);
  showSignatures();
  $("count").textContent = count ? `${count} / ${MAX_PHOTOS}` : "";
  $("hint").hidden = count > 0;
  $("add").hidden = count >= MAX_PHOTOS;
  $("restart").hidden = !started();
  if ($("restart").hidden) $("saved").hidden = true;
}

function changed() {
  sent = false;
  showFileName();
  clearInvalid();
  clearStatus();
  refresh();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Everything else, such as the project, location and logos, usually stays the same from one report to the next.
function startOver() {
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
  signatures.checker = undefined;
  fields.title.value = fields.summary.value = "";
  fields.date.value = today();
  reportId = crypto.randomUUID();
  numberFixed = false;
  dropPages();
  suggestNumber();
  growAll();
  changed();
  return save();
}

// ---- Groups and report numbers ----

const namesOf = (list) => list.map((g) => g.title).join(", ");
const groupsWith = (ids) => ids.map((id) => directory?.groups.find((g) => g.id === id)).filter(Boolean);

async function loadDirectory() {
  try {
    directory = await (await api("setup")).json();
  } catch (err) {
    if (err.status === 403) show($("private"));
    console.warn("groups not loaded", err); // the app still works without them
    return;
  }
  const gone = groups.filter(({ id }) => !directory.groups.some((g) => g.id === id));
  groups = groupsWith(groups.map(({ id }) => id)); // with their latest names
  if (gone.length) {
    sayError("groupGone", namesOf(gone));
    save();
  }
  showGroups();
  suggestNumber();
}

function groupRow(group) {
  const row = $("group-row").content.firstElementChild.cloneNode(true);
  const [name, box] = row.children;
  name.textContent = group.title;
  box.checked = groups.some(({ id }) => id === group.id);
  box.addEventListener("input", () => {
    groups = box.checked ? [...groups, group] : groups.filter(({ id }) => id !== group.id);
    showDestination();
    suggestNumber();
  });
  return row;
}

function showGroups() {
  $("groups").replaceChildren(...(directory?.groups ?? groups).map(groupRow));
  showDestination();
  // Only the owner can connect a group or choose who may use the bot.
  $("add-group").hidden = $("open-members").hidden = !directory?.owner;
}

// Whether the user wants to pick another person or group in Telegram after sending.
const sharing = () => canShare() && $("other").checked;

// Easy to miss otherwise, because the groups are remembered from the last report.
function showDestination() {
  const names = [namesOf(groups), sharing() && t("otherChat").toLowerCase()].filter(Boolean).join(", ");
  for (const line of document.querySelectorAll(".goes-to")) {
    line.hidden = !names;
    setText(line, "goesTo", names);
  }
}
$("other").addEventListener("input", showDestination);

// "TOWER-009" is followed by "TOWER-010".
const nextNumber = (last) =>
  last ? last.replace(/\d+(?=\D*$)/, (n) => String(Number(n) + 1).padStart(n.length, "0")) : "001";

// Numbers run on per group, or per person for reports that go to no group. With several
// groups, the one that was ticked first counts.
const counter = () => (groups.length ? groupsWith([groups[0].id])[0] : directory);

function suggestNumber() {
  if (!numberFixed && !made && counter()) fields.number.value = nextNumber(counter().last);
}

fields.number.addEventListener("input", () => { numberFixed = true; });
$("add-group").addEventListener("click", () => {
  tg.openTelegramLink(`https://t.me/${directory.bot}?startgroup=true`);
});

// ---- Location ----

// Fills in the name of the place where the phone is now, or its position if the place has no name.
$("locate").addEventListener("click", async () => {
  const before = fields.location.value;
  $("locate").disabled = true;
  say("locating");
  const place = await currentPlace(tg, 30000);
  let name = "";
  if (place) {
    try {
      const language = getLanguage() === "km" ? "km" : "en";
      ({ name } = await (await api("place", { ...place, language })).json());
    } catch (err) {
      console.warn("place name not found", err);
    }
  }
  $("locate").disabled = false;
  // Leave the report alone if its PDF was made, or the location was typed, in the meantime.
  if (form.inert || made || sent || fields.location.value !== before) return;
  if (!place) return sayError("noLocation");
  fields.location.value = name || formatPlace(place);
  growAll();
  changed();
  say(name ? "located" : "locatedPoint");
});

// ---- File name ----

// Shows what the PDF will be called.
function showFileName() {
  const [date, project, title, number] = [fields.date, fields.project, fields.title, fields.number].map((el) => el.value.trim());
  $("file-name").textContent = fileName({ date, project, title: title || t("title"), number }, $("suffix").value);
}

// ---- Signatures ----

const ROLES = { author: "author", checker: "checkedBy" };

// Who checks the report only matters with signature lines.
const showChecker = () => { $("checked-by").hidden = $("signatures").hidden = !$("sign").checked; };
$("sign").addEventListener("change", showChecker);

// What a signature stands for. The author has one for all reports, under the same name. The checker
// signs this report as it is now.
function wordsToSign(signer) {
  if (signer === "author") return fields.author.value.trim();
  const { number, ...signed } = fields;
  return JSON.stringify([
    Object.values(signed).map((el) => el.value.trim()), $("stamp").checked, headingsNow(),
    cards().map(photoOf).map(({ jpeg, caption, taken, place, pair, marks = [] }) =>
      [jpeg.byteLength, caption, taken, place, pair, marks.map((mark) => ({ ...mark, jpeg: mark.jpeg?.byteLength }))]),
  ]);
}

// The signature, or undefined if there is none for what the report says now.
function signatureOf(signer) {
  const signature = signatures[signer];
  return signature && signature.words === wordsToSign(signer) ? signature : undefined;
}

const checkedBefore = () => Boolean(signatures.checker && !signatureOf("checker"));

function showSignatures() {
  for (const button of $("signatures").querySelectorAll("button")) {
    showSignature(button.querySelector(".ink"), signatureOf(button.dataset.signer)?.strokes ?? []);
  }
  $("sign-again").hidden = !checkedBefore();
}

$("signatures").addEventListener("click", ({ target }) => {
  const signer = target.closest("button")?.dataset.signer;
  if (!signer) return;
  openPad({
    role: t(ROLES[signer]), name: fields[signer].value.trim(), signature: signatureOf(signer)?.strokes,
    note: t(signer === "author" ? "keptSignature" : "thisReportOnly"),
  }, (strokes) => {
    signatures[signer] = strokes.length ? { strokes, words: wordsToSign(signer), at: localTime(new Date()) } : undefined;
    changed();
  });
  showBackButton();
});
$("pad").addEventListener("close", showBackButton);

// ---- Logos ----

function showLogos() {
  for (const img of $("logos").querySelectorAll("img")) URL.revokeObjectURL(img.src);
  $("logos").replaceChildren(...logos.map((logo) => {
    const button = $("logo").content.firstElementChild.cloneNode(true);
    translate(button);
    button.firstElementChild.src = URL.createObjectURL(new Blob([logo], { type: "image/png" }));
    button.addEventListener("click", async () => {
      if (await confirmed("confirmLogo")) setLogos(logos.filter((other) => other !== logo));
    });
    return button;
  }));
  $("add-logo").hidden = logos.length >= MAX_LOGOS;
}

function setLogos(list) {
  logos = list;
  showLogos();
  changed();
}

$("logo-file").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const added = [];
  let failed = 0;
  for (const file of files.slice(0, MAX_LOGOS - logos.length)) {
    try {
      added.push(await toLogo(file));
    } catch (err) {
      console.error(err);
      failed++;
    }
  }
  const tooMany = logos.length + files.length > MAX_LOGOS;
  if (added.length) setLogos([...logos, ...added]);
  if (failed) sayError("badPhotos", failed);
  else if (tooMany) sayError("tooManyLogos", MAX_LOGOS);
});

// ---- Photos ----

// photo: { jpeg, taken, place, marks, crop }
function setPhoto(card, photo) {
  const img = card.querySelector("img");
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(new Blob([photo.jpeg], { type: "image/jpeg" }));
  card.photo = photo;
}

// Draws the marks as the thumbnail and the large photo show them: cropped and whole.
function refreshMarks(card) {
  const small = card.querySelector(".marks");
  small.setAttribute("preserveAspectRatio", "xMidYMid slice");
  showMarks(small, card.photo);
  if (card === selected) showMarks($("preview-marks"), card.photo);
}

function makeRow(template, words) {
  const row = $(template).content.firstElementChild.cloneNode(true);
  translate(row);
  wordsOf(row).value = words;
  makeSortable(row, row.querySelector(".handle"), {
    bottomBar: bar,
    onStart: () => row.partner?.classList.add("following"),
    onStep: () => tg.HapticFeedback?.selectionChanged(),
    onDone(steps) {
      row.partner?.classList.remove("following");
      if (steps) glide([...list.children], () => settle(row, steps));
    },
  });
  return row;
}

function addCard({ caption = "", pair, ...photo }) {
  const card = makeRow("card", caption);
  setPhoto(card, photo);
  card.querySelector(".quick").addEventListener("click", () => pickPhrases(card));
  card.querySelector(".join").addEventListener("click", () => {
    if (card.partner) separate(card);
    else join(card, card.nextElementSibling);
    tg.HapticFeedback?.selectionChanged();
    changed();
  });
  card.querySelector(".title").addEventListener("click", () => {
    const row = makeHeading("");
    card.before(row);
    changed();
    wordsOf(row).focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  });
  card.querySelector("img").addEventListener("load", ({ target }) => {
    card.photo.width = target.naturalWidth;
    card.photo.height = target.naturalHeight;
    refreshMarks(card);
  });
  card.querySelector(".thumb").addEventListener("click", () => openSheet(card));
  list.append(card);
  growAll();
  return card;
}

function makeHeading(text) {
  const row = makeRow("photo-heading", text);
  keepOneLine(wordsOf(row));
  row.querySelector(".drop").addEventListener("click", () => removeRow(row, "headingRemoved"));
  return row;
}

// Fills the empty list from a draft or a sent report.
function fillList(photos, headings = []) {
  const added = photos.map(addCard);
  for (const { at, text } of headings) list.insertBefore(makeHeading(text), added[at] ?? null);
  photos.forEach(({ pair }, i) => pair && added[i + 1] && join(added[i], added[i + 1]));
  growAll();
}

function removeRow(row, message) {
  removed = { row, index: [...list.children].indexOf(row), partner: row.partner };
  separate(row);
  row.remove();
  changed();
  say(message);
  $("undo").hidden = false;
}
$("undo").addEventListener("click", () => {
  const { row, index, partner } = removed;
  list.insertBefore(row, list.children[index] ?? null);
  translate(row); // the language may have changed since
  if (partner && !partner.partner && isBeside(row, partner)) join(row, partner);
  changed();
  row.scrollIntoView({ block: "center" });
});

// ---- Before and after: two joined photos ----

const isBeside = (row, other) => row.previousElementSibling === other || row.nextElementSibling === other;

function join(card, other) {
  card.partner = other;
  other.partner = card;
}

function separate(row) {
  if (row.partner) row.partner = row.partner.partner = null;
}

// After a row was moved by some steps: joined photos stay together, with nothing between them.
function settle(row, steps) {
  const [above, below] = [row.previousElementSibling, row.nextElementSibling];
  if (above?.partner && above.partner === below) {
    // The others move, because the row itself would lose the keyboard's focus.
    if (steps < 0) row.after(above);
    else row.before(below);
  }
  const { partner } = row;
  if (partner && !isBeside(row, partner)) {
    if (row.classList.contains("before")) row.after(partner);
    else row.before(partner);
  }
  changed();
}

// Shows whether a photo is before or after, and only the buttons that make sense.
function refreshCard(card) {
  const { partner, previousElementSibling: above, nextElementSibling: below } = card;
  if (partner && !isBeside(card, partner)) return; // being moved
  const side = partner && (partner === below ? "before" : "after");
  card.classList.toggle("before", side === "before");
  card.classList.toggle("after", side === "after");
  showSide(card.querySelector(".side"), side);
  const button = card.querySelector(".join");
  button.hidden = !partner && !(below?.photo && !below.partner);
  button.setAttribute("aria-pressed", Boolean(partner));
  card.querySelector(".title").hidden = side === "after" || Boolean(above && !above.photo);
}

function showSide(label, side) {
  label.hidden = !side;
  if (!side || label.dataset.t === side) return;
  label.dataset.t = side;
  setText(label, side);
}

// ---- Captions and new photos ----

function pickPhrases(card) {
  openPhrases({
    number: cards().indexOf(card) + 1,
    text: wordsOf(card).value,
    own: phrases,
    onText(text) {
      wordsOf(card).value = text;
      if (card === selected) $("sheet-caption").value = text;
      growAll();
      changed();
    },
    onOwn(own) {
      phrases = own;
      save();
    },
  });
  showBackButton();
}
$("phrases").addEventListener("close", showBackButton);

async function importPhotos(files, fromCamera, use) {
  const controls = [submit, $("picker"), $("camera")];
  let failed = 0;
  for (const el of controls) el.disabled = true;
  for (const [i, file] of files.entries()) {
    say("adding", i + 1, files.length);
    try {
      const jpeg = await toJpeg(file);
      const locate = () => ($("stamp").checked ? currentPlace(tg) : null);
      use({ jpeg, ...(await readStamp(file, { fromCamera, locate })) });
      changed();
    } catch (err) {
      console.error(err);
      failed++;
    }
  }
  for (const el of controls) el.disabled = false;
  if (failed) sayError("badPhotos", failed);
  else clearStatus();
  return failed;
}

async function addPhotos(event) {
  const files = [...event.target.files];
  event.target.value = ""; // so the same photo can be picked again
  const room = MAX_PHOTOS - cards().length;
  let first;
  const failed = await importPhotos(files.slice(0, room), event.target.id === "camera", (photo) => {
    const card = addCard(photo);
    first ??= card;
  });
  if (!failed && files.length > room) sayError("tooMany", MAX_PHOTOS);
  first?.scrollIntoView({ block: "center" });
}
$("picker").addEventListener("change", addPhotos);
$("camera").addEventListener("change", addPhotos);

// ---- One photo, large ----

function openSheet(card) {
  selected = card;
  setText($("sheet-title"), "photoNumber", cards().indexOf(card) + 1);
  $("preview").src = card.querySelector("img").src;
  showSide($("sheet-side"), card.querySelector(".side:not([hidden])")?.dataset.t);
  const { taken, place } = card.photo;
  if (taken || place) $("sheet-stamp").textContent = [formatTaken(taken), formatPlace(place)].filter(Boolean).join("   ");
  else setText($("sheet-stamp"), "noStamp");
  showMarks($("preview-marks"), card.photo);
  $("sheet-caption").value = wordsOf(card).value;
  $("previous").disabled = !neighbour(-1);
  $("next").disabled = !neighbour(1);
  if (!sheet.open) {
    sheet.showModal();
    showBackButton();
  }
  growAll();
}

// The photo so many places after the one in the sheet
const neighbour = (steps) => cards()[cards().indexOf(selected) + steps];

$("sheet-caption").addEventListener("input", (event) => {
  wordsOf(selected).value = event.target.value;
  changed();
});
$("sheet-quick").addEventListener("click", () => pickPhrases(selected));
$("previous").addEventListener("click", () => openSheet(neighbour(-1)));
$("next").addEventListener("click", () => openSheet(neighbour(1)));
$("replace").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const card = selected;
  sheet.close();
  await importPhotos(files, false, (photo) => setPhoto(card, photo));
});
$("remove").addEventListener("click", () => {
  removeRow(selected, "removed");
  sheet.close();
});
$("sheet-close").addEventListener("click", () => sheet.close());
sheet.addEventListener("click", (event) => {
  const box = sheet.getBoundingClientRect();
  if (event.target === sheet && event.clientY < box.top) sheet.close(); // tapped outside
});
sheet.addEventListener("close", () => {
  showBackButton();
  selected.scrollIntoView({ block: "nearest" });
});

function startDrawing() {
  const card = selected;
  openDrawing(card.photo, $("preview").src, () => {
    refreshMarks(card);
    changed();
  });
  showBackButton();
}
$("draw-open").addEventListener("click", startDrawing);
$("text-open").addEventListener("click", () => {
  startDrawing();
  addText();
});
$("picture-open").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  startDrawing();
  addPicture(file);
});
$("draw").addEventListener("close", showBackButton);

$("crop-open").addEventListener("click", async () => {
  const card = selected;
  await openCrop(card.photo, (photo) => {
    setPhoto(card, photo);
    refreshMarks(card);
    openSheet(card);
    changed();
  });
  showBackButton();
});
$("crop").addEventListener("close", showBackButton);

// ---- Telegram's back button closes whatever is on top ----

function topLayer() {
  if ($("pad").open) return () => $("pad").close();
  if ($("words").open) return () => $("words").close();
  if ($("draw").open) return () => $("draw").close();
  if ($("crop").open) return () => $("crop").close();
  if ($("phrases").open) return () => $("phrases").close();
  if (sheet.open) return () => sheet.close();
  if (!$("history").hidden || !$("members").hidden) return leavePage;
  if (!$("projects").hidden) return () => show(form);
  if (!check.hidden && !check.inert) return leaveCheck;
  return null;
}

function showBackButton() {
  if (topLayer()) tg?.BackButton?.show();
  else tg?.BackButton?.hide();
}

// ---- Sent reports ----

function openHistory() {
  show($("history"));
  loadHistory();
}

const leavePage = () => (sent ? showSent() : show(form));

const confirmed = (key, ...args) => new Promise((resolve) => tg.showConfirm(t(key, ...args), resolve));

// Fills the form from a sent report, either to correct it or as the start of a new one.
async function openReport(report, asNew) {
  const busyWithAnother = !sent && report.id !== reportId && started();
  if (busyWithAnother && !(await confirmed("confirmReplace"))) return;
  await startOver();
  fields.title.value = report.title;
  fields.project.value = report.project ?? "";
  fields.location.value = report.location ?? "";
  fields.summary.value = report.overview ?? "";
  fields.checker.value = report.checker ?? "";
  $("stamp").checked = report.stamp ?? true;
  $("sign").checked = report.sign ?? false;
  showChecker();
  choose("paper", report.paper ?? "landscape");
  choose("per-page", report.perPage ?? "6");
  fillList(report.photos, report.headings);
  if (!asNew) {
    reportId = report.id;
    numberFixed = true;
    fields.number.value = report.number;
    fields.date.value = report.date;
    fields.author.value = report.author;
    groups = groupsWith(report.groups);
    showGroups();
  }
  changed();
  await save();
  show(form);
}

const refused = () => show($("private"));
setUpHistory({ open: openReport, refused });
$("open-history").addEventListener("click", openHistory);
$("done-history").addEventListener("click", openHistory);
$("history-back").addEventListener("click", leavePage);

// ---- Saved projects ----

setUpProjects({
  confirmed, refused,
  current: () => ({
    name: fields.project.value.trim(), location: fields.location.value.trim(), groups: groups.map(({ id }) => id), logos,
  }),
  use(project) {
    fields.project.value = project.name;
    fields.location.value = project.location;
    groups = groupsWith(project.groups);
    showGroups();
    suggestNumber();
    setLogos(project.logos);
    show(form);
    say("projectUsed");
  },
});
$("open-projects").addEventListener("click", () => {
  show($("projects"));
  loadProjects();
});
$("projects-back").addEventListener("click", () => show(form));

// ---- Members ----

setUpMembers({ confirmed, refused, botName: () => directory.bot });
$("open-members").addEventListener("click", () => {
  show($("members"));
  loadMembers();
});
$("members-back").addEventListener("click", leavePage);

// ---- Report ----

function reportDate() {
  const [y, m, d] = fields.date.value.split("-").map(Number);
  return y ? t("longDate", y, m, d) : "";
}

// The line under the title. With signature lines, the author stands there instead.
function details() {
  const number = fields.number.value.trim();
  const author = !$("sign").checked && fields.author.value.trim();
  return [
    fields.project.value.trim(), number && t("reportNumber", number), fields.location.value.trim(),
    reportDate(), author && t("preparedBy", author),
  ].filter(Boolean).join("  |  ");
}

form.addEventListener("input", changed);
// These can take up several lines, but a pasted line break has no place in them.
function keepOneLine(box) {
  box.addEventListener("input", () => {
    if (box.value.includes("\n")) box.value = box.value.replace(/\s*\n\s*/g, " ");
  });
}
[fields.title, fields.project, fields.location].forEach(keepOneLine);
form.addEventListener("keydown", (event) => {
  // The keyboard's Done key should close the keyboard, not send the report. A summary can have several lines.
  if (event.key === "Enter" && event.target.matches(".field input, .field textarea:not(#summary), .head textarea")) {
    event.preventDefault();
    event.target.blur();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearInvalid();
  const title = fields.title.value.trim();
  if (!title) {
    markInvalid(fields.title.parentElement, "needTitle");
    fields.title.focus({ preventScroll: true });
    return;
  }
  if (!cards().length) {
    markInvalid($("add"), "needPhoto");
    return;
  }

  form.inert = true; // no edits while the PDF is being made
  form.classList.add("sending");
  setText(submit, "creating");
  clearStatus();
  try {
    openCheck(await makeReport(title));
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    sayError(navigator.onLine ? "notMade" : "offline");
  }
  form.inert = false;
  form.classList.remove("sending");
  setText(submit, "create");
});

// For the PDF. The author signs every report anew by making it.
function signerOf(signer) {
  const signature = signatureOf(signer);
  const time = signer === "author" ? localTime(new Date()) : signature?.at;
  return {
    role: t(ROLES[signer]), name: fields[signer].value.trim(), signature: signature?.strokes, signed: t("signed", formatTaken(time)),
  };
}

async function makeReport(title) {
  const stamp = $("stamp").checked;
  const sign = $("sign").checked;
  const [paper, perPage] = [choice("paper"), choice("per-page")];
  const [author, checker] = [fields.author, fields.checker].map((el) => el.value.trim());
  const [photos, headings] = [cards().map(photoOf), headingsNow()];
  const { pdf, pages } = await createPdf({
    paper, perPage: Number(perPage), title, details: details(), summary: fields.summary.value, date: reportDate(), logos, headings,
    signers: sign ? Object.keys(ROLES).map(signerOf) : [],
    labels: {
      number: (n) => t("digits", n), page: (i, n) => t("pageNumber", i, n), summary: t("summary"), sign: t("signHere"),
      continued: (heading) => t("continued", heading), before: t("before"), after: t("after"),
    },
    photos: photos.map(({ taken, place, ...photo }) =>
      (stamp ? { ...photo, taken: formatTaken(taken), place: formatPlace(place) } : photo)),
  });
  const info = {
    id: reportId, number: fields.number.value.trim(), title, date: fields.date.value, author,
    groups: groups.map(({ id }) => id), project: fields.project.value.trim(), suffix: $("suffix").value.trim(),
    // What the history needs to open this report again; the photos are in the PDF.
    // The summary is saved as overview, because older reports have another kind of summary.
    details: {
      location: fields.location.value, overview: fields.summary.value, checker, sign, stamp, paper, perPage, headings,
      photos: photos.map(({ caption, taken, place, pair, marks = [] }) => {
        const words = { caption, pair, marks: marks.map(({ jpeg, ...mark }) => mark) };
        return stamp ? { ...words, taken, place } : words;
      }),
    },
  };
  return { info, pdf, pages };
}

// ---- Checking the PDF before it is sent ----

// The page with all pages of the PDF, to check it or, after sending, to look at it again.
function showCheck() {
  setText($("check-title"), made ? "check" : "sentReport");
  $("check-bar").hidden = !made;
  $("sheets").classList.remove("large");
  show(check);
}

function openCheck({ info, pdf, pages }) {
  dropPages();
  made = { info, pdf, scrolled: scrollY };
  clearStatus();
  showCheck();
  if ($("sign").checked && checkedBefore()) say("signAgain"); // that signature is not in the PDF
  showPages($("sheets"), pages, (i, n) => {
    const button = $("sheet-page").content.firstElementChild.cloneNode(true);
    button.setAttribute("aria-label", t("pageNumber", i, n));
    return button;
  }).catch((err) => {
    console.error(err);
    if (made?.pdf !== pdf) return;
    dropPages();
    say("noPreview");
  });
}

function dropPages() {
  clearPages($("sheets"));
  $("first-page").replaceChildren();
}

// Back to the report, where it was left. After it was sent, back to the last screen.
function leaveCheck() {
  if (!made) return show($("done"));
  const { scrolled } = made;
  made = null;
  dropPages();
  suggestNumber(); // the numbers may have arrived meanwhile
  show(form);
  scrollTo(0, scrolled);
}
$("check-back").addEventListener("click", leaveCheck);

$("send").addEventListener("click", async () => {
  const { info, pdf } = made;
  const button = $("send");
  numberFixed = true; // the server may reserve it even if sending then fails
  check.inert = true;
  check.classList.add("sending");
  showBackButton();
  setText(button, "sending");
  clearStatus();
  try {
    const result = await sendReport(info, pdf, (percent) => {
      if (percent < 100) setText(button, "sendingPercent", percent);
      else setText(button, "sending");
    });
    tg.HapticFeedback?.notificationOccurred("success");
    sent = true;
    if (counter()) counter().last = result.last;
    await save(); // kept, so that a mistake can still be corrected
    made = null;
    showFirstPage();
    showSent(result.failed);
    if (sharing()) shareSent();
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    explainNotSent(err, info.number);
  }
  check.inert = false;
  check.classList.remove("sending");
  setText(button, "send");
  showBackButton();
});

function explainNotSent({ status, message }, number) {
  if (status === 403) {
    made = null;
    dropPages();
    show($("private"));
    return;
  }
  // These need a change in the report. After anything else, sending can simply be tried again.
  if ([409, 410, 413].includes(status)) leaveCheck();
  if (status === 409) {
    const { last } = JSON.parse(message);
    if (counter()) counter().last = last;
    fields.number.value = nextNumber(last);
    sayError("numberUsed", number, fields.number.value);
    save();
  } else if (hasText(`error${status}`)) sayError(`error${status}`);
  else sayError(navigator.onLine ? "failed" : "offline");
  if (status === 410) loadDirectory(); // says which group it is
}

// The last screen shows the first page of the report as soon as it is drawn. If the pages
// could not be drawn, there is only the tick.
function showFirstPage() {
  const drawn = $("sheets").querySelector("img");
  if (!drawn) return;
  const button = $("sheet-page").content.firstElementChild.cloneNode(true);
  button.setAttribute("aria-label", t("showReport"));
  button.addEventListener("click", showCheck);
  const add = () => {
    button.firstElementChild.src = drawn.src;
    $("first-page").replaceChildren(button);
  };
  if (drawn.src) add();
  else drawn.addEventListener("load", add, { once: true });
}

// Right after sending, the next step is the chat, and failed has the ids of the groups that did
// not get the report. When the app is opened again later, it is usually a new report.
function showSent(failed) {
  const posted = failed ? groups.filter(({ id }) => !failed.includes(id)) : [];
  setText($("sent-note"), posted.length ? "sentGroups" : "sentNote", namesOf(posted));
  if (failed?.length) $("sent-note").append(` ${t("notPosted", namesOf(groups.filter((g) => !posted.includes(g))))}`);
  $("close").hidden = !failed;
  $("again").className = failed ? "secondary" : "primary";
  show($("done"));
}

// Lets the user pick a person or group that also gets the report.
async function shareSent() {
  $("share").disabled = true;
  try {
    await shareReport(reportId);
  } catch (err) {
    console.error(err);
    tg.showAlert(t("notShared"));
  }
  $("share").disabled = false;
}
$("share").addEventListener("click", shareSent);

$("restart").addEventListener("click", () => {
  confirmed("confirmClear").then((ok) => ok && startOver());
});
$("languages").addEventListener("change", (event) => {
  setLanguage(event.target.value); // the form's input event then saves it
  showDestination();
  showFileName();
  growAll();
});
$("close").addEventListener("click", () => tg.close());
$("edit-report").addEventListener("click", () => show(form));
$("again").addEventListener("click", async () => {
  await startOver();
  show(form);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !form.hidden) save();
  else if (!document.hidden && directory && !form.hidden) loadDirectory(); // the bot may have joined a group meanwhile
});

// ---- Start ----

// Follows Telegram's light or dark mode, and colours Telegram's frame to match the page.
function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = root.style.colorScheme = tg.colorScheme === "dark" ? "dark" : "light";
  const color = getComputedStyle(root).getPropertyValue("--page").trim();
  if (!tg.isVersionAtLeast?.("6.9")) return; // older versions only know their own colours
  tg.setHeaderColor?.(color);
  tg.setBackgroundColor?.(color);
  tg.setBottomBarColor?.(color);
}

async function start() {
  const user = tg?.initDataUnsafe?.user;
  const usual = (user?.language_code ?? navigator.language).startsWith("km") ? "km" : "en";
  setLanguage(usual);
  if (!tg?.initData) {
    show($("outside"));
    return;
  }
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.(); // scrolling and dragging must not close the app
  tg.BackButton?.onClick(() => topLayer()?.());
  applyTheme();
  tg.onEvent("themeChanged", applyTheme);
  tg.onEvent("shareMessageFailed", ({ error }) => {
    if (error !== "USER_DECLINED") tg.showAlert(t("notShared")); // else the user just closed the list
  });

  const draft = await loadDraft();
  setLanguage(["en", "km"].includes(draft?.language) ? draft.language : usual);
  choose("languages", getLanguage());
  choose("paper", draft?.paper);
  choose("per-page", draft?.perPage);
  $("suffix").value = draft?.suffix ?? "";
  phrases = draft?.phrases ?? [];
  showFileName();
  $("my-id").textContent = user ? `ID ${user.id}` : "";
  fields.title.value = draft?.title ?? "";
  fields.project.value = draft?.project ?? "";
  fields.location.value = draft?.location ?? "";
  fields.author.value = draft?.author ?? [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  fields.summary.value = draft?.summary ?? "";
  fields.checker.value = draft?.checker ?? "";
  const inProgress = draft?.title || draft?.summary || draft?.photos.length;
  fields.date.value = (inProgress && draft.date) || today();
  fields.number.value = draft?.number ?? "";
  reportId = draft?.reportId ?? reportId;
  numberFixed = draft?.numberFixed ?? false;
  signatures = draft?.signatures ?? {};
  logos = draft?.logos ?? [draft?.logo].filter(Boolean); // older drafts had one
  groups = draft?.groups ?? [draft?.group].filter(Boolean); // older drafts had one
  $("other").checked = draft?.other ?? false;
  $("other-chat").hidden = $("share").hidden = !canShare();
  $("stamp").checked = draft?.stamp ?? true;
  $("sign").checked = draft?.sign ?? false;
  showChecker();
  showLogos();
  showGroups();
  if (draft) fillList(draft.photos, draft.headings);
  refresh();
  sent = Boolean(draft?.sent);
  if (sent) showSent();
  else show(form);
  loadDirectory();
}
start();
