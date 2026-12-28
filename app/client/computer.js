import { isComputer, t } from "./i18n.js";

// What only a computer has: a window that can fill the screen, and files that are dropped on the page or pasted.
const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const KEY = "full-screen";
const LEAVING = 400; // milliseconds

function remember(isFull) {
  try {
    localStorage.setItem(KEY, isFull ? "yes" : "");
  } catch (err) {
    console.warn("size of the window not kept", err);
  }
}

function isRemembered() {
  try {
    return Boolean(localStorage.getItem(KEY));
  } catch {
    return false;
  }
}

// Telegram opens the app in a window as small as a phone, also on a large screen. With this button it fills the screen,
// from then on each time it is opened.
export function setUpFullScreen() {
  if (!isComputer || !tg.requestFullscreen || !tg.isVersionAtLeast?.("8.0")) return;
  const button = $("full-screen");
  const show = () => {
    button.setAttribute("aria-pressed", Boolean(tg.isFullscreen));
    button.dataset.label = tg.isFullscreen ? "smallWindow" : "fullScreen";
    button.title = t(button.dataset.label);
    button.setAttribute("aria-label", button.title);
  };
  button.hidden = false;
  show();
  button.addEventListener("click", () => (tg.isFullscreen ? tg.exitFullscreen() : tg.requestFullscreen()));
  tg.onEvent("fullscreenChanged", () => {
    show();
    if (tg.isFullscreen) remember(true);
    else setTimeout(() => tg.isFullscreen || remember(false), LEAVING); // not when the whole app is being closed
  });
  tg.onEvent("fullscreenFailed", ({ error }) => { button.hidden = error === "UNSUPPORTED"; });
  if (isRemembered()) tg.requestFullscreen();
}

// Gives use(files, place) the files that are dropped or pasted, where place is the element they were dropped on, for as
// long as isReady(). At any other time nothing happens, but the browser must not open the file instead of the app.
export function setUpFiles({ isReady, use }) {
  const hint = $("drop-here");
  let timer;
  const hide = () => { hint.hidden = true; };
  const hasFiles = (event) => event.dataTransfer?.types.includes("Files");
  addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const ready = isReady();
    event.dataTransfer.dropEffect = ready ? "copy" : "none";
    hint.hidden = !ready;
    clearTimeout(timer);
    timer = setTimeout(hide, 500); // this event comes again and again until the mouse leaves the page
  });
  addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    hide();
    if (isReady()) use([...event.dataTransfer.files], event.target);
  });
  addEventListener("paste", (event) => {
    const { files, types } = event.clipboardData ?? {};
    if (!files?.length || !isReady()) return;
    if (event.target.matches?.("input, textarea") && types.includes("text/plain")) return; // words with a picture of them
    event.preventDefault();
    use([...files], event.target);
  });
  // The app's own pictures are not files to drop.
  addEventListener("dragstart", (event) => event.target instanceof Element && event.preventDefault());
}
