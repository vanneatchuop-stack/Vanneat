import exifr from "exifr/dist/lite.esm.mjs";

const PHOTO_SIDE = 1280;
const LOGO_SIDE = 600;
const PICTURE_SIDE = 800;
const MINUTE = 60 * 1000;

// Redraws an image no larger than maxSide, which also applies the camera's rotation.
// Returns { bytes, width, height }.
async function redraw(file, maxSide, type, background) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.82));
    return { bytes: await blob.arrayBuffer(), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const toJpeg = async (file) => (await redraw(file, PHOTO_SIDE, "image/jpeg", "#fff")).bytes;
export const toLogo = async (file) => (await redraw(file, LOGO_SIDE, "image/png")).bytes;

// A picture to put on a photo.
export async function toPicture(file) {
  const { bytes, width, height } = await redraw(file, PICTURE_SIDE, "image/jpeg", "#fff");
  return { jpeg: bytes, width, height };
}

const pad = (n) => String(n).padStart(2, "0");
const localTime = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

// When and where a photo was taken: { taken: "2026-12-25T14:05" | null, place: { lat, lon } | null }.
// Both come from the photo itself. Only a photo taken just now with the camera may
// use the phone's clock and location instead; an older one must never get today's.
export async function readStamp(file, { fromCamera, locate }) {
  let exif;
  try {
    exif = await exifr.parse(file, { exif: ["DateTimeOriginal", "CreateDate"], gps: true, reviveValues: false });
  } catch (err) {
    console.warn("no photo details", err);
  }
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/.exec(exif?.DateTimeOriginal ?? exif?.CreateDate ?? "");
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

export const formatTaken = (taken) => taken?.replace(/^(\d+)-(\d+)-(\d+)T(.+)$/, "$3/$2/$1 $4") ?? "";
export const formatPlace = (place) => (place ? `${place.lat.toFixed(5)}, ${place.lon.toFixed(5)}` : "");
