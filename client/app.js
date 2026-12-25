import { createPdf } from "./pdf.js";
import { rasterText } from "./raster.js";
import { loadDraft, saveDraft } from "./draft.js";
import { getLanguage, hasText, setLanguage, setText, t, translate } from "./i18n.js";

const MAX_PHOTOS = 20;
const MAX_SIDE = 1280;
const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const form = $("form");
const list = $("photos");
const submit = $("submit");
const sheet = $("sheet");
const fields = { title: $("title"), location: $("location"), date: $("date"), author: $("author") };

let selected = null; // the photo card open in the sheet

function say(key, ...args) {
  setText($("status"), key, ...args);
  $("status").classList.remove("error");
}

function sayError(key, ...args) {
  say(key, ...args);
  $("status").classList.add("error");
}

const clearStatus = () => $("status").replaceChildren();

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ---- Draft ----

let saveTimer;
const captionOf = (card) => card.querySelector("textarea").value;

function save() {
  clearTimeout(saveTimer);
  return saveDraft({
    language: getLanguage(),
    ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])),
    photos: [...list.children].map((card) => ({ jpeg: card.jpeg, caption: captionOf(card) })),
  });
}

function changed() {
  const count = list.children.length;
  $("count").textContent = count ? `${count} / ${MAX_PHOTOS}` : "";
  $("add").hidden = count >= MAX_PHOTOS;
  $("clear").hidden = !count && !fields.title.value;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}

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
  card.querySelector("textarea").value = caption;
  card.querySelector("button").addEventListener("click", () => openSheet(card));
  list.append(card);
}

function removeCard(card) {
  URL.revokeObjectURL(card.querySelector("img").src);
  card.remove();
}

// Location, author and language usually stay the same from one report to the next.
function startOver() {
  [...list.children].forEach(removeCard);
  fields.title.value = "";
  fields.date.value = today();
  clearStatus();
  changed();
  return save();
}

// ---- Photos ----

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
  let failed = 0;
  submit.disabled = $("picker").disabled = true;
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
  submit.disabled = $("picker").disabled = false;
  if (failed) sayError("badPhotos", failed);
  else clearStatus();
  return failed;
}

$("picker").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const room = MAX_PHOTOS - list.children.length;
  const failed = await importPhotos(files.slice(0, room), addCard);
  if (!failed && files.length > room) {
    sayError("tooMany", MAX_PHOTOS);
  }
});

function openSheet(card) {
  selected = card;
  const index = [...list.children].indexOf(card);
  setText($("sheet-title"), "photoNumber", index + 1);
  $("preview").src = card.querySelector("img").src;
  $("earlier").disabled = index === 0;
  $("later").disabled = index === list.children.length - 1;
  if (!sheet.open) sheet.showModal();
}

$("earlier").addEventListener("click", () => {
  selected.previousElementSibling.before(selected);
  changed();
  openSheet(selected);
});
$("later").addEventListener("click", () => {
  selected.nextElementSibling.after(selected);
  changed();
  openSheet(selected);
});
$("replace").addEventListener("change", async (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  const card = selected;
  sheet.close();
  await importPhotos(files, (jpeg) => setPhoto(card, jpeg));
});
$("remove").addEventListener("click", () => {
  removeCard(selected);
  sheet.close();
  changed();
});
$("sheet-close").addEventListener("click", () => sheet.close());
sheet.addEventListener("click", (event) => {
  if (event.target === sheet) sheet.close(); // tapped outside the sheet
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

form.addEventListener("input", changed);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = fields.title.value.trim();
  if (!title) {
    sayError("needTitle");
    fields.title.focus();
    return;
  }
  if (!list.children.length) {
    sayError("needPhoto");
    return;
  }

  submit.disabled = true;
  setText(submit, "creating");
  clearStatus();
  try {
    const photos = [...list.children].map((card) => ({ jpeg: card.jpeg, caption: captionOf(card) }));
    const pdf = await createPdf({ title, details: details(), photos, labels: pdfLabels }, rasterText);
    setText(submit, "sending");
    const res = await fetch("/api/report", {
      method: "POST",
      headers: {
        "content-type": "application/pdf",
        "x-init-data": tg.initData,
        "x-file-name": encodeURIComponent([title, fields.date.value].filter(Boolean).join(" ")),
      },
      body: pdf,
    });
    if (!res.ok) throw Object.assign(new Error(await res.text()), { key: `error${res.status}` });
    tg.HapticFeedback?.notificationOccurred("success");
    await startOver();
    form.hidden = true;
    $("done").hidden = false;
    scrollTo(0, 0);
  } catch (err) {
    console.error(err);
    tg.HapticFeedback?.notificationOccurred("error");
    if (hasText(err.key)) sayError(err.key);
    else sayError(navigator.onLine ? "failed" : "offline");
  }
  submit.disabled = false;
  setText(submit, "create");
});

$("clear").addEventListener("click", () => {
  tg.showConfirm(t("confirmClear").join("\n"), (ok) => ok && startOver());
});
$("languages").addEventListener("change", (event) => {
  clearStatus();
  setLanguage(event.target.value); // the form's input event then saves it
});
$("close").addEventListener("click", () => tg.close());
$("again").addEventListener("click", () => {
  $("done").hidden = true;
  form.hidden = false;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !form.hidden) save();
});

// ---- Start ----

// Matches the browser's own controls (date picker, scrollbars) to the Telegram theme.
function applyTheme() {
  document.documentElement.style.colorScheme = tg.colorScheme ?? "light";
}

async function start() {
  setLanguage("both");
  if (!tg?.initData) {
    $("outside").hidden = false;
    return;
  }
  tg.ready();
  tg.expand();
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
  form.hidden = false;
  changed();
}
start();
