
// ---- Mock-up only: show the PDF and the chat message while the report is being written ----
let liveTimer, liveRun = 0;
async function showLive() {
  const run = ++liveRun;
  try {
    const { info, pdf } = await makeReport(fields.title.value.trim() || t("title"));
    if (run !== liveRun) return;
    showFileName();
    parent.postMessage({
      kind: "report", pdf, file: $("file-name").textContent, title: info.title, group: group?.title ?? "",
      line: [info.project, info.number].filter(Boolean).join("  |  "),
    }, "*");
  } catch (err) { console.error(err); }
}
window.addEventListener("mock-change", () => { clearTimeout(liveTimer); liveTimer = setTimeout(showLive, 350); });
setTimeout(showLive, 600);
