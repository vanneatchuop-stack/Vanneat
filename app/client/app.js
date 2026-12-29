import { fileName } from "../shared/file-name.js";
import { nextNumber } from "../shared/number.js";
import { projectKey, scopeOf } from "../shared/project.js";
import { api } from "./api.js";
import { showProgress } from "./busy.js";
import { byTime } from "./by-time.js";
import { setUpFiles, setUpFullScreen } from "./computer.js";
import { openCrop, turned } from "./crop.js";
import { describeAll } from "./describe.js";
import { changeOther, dropOther, keepOther, loadDraft, loadNames, loadOther, saveDraft, saveNames } from "./draft.js";
import { loadDrafts, othersThan, setUpDrafts, showHowMany } from "./drafts.js";
import { addPicture, addText, openDrawing } from "./draw.js";
import { hasKhmer, isKhmer, toEnglish } from "./english.js";
import { setUpFolds, showLine } from "./fold.js";
import { fontFile } from "./font.js";
import { growAll, keepOneLine } from "./grow.js";
import { fetchDraft, sendDraft } from "./handover.js";
import { isPicking, loadHistory, pick, setUpHistory } from "./history.js";
import { showMarks } from "./marks.js";
import { loadMembers, setUpMembers } from "./members.js";
import { setUpNames } from "./names.js";
import { fillLines, linesNow, showLines } from "./own-lines.js";
import { nextChoice, showPaper } from "./paper.js";
import { openPhrases } from "./phrases.js";
import { currentPlace, formatPlace, formatTaken, localTime, readStamp, toJpeg, toLogo, toPlan, toThumb } from "./photo.js";
import { openPlan } from "./plan.js";
import { clearPages, pageButton, showPages } from "./preview.js";
import { loadProjects, openProject, setUpProjects } from "./projects.js";
import { glide, makeSortable } from "./reorder.js";
import { makePdf } from "./report.js";
import { openRequest } from "./request.js";
import { sendPdf } from "./sending.js";
import { askHeading, choosePhotos, chosen, isChoosing, setUpSeveral, under } from "./several.js";
import { canShare, shareReport } from "./share.js";
import { openPad, showSignature } from "./sign.js";
import { sameFile } from "./spots.js";
import { fetchReport } from "./stored.js";
import { openTeam, setUpTeam } from "./team.js";
import { getLanguage, hasText, setLanguage, setText, short, t, translate } from "./i18n.js";

const MAX_PHOTOS = 80;
const MAX_LOGOS = 3;
const MOST_OPENED = 3; // times that the app sends a report by itself after it was closed
const PATIENCE = 10; // seconds to wait for a saved project after its name was tapped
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
let undo = null; // what the Undo button does
let made = null; // { info, pdf, scrolled } of the report on the check page, which can be sent
let sending = null; // { stop(), tryNow() } while it is sent; tryNow is only there without a connection
let waiting = null; // { key, opened } of a report that goes out by itself, also after the app was closed: opened counts how often
let sent = false; // the report has not changed since it was last sent
let reportId = crypto.randomUUID(); // lets a corrected report keep its number
let numberFixed = false; // the number was typed in or used for sending, so do not suggest another
let logos = []; // PNGs
let plan = null; // the JPEG of a plan, on which photos can have a spot
let signatures = {}; // { author, checker }, each { strokes, words, at }: what was signed, and when
let asked = null; // { id, name } of the person who signs as checker on their own phone, in Telegram's words
let returned = null; // { name, note } of the person who sent the report back instead of signing it
let copy = null; // { of, names, usual } of an English copy: the id of its original, the names there, and the form as it was before
let passed = null; // when this report was last the same as in the user's chat, from where another device can go on with it, by the server's clock
let edited = false; // it has changed since then
let isJoined = false; // it was made from several reports, so it is no part of a weekly one
let coverCard = null; // the card of the photo chosen for the cover page; without one it is the first
let phrases = []; // the user's own quick captions
let groups = []; // { id, title } of each group that also gets the report, in the order they were ticked
let directory = null; // { bot, owner, groups: [{ id, title }] }, once the server has answered
let savedProjects = []; // { id, name, location } of each project that the team has saved
let ahead = 0; // milliseconds that the server's clock is ahead of the one here, which can be wrong on a computer
let lastNumbers = new Map(); // the last number of each project and group, and of the user's own chat, as scopeOf calls them
let projectLines = null; // the names of the lines that a project has beside the usual ones, by projectKey, once they are known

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

// Shows the Undo button beside the message.
function offerUndo(action) {
  undo = action;
  $("undo").hidden = false;
}
$("undo").addEventListener("click", () => undo());

const clearInvalid = () => form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));

function show(screen) {
  choosePhotos(false);
  for (const el of [form, check, $("done"), $("history"), $("drafts"), $("projects"), $("members"), $("request"), $("signed"), $("outside"), $("private")]) {
    el.hidden = el !== screen;
  }
  if (screen === form) showHowMany(reportId);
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

const photoOf = (card) => ({ ...card.photo, caption: wordsOf(card).value });

// Each heading, with the number of photos before it: [{ at, text }]
function headingsNow() {
  const rows = [...list.children];
  return rows.filter((row) => !row.photo).map((row) => ({
    at: rows.slice(0, rows.indexOf(row)).filter((other) => other.photo).length, text: wordsOf(row).value,
  }));
}

// Everything on the screen, for fillForm
const draftNow = () => ({
  language: getLanguage(),
  sent, waiting, reportId, numberFixed, logos, plan, signatures, asked, returned, copy, passed, edited, isJoined, groups, other: $("other").checked, cover: coverIndex(),
  stamp: $("stamp").checked, sign: $("sign").checked,
  paper: choice("paper"), perPage: choice("per-page"), suffix: $("suffix").value, phrases,
  ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])),
  lines: linesNow(), photos: cards().map(photoOf), headings: headingsNow(),
});

// The lines that say something
const withWords = (lines = []) => lines.map(({ name, value }) => ({ name, value: value.trim() })).filter(({ value }) => value);

// Resolves to whether the phone has kept the report.
async function save() {
  clearTimeout(saveTimer);
  const saved = (await saveDraft(draftNow())) !== undefined;
  $("saved").hidden = !saved || $("restart").hidden;
  return saved;
}

// Whether there is something that starting over would clear.
const started = () => Boolean(list.children.length || fields.title.value || fields.summary.value || withWords(linesNow()).length);

function refresh() {
  const count = cards().length;
  for (const card of cards()) { // no second heading right below another one
    const { previousElementSibling: above } = card;
    card.querySelector(".title").hidden = Boolean(above && !above.photo);
  }
  showReturned();
  $("copy-note").hidden = !copy;
  showOwnLines();
  showFolds();
  showSignatures();
  showCover();
  showPlaced();
  showPaper($("paper"), $("per-page"));
  $("describe").hidden = !describing && !withoutCaption().length;
  $("describe").setAttribute("aria-pressed", Boolean(describing));
  $("select").hidden = count < 2;
  $("by-time").hidden = rowsByTime().every((row, i) => row === list.children[i]);
  $("count").textContent = count ? `${count} / ${MAX_PHOTOS}` : "";
  $("hint").hidden = count > 0;
  $("add").hidden = count >= MAX_PHOTOS;
  $("restart").hidden = !started();
  if ($("restart").hidden) $("saved").hidden = true;
}

// The lines of the project, however its name got into the form. An English copy only has those of the original.
function showOwnLines() {
  if (projectLines) showLines(copy ? [] : projectLines.get(projectKey(fields.project.value)) ?? []);
}

// What is in the folded parts of the form
function showFolds() {
  const { number, date, location, author } = Object.fromEntries(Object.entries(fields).map(([name, el]) => [name, el.value.trim()]));
  showLine($("facts"), [number, date.split("-").reverse().join("/"), location, author]);
  const again = $("sign").checked && checkedBefore();
  showLine($("more"), again ? [t("signAgain")] : [
    `${t(choice("paper"))}, ${t("perPageShort", choice("per-page"))}`, $("cover").checked && t("cover"), plan && t("plan"),
    fields.summary.value.trim() && t("summary"), $("sign").checked && t("signature"),
  ], again);
}

// What the person who should sign wants changed
function showReturned() {
  $("returned").hidden = !returned;
  if (returned) setText($("returned"), "returnedBy", returned.name, returned.note);
}

function changed() {
  sent = false;
  edited = true;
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

function clearList() {
  choosePhotos(false);
  describing?.abort();
  coverCard = null;
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
}

// What belongs to the user, not to the report, stays as it is now.
const withOwn = (draft) => ({ ...draft, phrases, signatures: { ...draft.signatures, author: signatures.author ?? draft.signatures.author } });

// Everything else, such as the project, location, logos and plan, usually stays the same from one report to the next.
// After an English copy, it is as it was before.
function startOver() {
  if (copy) fillForm(withOwn(copy.usual));
  clearList();
  signatures.checker = undefined;
  returned = passed = null;
  isJoined = false;
  fields.title.value = fields.summary.value = "";
  fillLines([]);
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
    lastNumbers = new Map(directory.numbers);
    projectLines = new Map(directory.lines);
    savedProjects = directory.projects ?? [];
    ahead = (directory.now ?? Date.now()) - Date.now();
  } catch (err) {
    if (err.status === 403) show($("private"));
    console.warn("groups not loaded", err); // the app still works without them
    return;
  }
  checkGroups();
}

// The groups of a report that was kept on the phone may have another name now, or be gone.
function checkGroups() {
  const gone = groups.filter(({ id }) => !directory.groups.some((g) => g.id === id));
  groups = groupsWith(groups.map(({ id }) => id));
  if (gone.length) {
    sayError("groupGone", namesOf(gone));
    save();
  }
  showGroups();
  showOwnLines();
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
const sharing = () => canShare() && !asking() && $("other").checked;

// Easy to miss otherwise, because the groups are remembered from the last report.
function showDestination() {
  const person = asking();
  const names = [namesOf(groups), sharing() && t("otherChat").toLowerCase()].filter(Boolean).join(", ");
  $("other-chat").hidden = !canShare() || Boolean(person); // a report is only shared once it is signed
  for (const line of document.querySelectorAll(".goes-to")) {
    line.hidden = !names && !person;
    if (person) setText(line, "signsFirst", person.name, names);
    else setText(line, "goesTo", names);
  }
}
$("other").addEventListener("input", showDestination);

// What counts the number of this report. With several groups, that is the one that was ticked first.
const scope = () => scopeOf(fields.project.value, groups.map(({ id }) => id), tg.initDataUnsafe.user?.id);

function suggestNumber() {
  if (!numberFixed && !made && directory) fields.number.value = nextNumber(lastNumbers.get(scope()));
  showFolds();
}

fields.number.addEventListener("input", () => { numberFixed = true; });
fields.project.addEventListener("input", suggestNumber);
$("add-group").addEventListener("click", () => {
  tg.openTelegramLink(`https://t.me/${directory.bot}?startgroup=true`);
});

// ---- Location ----

// Fills in the name of the place where the phone is now, or its position if the place has no name.
$("locate").addEventListener("click", async () => {
  const [before, forReport] = [fields.location.value, reportId];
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
  // Leave the report alone if its PDF was made, the location was typed or another report was opened in the meantime.
  if (form.inert || made || sent || reportId !== forReport || fields.location.value !== before) return;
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
  $("file-name").textContent = fileName({ date, project, title, number }, $("suffix").value);
}

// ---- Signatures ----

const ROLES = { author: "author", checker: "checkedBy" };

// The person who gets the report to sign it on their own phone, if there is one
const asking = () => ($("sign").checked ? asked : null);

// Who checks the report only matters with signature lines.
function showChecker() {
  $("checked-by").hidden = $("signatures").hidden = !$("sign").checked;
  showDestination();
}
$("sign").addEventListener("change", showChecker);

function chooseChecker() {
  openTeam(asked);
  showBackButton();
}
$("ask-checker").addEventListener("click", chooseChecker);
$("team").addEventListener("close", showBackButton);

function setAsked(person) {
  asked = person;
  showDestination();
}
// The name can be written in another way, but without one there is nobody to ask.
fields.checker.addEventListener("input", () => { if (!fields.checker.value.trim()) setAsked(null); });

// What a signature stands for. The author has one for all reports, under the same name, also if an English copy
// writes it in other letters. The checker signs this report as it is now. The false after the place of a photo keeps
// signatures valid that were written when two photos could be joined.
function wordsToSign(signer) {
  if (signer === "author") return copy ? copy.names.author : fields.author.value.trim();
  const { number, ...signed } = fields;
  const lines = withWords(linesNow());
  return JSON.stringify([
    Object.values(signed).map((el) => el.value.trim()), $("stamp").checked, headingsNow(),
    cards().map(photoOf).map(({ jpeg, caption, taken, place, marks = [], spot }) =>
      [jpeg.byteLength, caption, taken, place, false, marks.map((mark) => ({ ...mark, jpeg: mark.jpeg?.byteLength })), ...(spot ? [spot] : [])]),
    ...(placed().length ? [plan.byteLength] : []), ...(lines.length ? [lines] : []),
  ]);
}

// The signature, or undefined if there is none for what the report says now.
function signatureOf(signer) {
  if (signer === "checker" && asking()) return undefined;
  const signature = signatures[signer];
  return signature && signature.words === wordsToSign(signer) ? signature : undefined;
}

const checkedBefore = () => Boolean(signatures.checker && !asking() && !signatureOf("checker"));

function showSignatures() {
  for (const button of $("signatures").querySelectorAll("button")) {
    showSignature(button.querySelector(".ink"), signatureOf(button.dataset.signer)?.strokes ?? []);
    button.classList.toggle("asked", button.dataset.signer === "checker" && Boolean(asking()));
  }
  $("sign-again").hidden = !checkedBefore();
}

$("signatures").addEventListener("click", ({ target }) => {
  const signer = target.closest("button")?.dataset.signer;
  if (!signer) return;
  if (signer === "checker" && asking()) return chooseChecker();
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

// ---- Plan with photo numbers ----

const placed = () => cards().filter(({ photo }) => photo.spot);

// The photos only have their spots on the plan where they were put.
function setPlan(jpeg) {
  if (!sameFile(plan, jpeg)) for (const { photo } of cards()) photo.spot = undefined;
  plan = jpeg ?? null;
  const [img] = $("open-plan").children;
  URL.revokeObjectURL(img.src);
  if (plan) img.src = URL.createObjectURL(new Blob([plan], { type: "image/jpeg" }));
  $("add-plan").hidden = Boolean(plan);
  $("open-plan").hidden = !plan;
}

// Takes over the plan of another report or of a saved project, before its name is filled in. If that has none, the plan
// on the screen stays for as long as the project is the same.
function takePlan(jpeg, project) {
  if (jpeg || projectKey(project) !== projectKey(fields.project.value)) setPlan(jpeg);
}

// How many photos are on the plan, and beside the photos how many are not
function showPlaced() {
  const [count, done] = [cards().length, placed().length];
  if (!plan) setText($("plan-note"), "planNote");
  else if (count) setText($("plan-note"), "onPlan", done, count);
  else setText($("plan-note"), "photosFirst");
  $("place-photos").hidden = !plan || !count;
  $("place-photos").lastElementChild.textContent = count - done || "";
}

async function placePhotos() {
  const all = cards();
  await openPlan({
    jpeg: plan,
    photos: all.map((card) => ({ src: card.querySelector("img").src, caption: wordsOf(card).value, spot: card.photo.spot })),
    onChange(spots) {
      for (const [i, spot] of spots.entries()) all[i].photo.spot = spot;
      changed();
    },
    async onRemove() {
      if (!(await confirmed("confirmPlan"))) return;
      $("plan").close();
      setPlan(null);
      changed();
    },
  });
  showBackButton();
}
$("place-photos").addEventListener("click", placePhotos);
$("open-plan").addEventListener("click", placePhotos);
$("plan").addEventListener("close", showBackButton);

async function usePlanFile(file) {
  try {
    setPlan(await toPlan(file));
  } catch (err) {
    console.error(err);
    return sayError("badPhotos", 1);
  }
  changed();
  if (cards().length) placePhotos();
}
$("plan-file").addEventListener("change", ({ target }) => {
  const [file] = target.files;
  target.value = "";
  if (file) usePlanFile(file);
});

// ---- Photos ----

// photo: { jpeg, taken, place, marks, crop, spot }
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
    onStep: () => tg.HapticFeedback?.selectionChanged(),
    onDone: changed,
  });
  return row;
}

function addCard({ caption = "", ...photo }) {
  const card = makeRow("card", caption);
  setPhoto(card, photo);
  card.querySelector(".quick").addEventListener("click", () => pickPhrases(card));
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
  growAll();
}

function removeRow(row, message) {
  const index = [...list.children].indexOf(row);
  row.remove();
  changed();
  say(message);
  offerUndo(() => {
    list.insertBefore(row, list.children[index] ?? null);
    translate(row); // the language may have changed since
    changed();
    row.scrollIntoView({ block: "center" });
  });
}

// ---- Cover page ----

// Which photo is on the cover page, or undefined without one
const coverIndex = () => ($("cover").checked ? Math.max(0, cards().indexOf(coverCard)) : undefined);

function setCover(index) {
  $("cover").checked = index !== undefined;
  coverCard = index ? cards()[index] : null;
}

let coverShown = ""; // the photos to choose from, and the language of their labels

function showCover() {
  const box = $("cover-photos");
  const sources = $("cover").checked ? cards().map((card) => card.querySelector("img").src) : [];
  box.hidden = !sources.length;
  // Only made again after a change, so that it stays where the user has scrolled to.
  const wanted = [getLanguage(), ...sources].join();
  if (wanted !== coverShown) {
    coverShown = wanted;
    box.replaceChildren(...sources.map((src, i) => {
      const option = $("cover-photo").content.firstElementChild.cloneNode(true);
      option.firstElementChild.setAttribute("aria-label", t("photoNumber", i + 1));
      option.lastElementChild.src = src;
      return option;
    }));
  }
  if (sources.length) box.children[coverIndex()].firstElementChild.checked = true;
}
$("cover-photos").addEventListener("input", ({ target }) => {
  coverCard = cards()[[...$("cover-photos").children].indexOf(target.parentElement)];
});

// ---- Captions and new photos ----

function pickPhrases(card) {
  openPhrases({
    number: cards().indexOf(card) + 1,
    text: wordsOf(card).value,
    language: reportLanguage(),
    own: phrases,
    onOwn: keepPhrases,
    onText(text) {
      wordsOf(card).value = text;
      if (card === selected) $("sheet-caption").value = text;
      growAll();
      changed();
    },
  });
  showBackButton();
}

function keepPhrases(own) {
  phrases = own;
  save();
}
$("phrases").addEventListener("close", showBackButton);

// While photos or captions are being added, no others can be, and no PDF can be made.
let adding = 0; // how many times at once
function hold(change) {
  adding += change;
  for (const el of [submit, $("picker"), $("camera"), $("select"), $("by-time")]) el.disabled = adding > 0;
}

// No other report can take the place of this one meanwhile, or the photos would end up there.
const stay = (staying) => { for (const id of ["open-drafts", "open-history"]) $(id).disabled = staying; };

// files can also have functions that fetch a file. use(photo, i) gets each photo that could be opened.
async function importPhotos(files, fromCamera, use) {
  let failed = 0;
  hold(1);
  stay(true);
  for (const [i, source] of files.entries()) {
    say("adding", i + 1, files.length);
    try {
      const file = typeof source === "function" ? await source() : source;
      const jpeg = await toJpeg(file);
      const locate = () => ($("stamp").checked ? currentPlace(tg) : null);
      use({ jpeg, ...(await readStamp(file, { fromCamera, locate })) }, i);
      changed();
    } catch (err) {
      console.error(err);
      failed++;
    }
  }
  hold(-1);
  stay(false);
  if (failed) sayError("badPhotos", failed);
  else clearStatus();
  return failed;
}

async function addPhotos(files, fromCamera = false) {
  const room = MAX_PHOTOS - cards().length;
  let first;
  const failed = await importPhotos(files.slice(0, room), fromCamera, (photo) => {
    const card = addCard(photo);
    first ??= card;
  });
  if (!failed && files.length > room) sayError("tooMany", MAX_PHOTOS);
  first?.scrollIntoView({ block: "center" });
}
for (const input of [$("picker"), $("camera")]) {
  input.addEventListener("change", () => {
    const files = [...input.files];
    input.value = ""; // so the same photo can be picked again
    addPhotos(files, input === $("camera"));
  });
}

// On a computer, photos can also be dropped on the form. One that is dropped on the row with the plan is the plan.
setUpFiles({
  isReady: () => !form.hidden && !form.inert && !adding && !isChoosing() && !document.querySelector("dialog[open]"),
  use: (files, place) => (place.closest("#plan-row") ? usePlanFile(files[0]) : addPhotos(files)),
});

// ---- Captions by AI ----

let describing = null; // the AbortController that stops the AI, while it writes
const withoutCaption = () => cards().filter((card) => !wordsOf(card).value.trim());

// Puts a caption where there is still none, unless the user is just writing one.
function fillIn(card, jpeg, text) {
  const boxes = card === selected && sheet.open ? [wordsOf(card), $("sheet-caption")] : [wordsOf(card)];
  if (!card.isConnected || card.photo.jpeg !== jpeg || boxes[0].value.trim() || boxes.includes(document.activeElement)) return false;
  for (const box of boxes) box.value = text;
  growAll();
  changed();
  return true;
}

async function describe(wanted = withoutCaption()) {
  const jpegs = wanted.map((card) => card.photo.jpeg);
  const written = new Map(); // the caption for each card that got one
  const stop = new AbortController();
  let [done, failed, problem] = [0, 0, null];
  const sayHowFar = () => say("describing", Math.min(done + 1, wanted.length), wanted.length);
  describing = stop;
  hold(1);
  refresh();
  sayHowFar();
  try {
    await describeAll(jpegs, {
      language: reportLanguage(), signal: stop.signal,
      onStart: (i) => wanted[i].classList.add("writing"),
      onDone(i, text) {
        wanted[i].classList.remove("writing");
        done++;
        if (!text) failed++;
        else if (fillIn(wanted[i], jpegs[i], text)) written.set(wanted[i], text);
        sayHowFar();
      },
    });
  } catch (err) {
    if (!stop.signal.aborted) problem = err; // else the user stopped it
  }
  stop.abort(); // the photos that are still on their way, after a problem
  if (describing === stop) describing = null;
  hold(-1);
  for (const card of wanted) card.classList.remove("writing");
  refresh();

  if (problem?.status === 403) return refused();
  const left = [...written].filter(([card]) => card.isConnected);
  if (problem) {
    console.error(problem);
    sayError({ 401: "error401", 429: "aiUsedUp" }[problem.status] ?? (navigator.onLine ? "didNotWork" : "offline"));
  } else if (failed) sayError("notDescribed", failed);
  else if (left.length) say("described");
  else clearStatus();
  if (!left.length) return;
  offerUndo(() => {
    for (const [card, text] of left) if (wordsOf(card).value === text) wordsOf(card).value = "";
    growAll();
    changed();
  });
}

$("describe").addEventListener("click", () => {
  document.activeElement.blur(); // closes the keyboard, and lets the AI write in that box too
  if (describing) describing.abort();
  else describe();
});

// ---- Several photos at once ----

setUpSeveral(showBackButton);

// Remembers the list as it is now. What this returns brings it back.
function remember() {
  const rows = [...list.children].map((row) => ({ row, words: wordsOf(row).value }));
  return () => {
    list.replaceChildren(...rows.map(({ row }) => row));
    for (const { row, words } of rows) wordsOf(row).value = words;
    translate(list); // the language may have changed since
    growAll();
    changed();
  };
}

// Takes photos out of the list or moves them. A heading that has no photos any more goes too.
function rearrange(change) {
  const headings = [...list.children].filter((row) => !row.photo && under(row).length);
  glide([...list.children], () => {
    change();
    for (const row of headings) if (!under(row).length) row.remove();
  });
  changed();
}

$("several-caption").addEventListener("click", () => {
  const wanted = chosen();
  const before = wanted.map((card) => wordsOf(card).value);
  const isSame = before.every((text) => text === before[0]);
  const start = isSame ? before[0] : "";
  const undo = remember();
  openPhrases({
    ...(wanted.length > 1 ? { count: wanted.length } : { number: cards().indexOf(wanted[0]) + 1 }),
    differ: !isSame, text: start, language: reportLanguage(), own: phrases, onOwn: keepPhrases,
    onText(text) {
      for (const [i, card] of wanted.entries()) wordsOf(card).value = text === start ? before[i] : text;
      growAll();
      changed();
    },
    onClose() {
      if (wanted.every((card, i) => wordsOf(card).value === before[i])) return;
      choosePhotos(false);
      say("captioned", wanted.length);
      offerUndo(undo);
    },
  });
  showBackButton();
});

// The photos go below the others with that heading, or with a new heading to the end of the list. They stay in their
// order.
$("several-heading").addEventListener("click", () => {
  const wanted = chosen();
  const headings = [...list.children].filter((row) => !row.photo && wordsOf(row).value.trim());
  askHeading(headings.map((row) => ({ row, text: wordsOf(row).value.trim() })), ({ row = makeHeading(""), text }) => {
    const undo = remember();
    choosePhotos(false);
    const inside = under(row);
    const moving = wanted.filter((card) => !inside.includes(card));
    rearrange(() => {
      if (!row.isConnected) list.append(row);
      (inside.at(-1) ?? row).after(...moving);
      wordsOf(row).value = text;
    });
    growAll();
    row.scrollIntoView({ block: "center" });
    say("underHeading", wanted.length, short(text));
    offerUndo(undo);
  });
  showBackButton();
});
$("under").addEventListener("close", showBackButton);
$("week").addEventListener("close", showBackButton);

$("several-turn").addEventListener("click", async () => {
  const wanted = chosen();
  let failed = 0;
  form.inert = true;
  stay(true);
  for (const [i, card] of wanted.entries()) {
    setText($("several-status"), "turning", i + 1, wanted.length);
    try {
      setPhoto(card, await turned(card.photo));
    } catch (err) {
      console.error(err);
      failed++;
    }
  }
  form.inert = false;
  stay(false);
  changed();
  if (failed) {
    choosePhotos(false);
    sayError("badPhotos", failed);
  } else if (isChoosing()) setText($("several-status"), "severalCount", wanted.length); // for another turn
});

$("several-remove").addEventListener("click", () => {
  const wanted = chosen();
  const undo = remember();
  choosePhotos(false);
  rearrange(() => {
    for (const card of wanted) card.remove();
  });
  say("removedSeveral", wanted.length);
  offerUndo(undo);
});

// ---- In the order of time ----

// The list with the photos in the order in which they were taken, for each heading on its own
function rowsByTime() {
  const groups = [[]];
  for (const row of list.children) {
    if (!row.photo) groups.push([row], []); // a heading stays where it is
    else groups.at(-1).push(row);
  }
  return groups.flatMap((rows) => (rows[0]?.photo ? byTime(rows) : rows));
}

$("by-time").addEventListener("click", () => {
  const undo = remember();
  glide([...list.children], () => list.append(...rowsByTime()));
  changed();
  say("sorted", cards().filter(({ photo }) => !photo.taken).length);
  offerUndo(undo);
});

// ---- One photo, large ----

function openSheet(card) {
  selected = card;
  setText($("sheet-title"), "photoNumber", cards().indexOf(card) + 1);
  $("preview").src = card.querySelector("img").src;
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
  await importPhotos(files, false, (photo) => setPhoto(card, { ...photo, spot: card.photo.spot }));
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
$("return").addEventListener("close", showBackButton);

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
  if ($("return").open) return () => $("return").close();
  if ($("draw").open) return () => $("draw").close();
  if ($("crop").open) return () => $("crop").close();
  if ($("plan").open) return () => $("plan").close();
  if ($("phrases").open) return () => $("phrases").close();
  if ($("team").open) return () => $("team").close();
  if ($("under").open) return () => $("under").close();
  if ($("line-names").open) return () => $("line-names").close();
  if ($("week").open) return () => $("week").close();
  if (sheet.open) return () => sheet.close();
  if (!form.hidden && isChoosing() && !form.inert) return () => choosePhotos(false);
  if (!$("history").hidden && isPicking()) return () => pick(false);
  if (!$("history").hidden || !$("members").hidden) return leavePage;
  if (!$("projects").hidden || (!$("drafts").hidden && !$("drafts").inert)) return () => show(form);
  if (!check.hidden && !check.inert) return leaveCheck;
  return null;
}

function showBackButton() {
  if (topLayer()) tg?.BackButton?.show();
  else tg?.BackButton?.hide();
}

// A computer's keys: Escape goes back too, and the arrows show the other photos in the sheet.
addEventListener("keydown", (event) => {
  if (event.target.matches("input:not([type=checkbox]), textarea")) return;
  const open = [...document.querySelectorAll("dialog[open]")];
  if (event.key === "Escape" && !open.length) topLayer()?.(); // a dialog closes by itself
  const steps = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (steps && open.length === 1 && sheet.open && neighbour(steps)) openSheet(neighbour(steps));
});

// ---- Several unfinished reports ----

// The report on the screen, as the list of unfinished ones shows it
async function entryNow() {
  const [first] = cards();
  return {
    id: reportId, title: fields.title.value.trim(), project: fields.project.value.trim(), date: fields.date.value,
    photos: cards().length, picture: first && (await toThumb(first.photo.jpeg)), passed,
  };
}

// Another report takes the place of the one on the screen, which is kept with the unfinished ones. Resolves to false
// if the phone cannot do that and the user does not want to lose it, and else to whether there was one to keep.
async function makeRoom() {
  if (sent || !started()) return "nothing";
  if (await keepOther(await entryNow(), draftNow())) return "kept";
  return (await confirmed("confirmReplace")) && "lost";
}

async function openOther(id) {
  const draft = await loadOther(id);
  if (!draft) return setText($("drafts-status"), "didNotWork");
  if (!(await makeRoom())) return;
  setLanguage(draft.language);
  fillForm(withOwn(draft));
  if (directory) checkGroups();
  if (await save()) await dropOther(id);
  show(form);
}

setUpDrafts({
  confirmed: (...question) => confirmed(...question),
  refused: () => refused(),
  onLayer: () => showBackButton(),
  passOn,
  current: async () => (sent || !started() ? null : entryNow()),
  open: (id) => (id ? openOther(id) : show(form)),
});
$("open-drafts").addEventListener("click", () => {
  show($("drafts"));
  loadDrafts(reportId);
});
$("new-draft").addEventListener("click", async () => {
  if (!(await makeRoom())) return;
  await startOver();
  show(form);
});
$("drafts-back").addEventListener("click", () => show(form));

// ---- On another device ----

// Sends an unfinished report to the user's chat, and keeps it here as well. Without an id it is the one on the screen.
async function passOn(id, onProgress) {
  const draft = id ? await loadOther(id) : draftNow();
  if (!draft) throw new Error("the report is not there");
  // Always later than the version that it came from
  const news = { passed: Math.max(Date.now() + ahead, (draft.passed ?? 0) + 1), edited: false };
  const send = () => sendDraft({ ...draft, ...news, waiting: null }, onProgress);
  if (id) {
    await send();
    return changeOther(id, news);
  }
  const before = edited;
  edited = false; // the AI can still write captions meanwhile
  try {
    await send();
  } catch (err) {
    edited ||= before;
    throw err;
  }
  passed = news.passed;
  await save();
}

// Opened with the button below an unfinished report in the chat: goes on with it here.
async function goOnHere(file, key) {
  await fetching(() => fetchDraft(file, key), takeOver);
}

// The report can be on this device too. The newer one of both counts, and if both have changed, the user decides.
async function takeOver(draft) {
  const isOpen = draft.reportId === reportId && (sent || started());
  const here = isOpen ? draftNow() : await loadOther(draft.reportId);
  const isNewer = !(here?.passed >= draft.passed);
  if (here && !(isNewer && ((here.passed && !here.edited) || (await confirmed("useFromChat"))))) {
    if (!isOpen) await openOther(draft.reportId);
    else if (sent) showSent();
    return;
  }
  const room = isOpen ? "nothing" : await makeRoom();
  if (!room) return;
  setLanguage(draft.language);
  fillForm({ ...withOwn(draft), phrases: phrases.length ? phrases : draft.phrases });
  if (directory) checkGroups();
  if (await save()) await dropOther(draft.reportId);
  show(form);
  if (!$("status").textContent) say(room === "kept" ? "otherKept" : "fromChatOn");
}

// ---- Sent reports ----

function openHistory() {
  show($("history"));
  loadHistory();
}

const leavePage = () => show(sent ? $("done") : form);

const confirmed = (key, ...args) => new Promise((resolve) => tg.showConfirm(t(key, ...args), resolve));

// Goes on with a sent report if it has changes that were not sent yet. Resolves to whether it has any. It has none if it
// was finished and sent on another device, at sentAt.
async function goOn(id, sentAt) {
  const isOld = (draft) => draft.passed && !draft.edited && sentAt > draft.passed;
  const isOpen = id === reportId && !sent && started() && !isOld({ passed, edited });
  const kept = !isOpen && (await othersThan(reportId)).some((other) => other.id === id) && (await loadOther(id));
  const isKept = Boolean(kept) && !isOld(kept);
  if (isKept) await openOther(id);
  if (isOpen || isKept) show(form);
  return isOpen || isKept;
}

// Fills the form from a sent report, either to correct it or as the start of a new one. message says what to do next.
async function openReport(report, asNew, message) {
  if (!asNew && (await goOn(report.id, report.sentAt))) {
    returned = report.returned ?? null;
    refresh();
    await save();
    return;
  }
  const room = !asNew && report.id === reportId ? "nothing" : await makeRoom();
  if (!room) return;
  await startOver();
  const usual = draftNow();
  takePlan(report.plan, report.project);
  fields.title.value = report.title;
  fields.project.value = report.project ?? "";
  fields.location.value = report.location ?? "";
  fields.summary.value = report.overview ?? "";
  fields.checker.value = report.checker ?? "";
  $("stamp").checked = report.stamp ?? true;
  $("sign").checked = report.sign ?? false;
  asked = report.asked ?? null;
  isJoined = report.joined ?? false;
  showChecker();
  choose("paper", report.paper ?? "landscape");
  choose("per-page", report.perPage ?? "6");
  fillList(report.photos, report.headings);
  setCover(report.cover);
  if (!asNew) {
    reportId = report.id;
    numberFixed = true;
    fields.number.value = report.number;
    fields.date.value = report.date;
    fields.author.value = report.author;
    fillLines(report.lines ?? []);
    groups = groupsWith(report.groups);
    showGroups();
    returned = report.returned ?? null;
    copy = report.copy ? { ...report.copy, usual } : null;
    if (copy && report.logos) {
      logos = report.logos;
      showLogos();
    }
  }
  suggestNumber();
  changed();
  if ((await save()) && !asNew) await dropOther(report.id); // an older version of it
  show(form);
  if (message) say(...[message].flat());
  else if (room === "kept") say("otherKept");
}

// Opens a report that was sent back, from the button in the chat.
async function correct(id) {
  if (id === reportId && !sent && !passed) return; // it is on the screen already
  await fetching(() => fetchReport("history", id), (report) => openReport(report, false));
}

// Opens a report that the server has. Nothing can be changed until it is there.
async function fetching(load, open) {
  form.inert = true;
  say("loading");
  let problem;
  try {
    const report = await load();
    clearStatus();
    await open(report);
  } catch (err) {
    console.error(err);
    problem = err;
  }
  form.inert = false;
  if (problem?.status === 403) refused();
  else if (problem) sayError("didNotWork");
}

const refused = () => show($("private"));
setUpHistory({
  open: openReport, makeEnglish, confirmed, refused, onLayer: () => showBackButton(), maxPhotos: MAX_PHOTOS,
  tookBack(id, message) {
    if (id === reportId) setText($("sent-note"), message);
  },
});
$("open-history").addEventListener("click", openHistory);
$("done-history").addEventListener("click", openHistory);
$("history-back").addEventListener("click", leavePage);

// ---- English copy ----

// Translates a sent report with AI and opens the copy, which has the same number. It goes to nobody else until the
// user ticks a group. A copy that is not sent yet is opened again instead. onStep(i, n) says how far the AI is.
async function makeEnglish(id, load, onStep) {
  const copyId = `${id}-en-${tg.initDataUnsafe.user.id}`;
  if (await goOn(copyId)) return;
  const original = await load();
  const { report, missed } = await toEnglish(original, await loadNames(), onStep);
  const { project, location, author, checker } = original;
  await openReport({
    ...report, id: copyId, copy: { of: id, names: { project, location, author, checker } }, groups: [], asked: undefined, returned: undefined,
  }, false);
  if (missed) sayError("notTranslated", missed);
}

// The names in a copy are used again in the next one, as the user wrote them.
async function keepNames() {
  const names = new Map(await loadNames());
  for (const [field, khmer] of Object.entries(copy.names)) {
    const english = fields[field].value.trim();
    if (isKhmer(khmer) && english && !isKhmer(english)) names.set(khmer, english);
  }
  await saveNames([...names]);
}

$("english").addEventListener("click", async () => {
  const [page, button] = [$("done"), $("english")];
  page.inert = true;
  setText(button, "loading");
  try {
    await makeEnglish(reportId, async () => reportNow(), (i, n) => setText(button, "translating", i, n));
  } catch (err) {
    console.error(err);
    if (err.status === 403) refused();
    else tg.showAlert(t({ 401: "error401", 429: "aiUsedUp" }[err.status] ?? "didNotWork"));
  }
  page.inert = false;
  setText(button, "englishCopy");
});

// ---- Saved projects ----

function useProject(project) {
  takePlan(project.plan, project.name);
  fields.project.value = project.name;
  fields.location.value = project.location;
  projectLines = new Map([...(projectLines ?? []), [projectKey(project.name), project.lines]]);
  groups = groupsWith(project.groups);
  showGroups();
  suggestNumber();
  setLogos(project.logos);
}

setUpProjects({
  confirmed, refused,
  current: () => ({
    name: fields.project.value.trim(), location: fields.location.value.trim(), groups: groups.map(({ id }) => id), logos, plan,
  }),
  use(project) {
    useProject(project);
    show(form);
    say("projectUsed");
  },
  onChange(projects) {
    savedProjects = projects;
    projectLines = new Map(projects.map(({ name, lines }) => [projectKey(name), lines]));
    showOwnLines();
  },
  onLayer: () => showBackButton(),
});
$("line-names").addEventListener("close", showBackButton);
$("open-projects").addEventListener("click", () => {
  show($("projects"));
  loadProjects();
});
$("projects-back").addEventListener("click", () => show(form));

// The names of the saved projects below the box, while it is used. A tap fills in the whole project. Without a connection
// it is only the name, which counts most: it says which reports belong together.
setUpNames(fields.project, $("names"), {
  saved: () => (copy ? [] : savedProjects), // a copy has names in English
  async use({ id, name }, before) {
    fields.project.value = name;
    growAll();
    suggestNumber();
    changed();
    form.inert = true;
    say("loading");
    const late = new AbortController();
    const timer = setTimeout(() => late.abort(), PATIENCE * 1000);
    let project;
    try {
      project = await openProject(id, { signal: late.signal });
    } catch (err) {
      console.warn("project not opened", err);
      if (err.status === 403) refused();
    }
    clearTimeout(timer);
    form.inert = false;
    if (!project) return sayError("onlyName");
    fields.project.value = before; // so that a plan stays if it is the same project as before
    useProject(project);
    growAll();
    changed();
    say("projectUsed");
  },
});

// ---- Photos from the chat ----

// Whether to add them to the report on the screen, instead of starting another one
const addToThis = () => new Promise((resolve) => {
  const question = t("addToThis", [...(fields.title.value.trim() || t("noTitle"))].slice(0, 60).join("")); // Telegram shows 256 letters
  if (!tg.showPopup) return tg.showConfirm(question, resolve);
  tg.showPopup({ message: question, buttons: [{ id: "add", type: "default", text: t("addToIt") }, { id: "new", type: "default", text: t("another") }] }, (id) => resolve(id === "add"));
});

// Opened with a button under photos that were sent to the bot: makes a report with them, for the project of the button.
// That is 0 for a project that is not among the saved ones, and undefined if there are none.
async function fromChat(projectId) {
  let problem;
  form.inert = true;
  say("loading");
  try {
    const [{ photos, title }, project] = await Promise.all([
      api("inbox", { project: projectId }).then((res) => res.json()),
      projectId ? openProject(projectId).catch((err) => console.warn("project not opened", err)) : null, // it can be gone meanwhile
    ]);
    clearStatus();
    if (!photos.length) {
      if (!started()) say("noneWaiting");
      return;
    }
    const isSame = projectId === undefined || fields.project.value.trim().toLowerCase() === project?.name.toLowerCase();
    if (sent || !started() || !isSame || !(await addToThis())) {
      if (!(await makeRoom())) return;
      await startOver();
      if (project) useProject(project);
      else if (projectId === 0) {
        takePlan(null, "");
        fields.project.value = fields.location.value = "";
      }
      suggestNumber();
      fields.title.value = title || t("heading");
      changed();
      show(form);
    }
    form.inert = false;
    await takePhotos(photos);
  } catch (err) {
    console.error(err);
    problem = err;
  } finally {
    form.inert = false;
  }
  if (problem?.status === 403) refused();
  else if (problem) sayError(navigator.onLine ? "didNotWork" : "offline");
}

async function takePhotos(photos) {
  const wanted = photos.slice(0, MAX_PHOTOS - cards().length); // the bot asks again about the rest
  if (!wanted.length) return sayError("tooMany", MAX_PHOTOS);
  const added = new Map(); // the id of each photo that is in the report now, and its card
  const failed = await importPhotos(
    wanted.map(({ id }) => async () => (await api("inbox/photo", { id })).blob()), false,
    (photo, i) => added.set(wanted[i].id, addCard({ ...photo, caption: wanted[i].caption.slice(0, 500) })),
  );
  // Only once the phone has them, the bot forgets them.
  if (added.size && (await save())) await api("inbox/done", { ids: [...added.keys()] }).catch((err) => console.warn("photos not ticked off", err));
  const untitled = [...added.values()].filter((card) => !wordsOf(card).value.trim());
  if (failed) return;
  if (untitled.length) describe(untitled);
  else say("fromChat");
}

// ---- The team, and its members ----

setUpTeam({
  refused,
  choose(person) {
    if (person) fields.checker.value = person.name;
    setAsked(person);
    changed();
  },
});

setUpMembers({ confirmed, refused, botName: () => directory.bot });
$("open-members").addEventListener("click", () => {
  show($("members"));
  loadMembers();
});
$("members-back").addEventListener("click", leavePage);

// ---- Report ----

// An English copy stays English, whatever the app speaks.
const reportLanguage = () => (copy ? "en" : getLanguage());

// Everything that is in the PDF
function reportNow() {
  const { summary, ...values } = Object.fromEntries(Object.entries(fields).map(([name, el]) => [name, el.value.trim()]));
  const [author, checker] = Object.keys(ROLES).map(signatureOf);
  return {
    language: reportLanguage(), ...values, overview: summary, sign: $("sign").checked, stamp: $("stamp").checked,
    lines: withWords(linesNow()), paper: choice("paper"), perPage: choice("per-page"), suffix: $("suffix").value.trim(), logos, photos: cards().map(photoOf), headings: headingsNow(), cover: coverIndex(),
    plan: placed().length ? plan : undefined, // else it would say nothing
    // The author signs every report anew by making it.
    signatures: {
      author: author && { strokes: author.strokes, at: localTime(new Date()) }, checker: checker && { strokes: checker.strokes, at: checker.at },
    },
  };
}

// With other paper, another number of photos can make better use of it.
$("paper").addEventListener("input", () => choose("per-page", String(nextChoice(choice("paper"), Number(choice("per-page"))))));
form.addEventListener("input", changed);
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
  if (!fields.title.value.trim()) {
    markInvalid(fields.title.parentElement, "needTitle");
    fields.title.focus({ preventScroll: true });
    return;
  }
  if (!cards().length) {
    markInvalid($("add"), "needPhoto");
    return;
  }
  await create(crypto.randomUUID());
});

// Makes the PDF and shows it. The server knows it by its key.
async function create(key) {
  form.inert = true; // no edits while the PDF is being made
  form.classList.add("sending");
  setText(submit, "creating");
  clearStatus();
  try {
    openCheck(await makeReport(key));
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    sayError(navigator.onLine ? "notMade" : "offline");
  }
  form.inert = false;
  form.classList.remove("sending");
  setText(submit, "create");
}

async function makeReport(key) {
  const report = reportNow();
  const { pdf, pages } = await makePdf(report);
  const { title, project, number, date, author, suffix, language, signatures: { author: signature }, sign, stamp } = report;
  const person = asking();
  const { location, checker, overview, lines, paper, perPage, headings, cover } = report;
  const info = {
    key, id: reportId, passed: passed ?? undefined, number, title, date, author, project, suffix, groups: groups.map(({ id }) => id),
    // What the history needs to open this report again; the photos are in the PDF.
    // The summary is saved as overview, because older reports have another kind of summary.
    details: {
      location, overview, lines: lines.length ? lines : undefined, checker, sign, stamp, paper, perPage, headings, cover, asked: person ?? undefined, logos: logos.length, plan: report.plan ? true : undefined,
      copy: copy ? { of: copy.of, names: copy.names } : undefined, joined: isJoined || undefined,
      photos: report.photos.map(({ caption, taken, place, marks = [], spot }) => {
        const words = { caption, marks: marks.map(({ jpeg, ...mark }) => mark), spot };
        return stamp ? { ...words, taken, place } : words;
      }),
    },
    // What the person who checks it needs as well, to make the same PDF with their signature
    check: person ? { who: person.id, data: { language, author, logos: logos.length, signature: signature?.strokes, at: signature?.at } } : undefined,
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
  showPages($("sheets"), pages).catch((err) => {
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
  sending?.stop();
  const { scrolled } = made;
  made = null;
  dropPages();
  suggestNumber(); // the numbers may have arrived meanwhile
  show(form);
  scrollTo(0, scrolled);
}
$("check-back").addEventListener("click", leaveCheck);

// While a try goes on, the page only shows how far it is. Without a connection it can be used, and left.
function setBusy(isBusy, label) {
  check.inert = isBusy;
  check.classList.toggle("sending", isBusy);
  setText($("send"), label);
  showBackButton();
}

// Sends the report on the check page, and resolves to whether it was sent. isAgain says that it may have arrived when the
// app was open before.
async function send(isAgain = false) {
  const { info, pdf } = made;
  const stop = new AbortController();
  sending = { stop: () => stop.abort() };
  numberFixed = true; // the server may reserve it even if sending then fails
  setBusy(true, "sending");
  clearStatus();
  waiting = { key: info.key, opened: waiting?.opened ?? 0 };
  const isKept = await save();
  let isSent = false;
  let isOlder = false;
  try {
    const result = await sendPdf("report", info, pdf, {
      isAgain, signal: stop.signal,
      onTry() {
        sending.tryNow = undefined;
        setBusy(true, "sending");
      },
      onProgress(percent) {
        clearStatus();
        showProgress($("send"))(percent);
      },
      onWait(tryNow) {
        sending.tryNow = tryNow;
        say(isKept ? "goesLater" : "goesLaterHere");
        setBusy(false, "tryAgain");
      },
    });
    tg.HapticFeedback?.notificationOccurred("success");
    isSent = true;
    sent = true;
    waiting = null;
    returned = null;
    if (passed) [passed, edited] = [result.at, false];
    showReturned();
    if (copy) await keepNames();
    else lastNumbers.set(scope(), result.last);
    await save(); // kept, so that a mistake can still be corrected
    made = null;
    showFirstPage();
    showSent(result);
    if (sharing()) shareSent();
  } catch (err) {
    if (err.status !== 401) waiting = null; // with a new login it goes out when the app is opened again
    if (stop.signal.aborted) say("notSent");
    else if (err.status === 412) isOlder = true;
    else {
      console.error(err);
      tg.HapticFeedback?.notificationOccurred("error");
      explainNotSent(err, info.number);
    }
    save();
  }
  sending = null;
  setBusy(false, "send");
  if (!isOlder) return isSent;
  // It was finished on another device, or signed, after this version of it.
  if (!(await confirmed("newerSent"))) {
    say("notSent");
    return false;
  }
  passed = null;
  info.passed = undefined;
  return send();
}
$("send").addEventListener("click", () => (sending ? sending.tryNow?.() : send()));

// Sends a report that was on its way when the app was closed. If that did not help a few times, something else may be
// wrong, and the user has to look at it. Resolves to whether it was sent.
async function goOnSending({ key, opened }) {
  waiting = opened < MOST_OPENED ? { key, opened: opened + 1 } : null;
  await save();
  if (waiting) await create(key);
  if (waiting && made) return send(true);
  if (!waiting) say("notSent");
  waiting = null;
  save();
  return false;
}

function explainNotSent({ status, message }, number) {
  if (status === 403) {
    made = null;
    dropPages();
    show($("private"));
    return;
  }
  // These need a change in the report. After anything else, sending can simply be tried again.
  if ([409, 410, 413, 424].includes(status)) leaveCheck();
  if (status === 409) {
    const { last } = JSON.parse(message);
    lastNumbers.set(scope(), last);
    fields.number.value = nextNumber(last);
    showFolds();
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
  const button = pageButton(t("showReport"));
  button.addEventListener("click", showCheck);
  const add = () => {
    button.firstElementChild.src = drawn.src;
    $("first-page").replaceChildren(button);
  };
  if (drawn.src) add();
  else drawn.addEventListener("load", add, { once: true });
}

// Right after sending, the next step is the chat, and failed has the ids of the groups that did not get the report.
// It replaces an earlier version, if there is one. When the app is opened again later, it is usually a new report.
function showSent({ failed, replaces } = {}) {
  const person = asking();
  const posted = failed ? groups.filter(({ id }) => !failed.includes(id)) : [];
  if (failed && person) setText($("sent-note"), "askedNote", person.name, namesOf(groups));
  else setText($("sent-note"), posted.length ? "sentGroups" : "sentNote", namesOf(posted));
  if (replaces) $("sent-note").append(` ${t("replaces")}`);
  if (failed?.length) $("sent-note").append(` ${t("notPosted", namesOf(groups.filter((g) => !posted.includes(g))))}`);
  $("share").hidden = !canShare() || Boolean(person);
  $("english").hidden = Boolean(person || copy) || !hasKhmer(reportNow());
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
  refresh();
  showFileName();
  growAll();
});
for (const button of document.querySelectorAll(".leave")) button.addEventListener("click", () => tg.close());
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
  setUpFolds([$("facts"), $("more")]);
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
  setUpFullScreen();
  tg.onEvent("themeChanged", applyTheme);
  tg.onEvent("shareMessageFailed", ({ error }) => {
    if (error !== "USER_DECLINED") tg.showAlert(t("notShared")); // else the user just closed the list
  });

  $("my-id").textContent = user ? `ID ${user.id}` : "";
  const draft = await loadDraft();
  setLanguage(["en", "km"].includes(draft?.language) ? draft.language : usual);
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  // Opened with the button under a report to sign, under one that was sent back, under photos in the chat, under the
  // list of new reports, or under an unfinished report from another device
  const [toCheck, toCorrect, withPhotos, project, history, file, key] = ["check", "edit", "photos", "project", "history", "continue", "key"].map((name) => new URLSearchParams(location.search).get(name));
  if (toCheck) {
    const own = draft?.signatures?.author;
    openRequest(toCheck, user, own?.words === name ? own.strokes : undefined, { show, refused, onLayer: showBackButton });
    return;
  }
  fillForm(draft, name);
  const isAsked = Boolean(toCorrect || withPhotos || history || file);
  if (sent && !isAsked) showSent();
  else show(form);
  if (draft?.waiting) {
    if (!(await goOnSending(draft.waiting))) return loadDirectory(); // first of all, the user has to see that
    if (isAsked) show(form);
  }
  await loadDirectory(); // it has the groups that a report can go to
  for (const style of ["regular", "bold"]) fontFile(style).catch((err) => console.warn("font not loaded", err)); // for later, without a connection
  if (form.hidden) return;
  if (toCorrect) correct(toCorrect);
  if (withPhotos) fromChat(project ? Number(project) : undefined);
  if (history) openHistory();
  if (file) goOnHere(file, key);
}

// Shows a report that was kept on this phone, or without one an empty form for the user with this name.
function fillForm(draft, name) {
  clearList();
  choose("languages", getLanguage());
  choose("paper", draft?.paper);
  choose("per-page", draft?.perPage);
  $("suffix").value = draft?.suffix ?? "";
  phrases = draft?.phrases ?? [];
  fields.title.value = draft?.title ?? "";
  fields.project.value = draft?.project ?? "";
  fields.location.value = draft?.location ?? "";
  fields.author.value = draft?.author ?? name;
  fields.summary.value = draft?.summary ?? "";
  fields.checker.value = draft?.checker ?? "";
  fillLines(draft?.lines ?? []);
  const inProgress = draft?.title || draft?.summary || draft?.photos.length || withWords(draft?.lines).length;
  fields.date.value = (inProgress && draft.date) || today();
  fields.number.value = draft?.number ?? "";
  reportId = draft?.reportId ?? reportId;
  numberFixed = draft?.numberFixed ?? false;
  signatures = draft?.signatures ?? {};
  asked = draft?.asked ?? null;
  returned = draft?.returned ?? null;
  copy = draft?.copy ?? null;
  passed = draft?.passed ?? null;
  edited = draft?.edited ?? false;
  isJoined = draft?.isJoined ?? false;
  logos = draft?.logos ?? [draft?.logo].filter(Boolean); // older drafts had one
  setPlan(draft?.plan);
  groups = draft?.groups ?? [draft?.group].filter(Boolean); // older drafts had one
  $("other").checked = draft?.other ?? false;
  $("stamp").checked = draft?.stamp ?? true;
  $("sign").checked = draft?.sign ?? false;
  showChecker();
  showLogos();
  showGroups();
  if (draft) fillList(draft.photos, draft.headings);
  setCover(draft?.cover);
  sent = Boolean(draft?.sent);
  showFileName();
  refresh();
}
start();
