import { growAll } from "./grow.js";
import { setText, translate } from "./i18n.js";

// Common captions for any kind of photo report, so that most photos need no typing.
// Each is [English, Khmer].
const PHRASES = {
  progress: [
    ["Before", "មុន"], ["After", "ក្រោយ"], ["Preparation", "ការរៀបចំ"], ["Installation", "ការដំឡើង"],
    ["Work in progress", "កំពុងអនុវត្ត"], ["Work finished", "ការងាររួចរាល់"],
  ],
  view: [
    ["General view", "ទិដ្ឋភាពទូទៅ"], ["Front view", "ទិដ្ឋភាពខាងមុខ"], ["Side view", "ទិដ្ឋភាពចំហៀង"],
    ["Inside", "ខាងក្នុង"], ["Outside", "ខាងក្រៅ"], ["Close-up", "រូបថតជិត"],
  ],
  onSite: [
    ["Team at work", "ក្រុមកំពុងធ្វើការ"], ["Materials", "សម្ភារៈ"], ["Equipment", "ឧបករណ៍"], ["Delivery", "ការដឹកជញ្ជូន"],
    ["Meeting", "កិច្ចប្រជុំ"], ["Site visit", "ការចុះពិនិត្យ"], ["Cleaning", "ការសម្អាត"], ["Safety", "សុវត្ថិភាព"],
  ],
  checks: [
    ["Checked, OK", "បានពិនិត្យ ត្រឹមត្រូវ"], ["Needs follow-up", "ត្រូវតាមដាន"], ["Check again", "ត្រូវពិនិត្យម្តងទៀត"],
  ],
};
const MAX_CAPTION = 500;
const MAX_OWN = 40;

const $ = (id) => document.getElementById(id);
const page = $("phrases");
let current; // { text, own, language, onText(text), onOwn(own), onClose() }

// ---- Phrases in a caption: "Front view. Work finished" ----

const STOP = "[.,:;!?។]\\s*";

function find(text, phrase) {
  const words = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\n|${STOP})${words}(?=$|\\n|${STOP})`).exec(text);
}

function add(text, phrase) {
  if (!text.trim()) return phrase;
  if (/\n[^\S\n]*$/.test(text)) return text + phrase;
  const start = text.trimEnd();
  if (/[.,:;!?។]$/.test(start)) return `${start} ${phrase}`;
  return `${start}${current.language === "km" ? "។" : "."} ${phrase}`;
}

function remove(text, { index, 0: found }) {
  return (text.slice(0, index) + text.slice(index + found.length)).replace(new RegExp(`^(\\n|${STOP})+`), "");
}

// ---- The list ----

// For the photo with this number, or for so many photos at once. differ says that those have different captions.
export function openPhrases({ number, count, differ = false, ...rest }) {
  current = rest;
  if (number) setText($("phrases-photo"), "photoNumber", number);
  else setText($("phrases-photo"), "severalCount", count);
  $("phrases-note").hidden = !differ;
  $("own-phrase").value = "";
  page.showModal();
  show();
  page.querySelector(".choices").scrollTop = 0;
}

function show() {
  if ($("phrases-text").value !== current.text) {
    $("phrases-text").value = current.text;
    growAll();
    $("phrases-text").scrollTop = $("phrases-text").scrollHeight; // phrases are added at the end
  }
  const place = current.language === "km" ? 1 : 0;
  const groups = Object.entries(PHRASES).map(([name, list]) => [name, list.map((phrase) => phrase[place])]);
  if (current.own.length) groups.unshift(["ownPhrases", current.own]);
  $("phrase-groups").replaceChildren(...groups.map(([name, list]) => {
    const group = $("phrase-group").content.firstElementChild.cloneNode(true);
    setText(group.querySelector("h3"), name);
    group.querySelector("div").append(...list.map((phrase) => choice(phrase, name === "ownPhrases")));
    return group;
  }));
}

function choice(phrase, isOwn) {
  const item = $("phrase").content.firstElementChild.cloneNode(true);
  translate(item);
  const [pick, drop] = item.children;
  pick.textContent = phrase;
  pick.setAttribute("aria-pressed", Boolean(find(current.text, phrase)));
  pick.addEventListener("click", () => toggle(phrase));
  drop.hidden = !isOwn;
  drop.addEventListener("click", () => setOwn(current.own.filter((other) => other !== phrase)));
  return item;
}

function toggle(phrase) {
  const found = find(current.text, phrase);
  const text = found ? remove(current.text, found) : add(current.text, phrase);
  if (text.length > MAX_CAPTION) return;
  setCaption(text);
}

function setCaption(text) {
  current.text = text;
  current.onText(text);
  show();
}
$("phrases-text").addEventListener("input", ({ target }) => setCaption(target.value));

function setOwn(own) {
  current.own = own;
  current.onOwn(own);
  show();
}

// A new phrase is kept for later and also used for this photo.
$("add-phrase").addEventListener("submit", (event) => {
  event.preventDefault();
  const phrase = $("own-phrase").value.trim().replace(/\s+/g, " ");
  $("own-phrase").value = "";
  $("own-phrase").blur(); // closes the keyboard
  if (!phrase) return;
  const known = [...Object.values(PHRASES).flat(2), ...current.own];
  if (!known.includes(phrase)) setOwn([phrase, ...current.own].slice(0, MAX_OWN));
  if (!find(current.text, phrase)) toggle(phrase);
  page.querySelector(".choices").scrollTop = 0;
});

$("phrases-close").addEventListener("click", () => page.close());
page.addEventListener("close", () => current.onClose?.());
page.addEventListener("click", (event) => {
  if (event.target === page && event.clientY < page.getBoundingClientRect().top) page.close(); // tapped outside
});
