import { fileName } from "../shared/file-name.js";
import { lineName, translator } from "./i18n.js";
import { createPdf } from "./pdf.js";
import { formatPlace, formatTaken } from "./photo.js";

const ROLES = { author: "author", checker: "checkedBy" };
const joined = (...parts) => parts.filter(Boolean).join("  |  ");

// Makes the PDF of a report, in the report's own language. The person who checks a report on another phone makes it
// again there, so everything in it has to come from the report:
// { language, title, project, number, location, date, author, checker, overview, lines, sign, stamp, paper, perPage, suffix,
// logos, plan, photos, headings, cover, signatures: { author, checker } }
// cover is the index of the photo on the cover page, if there is one. A signature is { strokes, at }.
// suffix is the ending of the file name. plan is the JPEG on which some photos have a spot, if there is one.
export function makePdf({ language, title, project, number, location, author, overview, lines = [], sign, stamp, logos, photos, headings, ...report }) {
  const words = translator(language);
  const [year, month, day] = report.date.split("-").map(Number);
  const date = year ? words("longDate", year, month, day) : "";
  // The date is at the bottom of the pages, but not on the cover. With signature lines, the author stands there instead.
  const about = (...day) => joined(number && words("reportNumber", number), location, ...day, !sign && author && words("preparedBy", author));
  const projectLine = project && words("projectNamed", project);
  const signer = ([key, role]) => {
    const signature = report.signatures[key];
    return {
      role: words(role), name: key === "author" ? author : report.checker, signature: signature?.strokes,
      signed: words("signed", formatTaken(signature?.at)),
    };
  };
  return createPdf({
    paper: report.paper, perPage: Number(report.perPage), title, details: joined(projectLine, about()), summary: overview, date, logos, headings,
    lines: lines.map(({ name, value }) => ({ name: lineName(name, words), value })),
    file: fileName({ date: report.date, project, title, number }, report.suffix ?? "").replace(/\.pdf$/, ""),
    cover: report.cover === undefined ? undefined : { photo: report.cover, project: projectLine, about: about(date) },
    signers: sign ? Object.entries(ROLES).map(signer) : [], plan: report.plan,
    photos: photos.map(({ taken, place, ...photo }) => (stamp ? { ...photo, taken: formatTaken(taken), place: formatPlace(place) } : photo)),
    labels: {
      number: (n) => words("digits", n), page: (i, n) => words("pageNumber", i, n), contents: words("contents"), summary: words("summary"),
      plan: words("whereTaken"),
      continued: (heading) => words("continued", heading), before: words("before"), after: words("after"), sign: words("signHere"),
    },
  });
}
