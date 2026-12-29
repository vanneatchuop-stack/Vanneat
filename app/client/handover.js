import { DRAFT_START, MAX_FILE } from "../shared/draft-file.js";
import { api, upload } from "./api.js";
import { toSmall } from "./photo.js";

// An unfinished report as one file, which goes through the user's own chat to another device: the start that all these
// files have, the length of the JSON in 4 bytes, the JSON, and then all images. In the JSON, { $image: [at, size] } stands
// for an image.
const HEAD = DRAFT_START.length + 4;

function asFile(draft) {
  const places = new Map(); // of each image, so that one which is there twice takes no more room
  let end = 0;
  const json = new TextEncoder().encode(JSON.stringify(draft, (key, value) => {
    if (!(value instanceof ArrayBuffer || ArrayBuffer.isView(value))) return value;
    if (!places.has(value)) {
      places.set(value, [end, value.byteLength]);
      end += value.byteLength;
    }
    return { $image: places.get(value) };
  }));
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, json.length);
  return new Blob([DRAFT_START, size, json, ...places.keys()]);
}

export function readFile(file) {
  const text = (from, to) => new TextDecoder().decode(new Uint8Array(file, from, to - from));
  if (file.byteLength < HEAD || text(0, DRAFT_START.length) !== DRAFT_START) throw new Error("not an unfinished report");
  const images = HEAD + new DataView(file).getUint32(DRAFT_START.length);
  return JSON.parse(text(HEAD, images), (key, value) =>
    (Array.isArray(value?.$image) ? file.slice(images + value.$image[0], images + value.$image[0] + value.$image[1]) : value));
}

// With very many photos, they get as few pixels as they have in the PDF. A cropped photo loses what is not shown then.
export async function toFile(draft) {
  const whole = asFile(draft);
  if (whole.size <= MAX_FILE) return whole;
  const photos = [];
  for (const { crop, ...photo } of draft.photos) photos.push({ ...photo, jpeg: await toSmall(photo.jpeg) });
  return asFile({ ...draft, photos });
}

export async function sendDraft(draft, onProgress) {
  await upload("draft", { title: draft.title, project: draft.project }, await toFile(draft), { onProgress });
}

// file and key come from the button below the file.
export const fetchDraft = async (file, key) => readFile(await (await api("draft/open", { file, key })).arrayBuffer());
