import { api } from "./api.js";
import { busyPage, showProgress } from "./busy.js";
import { loadSignature, saveSignature } from "./draft.js";
import { setText, t } from "./i18n.js";
import { localTime } from "./photo.js";
import { showPages } from "./preview.js";
import { makePdf } from "./report.js";
import { sendPdf } from "./sending.js";
import { openPad } from "./sign.js";
import { fetchReport } from "./stored.js";

// The page for a report that someone else on the team made: this person checks it, signs it with a finger and
// sends it on. The PDF is made again here, with the signature in it.
const $ = (id) => document.getElementById(id);
const page = $("request");
const button = $("request-next");
let handlers; // { show(screen), refused(), onLayer() }, where a layer is something open above the page
let busy;
let id; // of the report
let user; // the person who signs
let report;
let strokes; // the signature that is in the PDF, or the one to start with
let pdf; // once it is signed
let key; // by which the server knows this PDF

// kept is the signature that this person has in their own reports, if any.
export async function openRequest(reportId, person, kept, callbacks) {
  [id, user, handlers] = [reportId, person, callbacks];
  busy = busyPage(page, $("request-status"), {
    refused: callbacks.refused,
    errors: { 401: "error401", 404: "requestGone", 409: "requestGone", 413: "error413", 424: "authorGone", 502: "error502" },
  });
  handlers.show(page);
  strokes = (await loadSignature(user.id)) ?? kept;
  load();
}

let next; // what the main button does
function offer(key, action) {
  button.hidden = !key;
  if (key) setText(button, key);
  next = action;
}
button.addEventListener("click", () => next());

// Does one step. After a problem, the button with this text tries once more, or does something else, unless there is
// nothing left to sign.
async function step(message, key, work, retry = () => step(message, key, work)) {
  await busy(message, async () => {
    try {
      await work();
    } catch (err) {
      offer([404, 409].includes(err.status) ? null : key, retry);
      throw err;
    }
  });
  // Where the report goes, and the pen to sign again. Without a signature it can still be sent back.
  $("request-goes-to").hidden = button.hidden || !report;
  $("request-pen").hidden = button.hidden || !pdf;
  $("request-return").hidden = button.hidden || !report || Boolean(pdf);
}

const load = () => step("loading", "tryAgain", async () => {
  offer(null);
  report = await fetchReport("check", id);
  $("request-note").textContent = `${t("askedBy", report.from)} ${t("checkNote")}`;
  setText($("request-goes-to"), "willGoTo", [report.from, ...report.groups].join(", "));
  await make();
  offer("signIt", sign);
});

// Makes the PDF, with this person's signature if they have signed, and shows its pages.
async function make(checker) {
  const made = await makePdf({ ...report, signatures: { ...report.signatures, checker } });
  showPages($("request-sheets"), made.pages).catch((err) => {
    console.error(err);
    $("request-sheets").replaceChildren();
    setText($("request-status"), "noPreview");
  });
  return made.pdf;
}

function sign() {
  openPad({ role: t("checkedBy"), name: report.checker, note: t("keptSignature"), signature: strokes, reuse: true }, async (list) => {
    if (!list.length) return;
    strokes = list;
    saveSignature(user.id, strokes);
    await step("creating", "tryAgain", async () => {
      pdf = await make({ strokes, at: localTime(new Date()) });
      key = crypto.randomUUID();
      offer("send", send);
    });
    $("request-sheets").lastElementChild?.scrollIntoView({ block: "end" }); // where the signature is
  });
  handlers.onLayer();
}
$("request-pen").addEventListener("click", sign);

// Back to the author, with a note on what to change
$("request-return").addEventListener("click", () => {
  $("return").showModal();
  $("return-text").focus();
  handlers.onLayer();
});
$("return-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const note = $("return-text").value.trim();
  $("return-text").classList.toggle("invalid", !note);
  if (!note) return $("return-text").focus();
  $("return").close();
  step("sending", "signIt", async () => {
    await api("check/return", { id, version: report.version, note });
    setText($("signed-title"), "returnedTitle");
    setText($("signed-note"), "returnedNote", report.from);
    handlers.show($("signed"));
  }, sign);
});
$("return-text").addEventListener("input", () => $("return-text").classList.remove("invalid"));

// While a try goes on, the page only shows how far it is.
function setBusy(isBusy) {
  page.inert = isBusy;
  page.classList.toggle("sending", isBusy);
}

const send = () => step(null, "send", async () => {
  try {
    const { missed } = await sendPdf("check/sign", { key, id, version: report.version }, pdf, {
      onTry() {
        setBusy(true);
        setText(button, "sending");
      },
      onProgress(percent) {
        $("request-status").replaceChildren();
        showProgress(button)(percent);
      },
      onWait(tryNow) {
        setBusy(false);
        setText($("request-status"), "goesLaterHere");
        $("request-pen").hidden = true; // the report is on its way with this signature
        offer("tryAgain", tryNow);
      },
    });
    const reached = [report.from, ...report.groups.filter((title) => !missed.includes(title))];
    setText($("signed-note"), "signedNote", reached.join(", "));
    if (missed.length) $("signed-note").append(` ${t("notPosted", missed.join(", "))}`);
    handlers.show($("signed"));
  } finally {
    page.classList.remove("sending");
  }
});
