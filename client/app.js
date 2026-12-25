import { createPdf } from "./pdf.js";
import { rasterText } from "./raster.js";
import { loadDraft, saveDraft } from "./draft.js";
import { makeSortable } from "./reorder.js";
import { getLanguage, hasText, setLanguage, setText, t, translate } from "./i18n.js";

const MAX_PHOTOS = 20;
const MAX_SIDE = 1280;
const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const form = $("form");
const list = $("photos");
const submit = $("submit");
const sheet = $("sheet");
const bar = document.querySelector(".bar");
const fields = { title: $("title"), location: $("location"), date: $("date"), author: $("author") };

let selected = null; // the photo card open in the sheet
let removed = null; // { card, index } of the photo that Undo brings back
let sent = false; // the report has not changed since it was last sent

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
  for (const el of [form, $("done"), $("outside")]) el.hidden = el !== screen;
  scrollTo(0, 0);
}

// ---- Draft ----

let saveTimer;
const captionBox = (card) => card.querySelector("textarea");

async function save() {
  clearTimeout(saveTimer);
  const saved = await saveDraft({
    language: getLanguage(),
    sent,
    ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])),
    photos: [...list.children].map((card) => ({ jpeg: card.jpeg, caption: captionBox(card).value })),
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

// Location, author and language usually stay the same from one report to the next.
function startOver() {
  for (const img of list.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  list.replaceChildren();
  fields.title.value = "";
  fields.date.value = today();
  changed();
  return save();
}

// ---- Photos ----

function setPhoto(card, jpeg) {
  const img = card.querySelector("img");
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
  card.jpeg = jpeg;
}

function addCard(jpeg, caption = "") {
  const card = $("card").content.firstElementChild.cloneNode(true);
  translate(card);
  setPhoto(card, jpeg);
  captionBox(card).value = caption;
  card.querySelector(".thumb").addEventListener("click", () => openSheet(card));
  makeSortable(card, card.querySelector(".handle"), {
    bottomBar: bar,
    onStep: () => tg.HapticFeedback?.selectionChanged(),
    onDone: changed,
  });
  list.append(card);
  return card;
}

// Shrinks a photo to a JPEG, which also applies the camera's rotation.
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return await blob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function importPhotos(files, use) {
  const controls = [submit, $("picker"), $("camera")];
  let failed = 0;
  for (const el of controls) el.disabled = true;
  for (const [i, file] of files.entries()) {
    say("adding", i + 1, files.length);
    try {
      use(await toJpeg(file));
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
  const failed = await importPhotos(files.slice(0, room), (jpeg) => {
    const card = addCard(jpeg);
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
  $("sheet-caption").value = captionBox(card).value;
  $("previous").disabled = !card.previousElementSibling;
  $("next").disabled = !card.nextElementSibling;
  if (!sheet.open) {
    sheet.showModal();
    tg.BackButton?.show();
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
  await importPhotos(files, (jpeg) => setPhoto(card, jpeg));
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
  tg.BackButton?.hide();
  selected.scrollIntoView({ block: "nearest" });
});

// ---- Report ----

// The line under the title, once per language. The location is typed by the
// user and so has no translation; it only goes on the first line.
function details() {
  const [y, m, d] = fields.date.value.split("-").map(Number);
  const dates = y ? t("longDate", y, m, d) : [];
  const author = fields.author.value.trim();
  const authors = author ? t("preparedBy", author) : [];
  return t("heading").map((_, i) =>
    [i === 0 && fields.location.value.trim(), dates[i], authors[i]].filter(Boolean).join("  |  "),
  ).join("\n");
}

const pdfLabels = {
  photo: (n) => t("photoNumber", n).join(" / "),
  page: (i, n) => t("pageNumber", i, n).join(" / "),
};

// XMLHttpRequest, because fetch cannot report upload progress.
function send(pdf, name, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/report");
    xhr.setRequestHeader("content-type", "application/pdf");
    xhr.setRequestHeader("x-init-data", tg.initData);
    xhr.setRequestHeader("x-file-name", encodeURIComponent(name));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.floor((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status === 200
        ? resolve()
        : reject(Object.assign(new Error(xhr.responseText), { key: `error${xhr.status}` }));
    xhr.onerror = () => reject(new Error("network error"));
    xhr.send(pdf);
  });
}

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

  form.inert = true; // no edits while the report is on its way
  form.classList.add("sending");
  setText(submit, "creating");
  clearStatus();
  try {
    const photos = [...list.children].map((card) => ({ jpeg: card.jpeg, caption: captionBox(card).value }));
    const pdf = await createPdf({ title, details: details(), photos, labels: pdfLabels }, rasterText);
    setText(submit, "sending");
    await send(pdf, [title, fields.date.value].filter(Boolean).join(" "), (percent) => {
      if (percent < 100) setText(submit, "sendingPercent", percent);
      else setText(submit, "sending");
    });
    tg.HapticFeedback?.notificationOccurred("success");
    sent = true;
    await save(); // kept, so that a mistake can still be corrected
    showSent(true);
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    if (hasText(err.key)) sayError(err.key);
    else sayError(navigator.onLine ? "failed" : "offline");
  }
  form.inert = false;
  form.classList.remove("sending");
  setText(submit, "create");
});

// Right after sending, the next step is the chat. When the app is opened again
// later, it is usually a new report.
function showSent(justNow) {
  $("close").hidden = !justNow;
  $("again").className = justNow ? "secondary" : "primary";
  show($("done"));
}

$("restart").addEventListener("click", () => {
  tg.showConfirm(t("confirmClear").join("\n"), (ok) => ok && startOver());
});
$("languages").addEventListener("change", (event) => {
  setLanguage(event.target.value); // the form's input event then saves it
});
$("close").addEventListener("click", () => tg.close());
$("edit-report").addEventListener("click", () => show(form));
$("again").addEventListener("click", async () => {
  await startOver();
  show(form);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !form.hidden) save();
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
  tg.BackButton?.onClick(() => sheet.close());
  applyTheme();
  tg.onEvent("themeChanged", applyTheme);

  const draft = await loadDraft();
  setLanguage(draft?.language);
  $("languages").querySelector(`[value="${getLanguage()}"]`).checked = true;
  const user = tg.initDataUnsafe?.user;
  fields.title.value = draft?.title ?? "";
  fields.location.value = draft?.location ?? "";
  fields.author.value = draft?.author ?? [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const inProgress = draft?.title || draft?.photos.length;
  fields.date.value = (inProgress && draft.date) || today();
  for (const { jpeg, caption } of draft?.photos ?? []) addCard(jpeg, caption);
  refresh();
  sent = Boolean(draft?.sent);
  if (sent) showSent(false);
  else show(form);
}
start();
