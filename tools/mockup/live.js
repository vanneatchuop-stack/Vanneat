
// ---- Mock-up only: show the PDF and the chat message while the report is being written ----
// Not on the phone of the person who checks it.
let liveTimer, liveRun = 0;
async function showLive() {
  const run = ++liveRun;
  try {
    const { info, pdf } = await makeReport();
    if (run !== liveRun) return;
    showFileName();
    parent.postMessage({
      kind: "report", pdf, file: $("file-name").textContent, title: info.title, group: namesOf(groups),
      line: [info.project, info.number].filter(Boolean).join("  |  "), checker: asking()?.name,
    }, "*");
  } catch (err) { console.error(err); }
}
if (!addressed("check")) {
  addEventListener("message", ({ source, data }) => { // the buttons in the chat
    if (source !== parent) return;
    if (data?.kind === "correct") correct(data.id);
    if (data?.kind === "chat") fromChat(data.project);
    if (data?.kind === "history") openHistory();
  });
  import("./samples.js").then(({ photos }) => parent.postMessage({ kind: "samples", photos: [0, 1, 3].map((i) => photos[i]?.jpeg).filter(Boolean) }, "*"));
  window.addEventListener("mock-change", () => { clearTimeout(liveTimer); liveTimer = setTimeout(showLive, 350); });
  if (!addressed("continue")) setTimeout(showLive, 600); // the other device goes on with the same report
}
