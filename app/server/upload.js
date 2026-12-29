import { MAX_FILE } from "../shared/draft-file.js";
import { directory } from "./directory.js";

const MAX_INFO_BYTES = 1024 * 1024;

// Reads an upload and lets handle(info, pdf) answer it, to the end, also if the phone loses the connection meanwhile. A
// phone that got no answer asks again with the same info.key: first without the PDF, and with it only if it has not
// arrived. It gets the first answer then, and nobody gets the report twice.
export async function receive(request, env, ctx, user, handle) {
  const { refused, info, file: pdf } = await readUpload(request, "%PDF-");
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

// An upload has its details as JSON, x-info-size bytes long, followed by a file that begins with start. Returns
// { info, file }, where file is null if there is none, or { refused }, the answer to something else.
export async function readUpload(request, start) {
  const refused = (status, reason) => ({ refused: new Response(reason, { status }) });
  const tooLarge = () => refused(413, "The report is too large. Use fewer photos.");
  const infoSize = Number(request.headers.get("x-info-size"));
  if (infoSize > MAX_INFO_BYTES || Number(request.headers.get("content-length")) > MAX_FILE + MAX_INFO_BYTES) return tooLarge();
  const body = await request.arrayBuffer();
  const file = new Uint8Array(body).subarray(infoSize); // not a copy, because a report can have 20 MB
  if (file.byteLength > MAX_FILE) return tooLarge();
  try {
    if (file.byteLength && new TextDecoder().decode(file.subarray(0, start.length)) !== start) throw new Error("another file");
    return { info: JSON.parse(new TextDecoder().decode(body.slice(0, infoSize))), file: file.byteLength ? file : null };
  } catch {
    return refused(400, "That is not a report.");
  }
}
