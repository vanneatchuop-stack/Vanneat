import { directory } from "./directory.js";

const MAX_PDF_BYTES = 20 * 1024 * 1024; // Telegram gives a bot no larger files
const MAX_INFO_BYTES = 1024 * 1024;

// Reads an upload and lets handle(info, pdf) answer it, to the end, also if the phone loses the connection meanwhile. A
// phone that got no answer asks again with the same info.key: first without the PDF, and with it only if it has not
// arrived. It gets the first answer then, and nobody gets the report twice.
export async function receive(request, env, ctx, user, handle) {
  const { refused, info, pdf } = await readUpload(request);
  if (refused) return refused;
  const key = `${user.id}:${String(info?.key ?? crypto.randomUUID()).slice(0, 64)}`;
  const { answer, isBusy } = await directory(env).upload(key, Boolean(pdf));
  if (answer) return new Response(answer, { headers: { "content-type": "application/json" } });
  if (isBusy) return new Response("It is still being passed on.", { status: 425 });
  if (!pdf) return new Response("It has not arrived.", { status: 404 });
  const work = async () => {
    let given;
    try {
      given = await handle(info, pdf);
      return given;
    } finally {
      await directory(env).answerUpload(key, given?.ok ? await given.clone().text() : null);
    }
  };
  const done = work();
  ctx?.waitUntil(done);
  return done;
}

// An upload has its details as JSON, x-info-size bytes long, followed by a PDF. Returns { info, pdf }, where pdf is null
// if there is none, or { refused }, the answer to something else.
async function readUpload(request) {
  const refused = (status, reason) => ({ refused: new Response(reason, { status }) });
  const tooLarge = () => refused(413, "The report is too large. Use fewer photos.");
  const infoSize = Number(request.headers.get("x-info-size"));
  if (infoSize > MAX_INFO_BYTES || Number(request.headers.get("content-length")) > MAX_PDF_BYTES + MAX_INFO_BYTES) return tooLarge();
  const body = await request.arrayBuffer();
  const pdf = new Uint8Array(body).subarray(infoSize); // not a copy, because a report can have 20 MB
  if (pdf.byteLength > MAX_PDF_BYTES) return tooLarge();
  try {
    if (pdf.byteLength && new TextDecoder().decode(pdf.subarray(0, 5)) !== "%PDF-") throw new Error("no PDF");
    return { info: JSON.parse(new TextDecoder().decode(body.slice(0, infoSize))), pdf: pdf.byteLength ? pdf : null };
  } catch {
    return refused(400, "That is not a report.");
  }
}
