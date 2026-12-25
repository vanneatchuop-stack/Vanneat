import { setText, t } from "./i18n.js";

// Whether the problem in a photo still has to be fixed. Photos that show no problem have
// no status (""), and each tap on the button moves on to the next one.
const STATUSES = ["", "open", "fixed"];

export const nextStatus = (status) => STATUSES[(STATUSES.indexOf(status) + 1) % STATUSES.length];

export function showStatus(button, status) {
  button.dataset.status = status;
  button.dataset.t = status || "status"; // so that it follows a change of language
  setText(button, button.dataset.t);
}

export function countStatuses(photos) {
  const count = (status) => photos.filter((photo) => photo.status === status).length;
  return { open: count("open"), fixed: count("fixed") };
}

// "2 open, 1 fixed"
export const statusSummary = ({ open, fixed }) =>
  [open && t("openCount", open), fixed && t("fixedCount", fixed)].filter(Boolean).join(", ");
