const KHMER_MONTHS = [
  "មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា",
  "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ",
];
const khmerDigits = (n) => String(n).replace(/\d/g, (d) => "០១២៣៤៥៦៧៨៩"[d]);

// key: [English, Khmer]
const STRINGS = {
  // App
  heading: ["Site report", "របាយការណ៍ការដ្ឋាន"],
  language: ["Language", "ភាសា"],
  clear: ["Clear", "សម្អាត"],
  title: ["Report title", "ចំណងជើង"],
  location: ["Location", "ទីតាំង"],
  date: ["Date", "កាលបរិច្ឆេទ"],
  author: ["Prepared by", "រៀបចំដោយ"],
  optional: ["Optional", "មិនបង្ខំ"],
  photos: ["Photos", "រូបថត"],
  add: ["Add photos", "បន្ថែមរូបថត"],
  caption: ["Caption", "ការពិពណ៌នា"],
  edit: ["Edit", "កែ"],
  editPhoto: ["Edit photo", "កែរូបថត"],
  create: ["Create PDF", "បង្កើត PDF"],
  creating: ["Creating PDF…", "កំពុងបង្កើត PDF…"],
  sending: ["Sending…", "កំពុងផ្ញើ…"],
  moveUp: ["Move up", "ផ្លាស់ទីឡើងលើ"],
  moveDown: ["Move down", "ផ្លាស់ទីចុះក្រោម"],
  replace: ["Replace", "ប្តូររូបថត"],
  remove: ["Remove", "លុបចេញ"],
  done: ["Done", "រួចរាល់"],
  sent: ["Report sent", "បានផ្ញើរបាយការណ៍"],
  sentNote: ["The PDF is in your chat with the bot.", "ឯកសារ PDF ស្ថិតនៅក្នុងការជជែករបស់អ្នកជាមួយ bot។"],
  back: ["Back to chat", "ត្រឡប់ទៅការជជែក"],
  another: ["Create another report", "បង្កើតរបាយការណ៍ថ្មី"],
  outside: ["Open this in Telegram", "សូមបើកក្នុង Telegram"],
  outsideNote: ["Send /start to the bot, then tap Create report.", "សូមផ្ញើ /start ទៅ bot រួចចុច បង្កើតរបាយការណ៍។"],
  confirmClear: ["Clear the title and all photos?", "សម្អាតចំណងជើង និងរូបថតទាំងអស់មែនទេ?"],
  adding: [(i, n) => `Adding photo ${i} of ${n}…`, (i, n) => `កំពុងបន្ថែមរូបថត ${i}/${n}…`],
  // Problems
  needTitle: ["Enter a report title.", "សូមបញ្ចូលចំណងជើងរបាយការណ៍។"],
  needPhoto: ["Add at least one photo.", "សូមបន្ថែមរូបថតយ៉ាងហោចណាស់មួយ។"],
  badPhotos: [
    (n) => `${n === 1 ? "One photo" : `${n} photos`} could not be opened. Try a JPG or PNG.`,
    (n) => `រូបថត ${n} មិនអាចបើកបានទេ។ សូមប្រើ JPG ឬ PNG។`,
  ],
  tooMany: [
    (max) => `A report holds up to ${max} photos, so the rest were left out.`,
    (max) => `របាយការណ៍មួយអាចមានរូបថតច្រើនបំផុត ${max}។ រូបថតដែលលើសមិនត្រូវបានបន្ថែមទេ។`,
  ],
  offline: ["No connection. Check your internet and try again.", "គ្មានអ៊ីនធឺណិត។ សូមពិនិត្យ រួចព្យាយាមម្តងទៀត។"],
  failed: ["The report could not be sent. Try again.", "មិនអាចផ្ញើរបាយការណ៍បានទេ។ សូមព្យាយាមម្តងទៀត។"],
  error401: ["Your session has expired. Close this and open it again from the chat.", "វគ្គបានផុតកំណត់។ សូមបិទ រួចបើកម្តងទៀតពីការជជែក។"],
  error413: ["The report is too large. Use fewer photos.", "របាយការណ៍ធំពេក។ សូមកាត់បន្ថយចំនួនរូបថត។"],
  error502: ["Telegram did not accept the report. Send /start to the bot, then try again.", "Telegram មិនបានទទួលរបាយការណ៍ទេ។ សូមផ្ញើ /start ទៅ bot រួចព្យាយាមម្តងទៀត។"],
  error503: ["The bot is not set up yet.", "bot មិនទាន់រៀបចំរួចរាល់ទេ។"],
  // PDF
  photoNumber: [(n) => `Photo ${n}`, (n) => `រូបថតទី${khmerDigits(n)}`],
  pageNumber: [(i, n) => `Page ${i} of ${n}`, (i, n) => `ទំព័រទី${khmerDigits(i)} នៃ ${khmerDigits(n)}`],
  preparedBy: [(name) => `Prepared by ${name}`, (name) => `រៀបចំដោយ ${name}`],
  longDate: [
    (y, m, d) => new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    (y, m, d) => `ថ្ងៃទី${khmerDigits(d)} ខែ${KHMER_MONTHS[m - 1]} ឆ្នាំ${khmerDigits(y)}`,
  ],
};

export const hasText = (key) => key in STRINGS;

let language = "both"; // "both", "en" or "km"
export const getLanguage = () => language;

// The text in each chosen language: one entry, or English then Khmer.
export function t(key, ...args) {
  const pick = { both: [0, 1], en: [0], km: [1] }[language];
  return pick.map((i) => {
    const value = STRINGS[key][i];
    return typeof value === "function" ? value(...args) : value;
  });
}

export function setText(el, key, ...args) {
  el.replaceChildren(...t(key, ...args).map((text) => {
    const line = document.createElement("span");
    line.className = "line";
    line.textContent = text;
    return line;
  }));
}

// Fills in every element under root that names its text in the HTML.
export function translate(root) {
  for (const el of root.querySelectorAll("[data-t]")) setText(el, el.dataset.t);
  for (const el of root.querySelectorAll("[data-placeholder]")) el.placeholder = t(el.dataset.placeholder).join(" / ");
  for (const el of root.querySelectorAll("[data-label]")) el.setAttribute("aria-label", t(el.dataset.label).join(" / "));
}

export function setLanguage(value) {
  language = ["both", "en", "km"].includes(value) ? value : "both";
  document.documentElement.lang = language === "km" ? "km" : "en";
  document.documentElement.style.setProperty("--edit", JSON.stringify(t("edit").join(" / ")));
  translate(document);
}
