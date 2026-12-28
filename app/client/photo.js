import exifr from "exifr/dist/lite.esm.mjs";
import { WHOLE, partOf, placing } from "./frame.js";

const PHOTO_SIDE = 1280;
const SMALL = 900 * 675; // pixels of a photo that is printed small: about 240 per inch for two beside each other on A4
const CLOSE = 1.25; // a photo with up to this many times as many pixels stays as it is
const LOGO_SIDE = 600;
const PICTURE_SIDE = 800;
const GLANCE_SIDE = 640;
const THUMB_SIDE = 200;
const PLAN_SIDE = 2000;
const LARGEST = 400 * 1024; // bytes of a photo, so that a report with 40 of them can be sent (see pdf.js)
const LARGEST_SMALL = 200 * 1024; // of one that is printed small
const LARGEST_PLAN = 1400 * 1024; // so that it can be saved with a project
const MINUTE = 60 * 1000;

const files = new WeakMap(); // the file that a photo came from, while the app stays open
const smaller = new WeakMap(); // the copy of each photo that is printed small, because every change makes a new PDF

export async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Draws an image, or only the part of it in a frame, on a canvas and no larger than maxSide.
export function paint(canvas, img, maxSide, { background, frame = WHOLE } = {}) {
  const { width, height } = partOf(img, frame);
  const scale = Math.min(1, maxSide / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.setTransform(placing(img, frame, canvas));
  ctx.drawImage(img, 0, 0);
}

// Returns { bytes, width, height }.
async function redraw(img, maxSide, type, { best = 0.82, largest = LARGEST, ...options } = {}) {
  const canvas = document.createElement("canvas");
  paint(canvas, img, maxSide, options);
  const { width, height } = canvas;
  let blob;
  for (const quality of [best, 0.7, 0.55, 0.4]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    if (blob.size <= largest || type !== "image/jpeg") break; // only photos with many small details are larger
  }
  canvas.width = canvas.height = 0; // gives the memory back at once
  return { bytes: await blob.arrayBuffer(), width, height };
}

// The browser also applies the camera's rotation.
async function asJpeg(file, maxSide, frame) {
  const { bytes, ...size } = await redraw(await loadImage(file), maxSide, "image/jpeg", { background: "#fff", frame });
  return { jpeg: bytes, ...size };
}

export const toLogo = async (file) => (await redraw(await loadImage(file), LOGO_SIDE, "image/png")).bytes;
export const toPlan = async (file) => (await redraw(await loadImage(file), PLAN_SIDE, "image/jpeg", { background: "#fff", largest: LARGEST_PLAN })).bytes;
export const toThumb = async (jpeg) => (await asJpeg(new Blob([jpeg], { type: "image/jpeg" }), THUMB_SIDE)).jpeg; // for a list
export const toPicture = (file) => asJpeg(file, PICTURE_SIDE); // to put on a photo

export async function toJpeg(file) {
  const { jpeg } = await asJpeg(file, PHOTO_SIDE);
  files.set(jpeg, file);
  return jpeg;
}

// A photo with no more pixels than it needs on a page with many photos. It stays as it is if that would hardly make it
// smaller: a very wide one, which can fill the width of the page, and one from the PDF of an earlier report.
export function toSmall(jpeg) {
  if (!smaller.has(jpeg)) {
    smaller.set(jpeg, shrink(jpeg).catch((err) => {
      console.warn("photo not made smaller", err); // a phone with little memory; the report is more important
      return jpeg;
    }));
  }
  return smaller.get(jpeg);
}

async function shrink(jpeg) {
  const img = await loadImage(new Blob([jpeg], { type: "image/jpeg" }));
  const { width, height } = img;
  if (width * height <= SMALL * CLOSE) return jpeg;
  const side = Math.max(width, height) * Math.sqrt(SMALL / (width * height));
  const { bytes } = await redraw(img, side, "image/jpeg", { background: "#fff", best: 0.78, largest: LARGEST_SMALL });
  return bytes.byteLength < jpeg.byteLength ? bytes : jpeg;
}

// The part of a photo in a frame, as { jpeg, width, height }. The file that the photo came from
// shows more detail, so it is used for as long as the phone lets the app read it.
export async function cut(jpeg, frame) {
  const file = files.get(jpeg);
  if (file) {
    try {
      return await asJpeg(file, PHOTO_SIDE, frame);
    } catch (err) {
      console.warn("the photo's file is gone", err);
    }
  }
  return asJpeg(new Blob([jpeg], { type: "image/jpeg" }), PHOTO_SIDE, frame);
}

// A small copy of a photo for the AI, as base64. What was drawn on the photo is not on it.
export async function toGlance(jpeg) {
  const canvas = document.createElement("canvas");
  paint(canvas, await loadImage(new Blob([jpeg], { type: "image/jpeg" })), GLANCE_SIDE, { background: "#fff" });
  return canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
}

const pad = (n) => String(n).padStart(2, "0");
export const localTime = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// When and where a photo was taken: { taken: "2026-12-25T14:05:09" | null, place: { lat, lon } | null }. Photos from older
// reports have no seconds.
// Both come from the photo itself. Only a photo taken just now with the camera may
// use the phone's clock and location instead; an older one must never get today's.
export async function readStamp(file, { fromCamera, locate }) {
  let exif;
  try {
    exif = await exifr.parse(file, { exif: ["DateTimeOriginal", "CreateDate"], gps: true, reviveValues: false });
  } catch (err) {
    console.warn("no photo details", err);
  }
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d(:\d\d)?)/.exec(exif?.DateTimeOriginal ?? exif?.CreateDate ?? "");
  let taken = parts && parts[1] !== "0000" ? `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}` : null;
  let place = null;
  if (Number.isFinite(exif?.latitude) && Number.isFinite(exif?.longitude) && (exif.latitude || exif.longitude)) {
    place = { lat: exif.latitude, lon: exif.longitude };
  }

  const age = Date.now() - (taken ? Date.parse(taken) : file.lastModified);
  if (fromCamera && Math.abs(age) < 5 * MINUTE) {
    taken ??= localTime(new Date());
    place ??= await locate();
  }
  return { taken, place };
}

// Asks Telegram for the phone's location. Resolves to null when it is refused,
// switched off, slow, or not supported by this version of Telegram.
export function currentPlace(tg, wait = 15000) {
  const manager = tg.LocationManager;
  if (!manager || !tg.isVersionAtLeast?.("8.0")) return Promise.resolve(null);
  return new Promise((resolve) => {
    setTimeout(resolve, wait, null);
    const ask = () => {
      if (!manager.isLocationAvailable) resolve(null);
      else manager.getLocation((p) => resolve(p ? { lat: p.latitude, lon: p.longitude } : null));
    };
    if (manager.isInited) ask();
    else manager.init(ask);
  });
}

export const formatTaken = (taken) => taken?.replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*$/, "$3/$2/$1 $4") ?? "";
export const formatPlace = (place) => (place ? `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}` : "");
