import { api } from "./api.js";
import { readImages } from "./pdf-images.js";

// A report that was sent, with its photos: the words come from the server, the photos, logos and plan from the PDF that
// Telegram keeps. from is "history" for a report to open again, or "check" for one to sign. Older reports do not say how
// many logos they have, so there are none here.
export async function fetchReport(from, id) {
  const [details, pdf] = await Promise.all([
    api(`${from}/details`, { id }).then((res) => res.json()),
    api(`${from}/pdf`, { id }).then((res) => res.arrayBuffer()),
  ]);
  const { photos, logos } = await readImages(pdf, details.logos);
  const plan = details.plan ? photos.pop() : undefined;
  return { ...details, logos: details.logos === undefined ? undefined : logos, plan, photos: withImages(details.photos, photos) };
}

// The PDF has first all photos and then the pictures on them.
function withImages(photos, images) {
  const pictures = images.slice(photos.length);
  const whole = photos.map((photo, i) => ({
    ...photo,
    jpeg: images[i],
    marks: photo.marks?.map((mark) => (mark.tool === "picture" ? { ...mark, jpeg: pictures.shift() } : mark)),
  }));
  const complete = whole.every(({ jpeg, marks }) => jpeg && (marks ?? []).every((mark) => mark.tool !== "picture" || mark.jpeg));
  if (!complete || pictures.length) throw new Error("photos do not match the report");
  return whole;
}
