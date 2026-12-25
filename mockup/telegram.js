// Stands in for Telegram around the app.
{
  const handlers = {};
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const app = {
    initData: "sample", initDataUnsafe: { user: { id: 700000000, first_name: "Site", last_name: "supervisor", language_code: "en" } },
    colorScheme: location.hash === "#dark" || (location.hash !== "#light" && dark.matches) ? "dark" : "light",
    ready() {}, expand() {}, disableVerticalSwipes() {}, isVersionAtLeast: () => true,
    setHeaderColor(color) { parent.postMessage({ kind: "color", color }, "*"); }, setBackgroundColor() {}, setBottomBarColor() {},
    onEvent(name, f) { handlers[name] = f; },
    BackButton: {
      onClick(f) { handlers.back = f; },
      show() { parent.postMessage({ kind: "back", shown: true }, "*"); },
      hide() { parent.postMessage({ kind: "back", shown: false }, "*"); },
    },
    close() { parent.postMessage({ kind: "close" }, "*"); },
    showConfirm(text, answer) { ask(text, answer); },
    showAlert(text) { ask(text, () => {}, true); },
    openTelegramLink() { ask("In Telegram, this opens the list of your groups.", () => {}, true); },
    shareMessage() { ask("In Telegram, this opens the list of your chats. There you pick a person or group that gets the PDF.", () => {}, true); },
    LocationManager: { isInited: true, isLocationAvailable: true, init(f) { f(); }, getLocation(f) { setTimeout(f, 700, { latitude: 11.5564, longitude: 104.9282 }); } },
  };
  window.Telegram = { WebApp: app };
  function ask(text, answer, only) {
    const box = document.createElement("dialog");
    box.className = "ask";
    const p = document.createElement("p"); p.textContent = text;
    const row = document.createElement("div");
    const button = (label, value) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.onclick = () => { box.close(); box.remove(); answer(value); }; row.append(b); };
    if (!only) button("Cancel", false);
    button("OK", true);
    box.append(p, row); document.body.append(box); box.showModal();
    box.oncancel = () => { box.remove(); answer(false); };
  }
  addEventListener("message", ({ source, data }) => {
    if (source !== parent) return;
    // Without a page around the phone, parent is the phone itself, which then hears what it says.
    if (data?.kind === "back" && data.shown === undefined) handlers.back?.();
    if (data?.kind === "theme" && data.theme !== app.colorScheme) { app.colorScheme = data.theme; handlers.themeChanged?.(); }
  });
}
