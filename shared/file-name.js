// The name of the PDF, which the app shows and the server uses:
// "2026-12-25 Riverside Tower Weekly progress 001_CVN.pdf".
// The suffix is the user's own ending for every file.
const MAX_BYTES = 200; // phones allow 255 for the whole name, and a Khmer letter takes 3

const clean = (text) => text.replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim();

function shorten(text) {
  const letters = [...text];
  while (new TextEncoder().encode(letters.join("")).length > MAX_BYTES) letters.pop();
  return letters.join("").trim();
}

export function fileName({ date, project, title, number }, suffix) {
  // Only the first part is shortened, so that the number always stays.
  const main = shorten(clean([date, project, title].filter(Boolean).join(" ")));
  const name = [main, clean(number)].filter(Boolean).join(" ") || "photo_report";
  const ending = clean(suffix);
  return `${name}${!ending || /^[-_.]/.test(ending) ? "" : " "}${ending}.pdf`;
}
