// The name of the PDF, which the app shows and the server uses:
// "2026-12-25 Riverside Tower Weekly progress 001_CVN.pdf".
// The suffix is the user's own ending for every file.
//
// Telegram takes all vowels and other signs of Khmer out of a file's name, so that nobody can read it any more, and
// cuts it after 64 letters. Words with such signs are left out here instead. The message with the PDF has them.
const MAX_LETTERS = 64;
const NOT_KEPT = /[^\p{L}\p{N} !#$%()+,\-.;=@[\]^_{}~]+/gu; // Telegram puts a space there, or nothing

function clean(text) {
  const whole = (text ?? "").normalize("NFC").replace(/[\p{Cf}'`]/gu, "");
  const words = /\p{M}/u.test(whole) ? whole.replace(/\S*[^\0-\x7f]\S*/g, " ") : whole;
  return words.replace(NOT_KEPT, " ").replace(/\s+/g, " ").trim();
}

export function fileName({ date, project, title, number }, suffix) {
  const ending = clean(suffix);
  const end = `${clean(number)}${!ending || /^[-_.]/.test(ending) ? "" : " "}${ending}`;
  const main = [date, clean(project), clean(title) || "Photo report"].filter(Boolean).join(" ");
  // Only the first part is shortened, so that the number always stays.
  const room = Math.max(0, MAX_LETTERS - [...end].length - 1);
  return `${[[...main].slice(0, room).join("").trim(), end.trim()].filter(Boolean).join(/^[-_.]/.test(end) ? "" : " ")}.pdf`;
}
