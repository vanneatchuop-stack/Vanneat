import { createPdf } from "./pdf.js";
import { rasterText } from "./raster.js";
import { loadDraft, saveDraft } from "./draft.js";
import { api, sendReport } from "./api.js";
import { openDrawing } from "./draw.js";
import { loadHistory, setUpHistory } from "./history.js";
import { showMarks } from "./marks.js";
import { loadMembers, setUpMembers } from "./members.js";
import { currentPlace, formatPlace, formatTaken, readStamp, toJpeg, toLogo } from "./photo.js";
import { makeSortable } from "./reorder.js";
import { getLanguage, hasText, setLanguage, setText, t, translate } from "./i18n.js";

const MAX_PHOTOS = 20;
const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const form = $("form");
const list = $("photos");
const submit = $("submit");
const sheet = $("sheet");
const bar = document.querySelector(".bar");
const fields = { title: $("title"), number: $("number"), date: $("date"), location: $("location"), author: $("author") };

let selected = null; // the photo card open in the sheet
let removed = null; // { card, index } of the photo that Undo brings back
let sent = false; // the report has not changed since it was last sent
let reportId = crypto.randomUUID(); // lets a corrected report keep its number
let numberFixed = false; // the number was typed in or used for sending, so do not suggest another
let logo = null; // PNG
let group = null; // { id, title } of the group that also gets the report
let directory = null; // { bot, owner, last, groups: [{ id, title, last }] }, once the server has answered

// ---- Messages ----

function say(key, ...args) {
  setText($("status"), key, ...args);
  $("status").classList.remove("error");
  $("undo").hidden = true;
}

function sayError(key, ...args) {
  say(key, ...args);
  $("status").classList.add("error");
}

function clearStatus() {
  $("status").replaceChildren();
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
  for (const el of [form, $("done"), $("history"), $("members"), $("outside"), $("private")]) el.hidden = el !== screen;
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
const captionBox = (card) => card.querySelector("textarea");

const photoOf = (card) => ({ ...card.photo, caption: captionBox(card).value });

async function save() {
  clearTimeout(saveTimer);
  const saved = await saveDraft({
    language: getLanguage(),
    sent, reportId, numberFixed, logo, group,
    stamp: $("stamp").checked,
    paper: choice("paper"),
    ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])),
    photos: [...list.children].map(photoOf),
  });
  $("saved").hidden = !saved || $("restart").hidden;
}

function refresh() {
  const count = list.children.length;
  $("count").textContent = count ? `${count} / ${MAX_PHOTOS}` : "";
  $("hint").hidden = count > 0;
  $("add").hidden = count >= MAX_PHOTOS;
  $("restart").hidden = !count && !fields.title.value;
  if ($("restart").hidden) $("saved").hidden = true;
}

function changed() {
  sent = false;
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

// Location, author, paper, logo, group and language usually stay the same from one report to the next.
function startOver() {
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
  fields.title.value = "";
  fields.date.value = today();
  reportId = crypto.randomUUID();
  numberFixed = false;
  suggestNumber();
  changed();
  return save();
}

// ---- Groups and report numbers ----

async function loadDirectory() {
  try {
    directory = await (await api("setup")).json();
  } catch (err) {
    if (err.status === 403) show($("private"));
    console.warn("groups not loaded", err); // the app still works without them
    return;
  }
  if (group && !directory.groups.some((g) => g.id === group.id)) {
    const { title } = group;
    group = null;
    sayError("groupGone", title);
    save();
  }
  showGroups();
  suggestNumber();
}

function showGroups() {
  const groups = directory?.groups ?? (group ? [group] : []);
  $("group").replaceChildren(
    new Option(t("onlyMe").join(" / "), ""),
    ...groups.map((g) => new Option(g.title, g.id)),
  );
  $("group").value = group?.id ?? "";
  // Only the owner can connect a group or choose who may use the bot.
  $("add-group").hidden = $("open-members").hidden = !directory?.owner;
}

// "BKK51-009" is followed by "BKK51-010".
const nextNumber = (last) =>
  last ? last.replace(/\d+(?=\D*$)/, (n) => String(Number(n) + 1).padStart(n.length, "0")) : "001";

// Numbers run on per group, or per person for reports that go to nobody else.
const counter = () => (group ? directory?.groups.find((g) => g.id === group.id) : directory);

function suggestNumber() {
  if (!numberFixed && counter()) fields.number.value = nextNumber(counter().last);
}

fields.number.addEventListener("input", () => { numberFixed = true; });
$("group").addEventListener("change", (event) => {
  group = directory?.groups.find((g) => g.id === event.target.value) ?? null;
  suggestNumber();
  changed();
});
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
  // Leave the report alone if it was sent, or the location was typed, in the meantime.
  if (form.inert || sent || fields.location.value !== before) return;
  if (!place) return sayError("noLocation");
  fields.location.value = name || formatPlace(place);
  changed();
  say(name ? "located" : "locatedPoint", name);
});

// ---- Logo ----

function showLogo() {
  if ($("logo").src) URL.revokeObjectURL($("logo").src);
  if (logo) $("logo").src = URL.createObjectURL(new Blob([logo], { type: "image/png" }));
  else $("logo").removeAttribute("src");
  $("logo").hidden = $("logo-remove").hidden = !logo;
}

$("logo-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    logo = await toLogo(file);
    showLogo();
    changed();
  } catch (err) {
    console.error(err);
    sayError("badPhotos", 1);
  }
});
$("logo-remove").addEventListener("click", () => {
  logo = null;
  showLogo();
  changed();
});

// ---- Photos ----

// photo: { jpeg, taken, place, marks }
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

function addCard({ caption = "", ...photo }) {
  const card = $("card").content.firstElementChild.cloneNode(true);
  translate(card);
  setPhoto(card, photo);
  captionBox(card).value = caption;
  card.querySelector("img").addEventListener("load", ({ target }) => {
    card.photo.width = target.naturalWidth;
    card.photo.height = target.naturalHeight;
    refreshMarks(card);
  });
  card.querySelector(".thumb").addEventListener("click", () => openSheet(card));
  makeSortable(card, card.querySelector(".handle"), {
    bottomBar: bar,
    onStep: () => tg.HapticFeedback?.selectionChanged(),
    onDone: changed,
  });
  list.append(card);
  return card;
}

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
  const room = MAX_PHOTOS - list.children.length;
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
  setText($("sheet-title"), "photoNumber", [...list.children].indexOf(card) + 1);
  $("preview").src = card.querySelector("img").src;
  const { taken, place } = card.photo;
  if (taken || place) $("sheet-stamp").textContent = [formatTaken(taken), formatPlace(place)].filter(Boolean).join("   ");
  else setText($("sheet-stamp"), "noStamp");
  showMarks($("preview-marks"), card.photo);
  $("sheet-caption").value = captionBox(card).value;
  $("previous").disabled = !card.previousElementSibling;
  $("next").disabled = !card.nextElementSibling;
  if (!sheet.open) {
    sheet.showModal();
    showBackButton();
  }
}

$("sheet-caption").addEventListener("input", (event) => {
  captionBox(selected).value = event.target.value;
  changed();
});
$("previous").addEventListener("click", () => openSheet(selected.previousElementSibling));
$("next").addEventListener("click", () => openSheet(selected.nextElementSibling));
$("replace").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const card = selected;
  sheet.close();
  await importPhotos(files, false, (photo) => setPhoto(card, photo));
});
$("remove").addEventListener("click", () => {
  removed = { card: selected, index: [...list.children].indexOf(selected) };
  selected.remove();
  sheet.close();
  changed();
  say("removed");
  $("undo").hidden = false;
});
$("undo").addEventListener("click", () => {
  list.insertBefore(removed.card, list.children[removed.index] ?? null);
  translate(removed.card); // the language may have changed since
  changed();
  removed.card.scrollIntoView({ block: "center" });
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

$("draw-open").addEventListener("click", () => {
  const card = selected;
  openDrawing(card.photo, $("preview").src, () => {
    refreshMarks(card);
    changed();
  });
  showBackButton();
});
$("draw").addEventListener("close", showBackButton);

// ---- Telegram's back button closes whatever is on top ----

function topLayer() {
  if ($("draw").open) return () => $("draw").close();
  if (sheet.open) return () => sheet.close();
  if (!$("history").hidden || !$("members").hidden) return leavePage;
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

const leavePage = () => (sent ? showSent(false) : show(form));

const confirmed = (key, ...args) => new Promise((resolve) => tg.showConfirm(t(key, ...args).join("\n"), resolve));

// Fills the form from a sent report, either to correct it or as the start of a new one.
async function openReport(report, asNew) {
  const busyWithAnother = !sent && report.id !== reportId && (list.children.length || fields.title.value);
  if (busyWithAnother && !(await confirmed("confirmReplace"))) return;
  await startOver();
  fields.title.value = report.title;
  fields.location.value = report.location ?? "";
  $("stamp").checked = report.stamp ?? true;
  choose("paper", report.paper ?? "landscape");
  report.photos.forEach(addCard);
  if (!asNew) {
    reportId = report.id;
    numberFixed = true;
    fields.number.value = report.number;
    fields.date.value = report.date;
    fields.author.value = report.author;
    group = directory?.groups.find((g) => g.id === report.group) ?? null;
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

// ---- Members ----

setUpMembers({ confirmed, refused, botName: () => directory.bot });
$("open-members").addEventListener("click", () => {
  show($("members"));
  loadMembers();
});
$("members-back").addEventListener("click", leavePage);

// ---- Report ----

// The line under the title, once per language. The location is typed by the
// user and so has no translation; it only goes on the first line.
function details() {
  const [y, m, d] = fields.date.value.split("-").map(Number);
  const dates = y ? t("longDate", y, m, d) : [];
  const author = fields.author.value.trim();
  const authors = author ? t("preparedBy", author) : [];
  const number = fields.number.value.trim();
  const numbers = number ? t("reportNumber", number) : [];
  return t("heading").map((_, i) =>
    [numbers[i], i === 0 && fields.location.value.trim(), dates[i], authors[i]].filter(Boolean).join("  |  "),
  ).join("\n");
}

const pdfLabels = {
  photo: (n) => t("photoNumber", n).join(" / "),
  page: (i, n) => t("pageNumber", i, n).join(" / "),
};

form.addEventListener("input", changed);
form.addEventListener("keydown", (event) => {
  // The keyboard's Done key should close the keyboard, not send the report.
  if (event.key === "Enter" && event.target.matches(".field input")) {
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
  if (!list.children.length) {
    markInvalid($("add"), "needPhoto");
    return;
  }

  const number = fields.number.value.trim();
  numberFixed = true; // the server may reserve it even if sending then fails
  form.inert = true; // no edits while the report is on its way
  form.classList.add("sending");
  setText(submit, "creating");
  clearStatus();
  try {
    const stamp = $("stamp").checked;
    const photos = [...list.children].map(photoOf).map(({ taken, place, ...photo }) =>
      stamp ? { ...photo, taken: formatTaken(taken), place: formatPlace(place) } : photo);
    const pdf = await createPdf({ paper: choice("paper"), title, details: details(), logo, photos, labels: pdfLabels }, rasterText);
    setText(submit, "sending");
    const info = {
      id: reportId, number, title, date: fields.date.value, author: fields.author.value.trim(), group: group?.id,
      // What the history needs to open this report again; the photos are in the PDF.
      details: {
        location: fields.location.value, stamp, paper: choice("paper"),
        photos: [...list.children].map(photoOf).map(({ caption, taken, place, marks }) =>
          (stamp ? { caption, marks, taken, place } : { caption, marks })),
      },
    };
    const result = await sendReport(info, pdf, (percent) => {
      if (percent < 100) setText(submit, "sendingPercent", percent);
      else setText(submit, "sending");
    });
    tg.HapticFeedback?.notificationOccurred("success");
    sent = true;
    if (counter()) counter().last = result.last;
    await save(); // kept, so that a mistake can still be corrected
    showSent(true, result.posted);
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    if (err.status === 409) {
      const { last } = JSON.parse(err.message);
      if (counter()) counter().last = last;
      fields.number.value = nextNumber(last);
      sayError("numberUsed", number, fields.number.value);
      save();
    } else if (err.status === 403) show($("private"));
    else if (hasText(`error${err.status}`)) sayError(`error${err.status}`);
    else sayError(navigator.onLine ? "failed" : "offline");
  }
  form.inert = false;
  form.classList.remove("sending");
  setText(submit, "create");
});

// Right after sending, the next step is the chat. When the app is opened again
// later, it is usually a new report.
function showSent(justNow, posted) {
  if (justNow && group) setText($("sent-note"), posted ? "sentGroup" : "groupFailed", group.title);
  else setText($("sent-note"), "sentNote");
  $("close").hidden = !justNow;
  $("again").className = justNow ? "secondary" : "primary";
  show($("done"));
}

$("restart").addEventListener("click", () => {
  confirmed("confirmClear").then((ok) => ok && startOver());
});
$("languages").addEventListener("change", (event) => {
  setLanguage(event.target.value); // the form's input event then saves it
  showGroups();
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

// Matches Telegram's frame and the browser's own controls to the user's theme.
function applyTheme() {
  document.documentElement.style.colorScheme = tg.colorScheme ?? "light";
  tg.setHeaderColor?.("secondary_bg_color");
  tg.setBackgroundColor?.("secondary_bg_color");
}

async function start() {
  setLanguage("both");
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

  const draft = await loadDraft();
  setLanguage(draft?.language);
  choose("languages", getLanguage());
  choose("paper", draft?.paper);
  const user = tg.initDataUnsafe?.user;
  $("my-id").textContent = user ? `ID ${user.id}` : "";
  fields.title.value = draft?.title ?? "";
  fields.location.value = draft?.location ?? "";
  fields.author.value = draft?.author ?? [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const inProgress = draft?.title || draft?.photos.length;
  fields.date.value = (inProgress && draft.date) || today();
  fields.number.value = draft?.number ?? "";
  reportId = draft?.reportId ?? reportId;
  numberFixed = draft?.numberFixed ?? false;
  logo = draft?.logo ?? null;
  group = draft?.group ?? null;
  $("stamp").checked = draft?.stamp ?? true;
  showLogo();
  showGroups();
  draft?.photos.forEach(addCard);
  refresh();
  sent = Boolean(draft?.sent);
  if (sent) showSent(false);
  else show(form);
  loadDirectory();
}
start();
