const MAX_PDF_BYTES = 20 * 1024 * 1024; // Telegram gives a bot no larger files
const MAX_INFO_BYTES = 1024 * 1024;

// Reads an upload: its details as JSON, x-info-size bytes long, followed by a PDF. Returns { info, pdf } or
// { refused }, the answer to something else.
export async function readUpload(request) {
  const refused = (status, reason) => ({ refused: new Response(reason, { status }) });
  const tooLarge = () => refused(413, "The report is too large. Use fewer photos.");
  const infoSize = Number(request.headers.get("x-info-size"));
  if (infoSize > MAX_INFO_BYTES || Number(request.headers.get("content-length")) > MAX_PDF_BYTES + MAX_INFO_BYTES) return tooLarge();
  const body = await request.arrayBuffer();
  const pdf = new Uint8Array(body).subarray(infoSize); // not a copy, because a report can have 20 MB
  if (pdf.byteLength > MAX_PDF_BYTES) return tooLarge();
  try {
    if (new TextDecoder().decode(pdf.subarray(0, 5)) !== "%PDF-") throw new Error("no PDF");
    return { info: JSON.parse(new TextDecoder().decode(body.slice(0, infoSize))), pdf };
  } catch {
    return refused(400, "That is not a report.");
  }
}
