const tg = window.Telegram?.WebApp;

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

// Calls the server as the signed-in Telegram user. Errors carry the HTTP status.
export async function api(path, body = {}) {
  const res = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "x-init-data": tg.initData },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw failure(res.status, await res.text());
  return res;
}

// Uploads a report: its details as JSON, then the PDF. This uses XMLHttpRequest
// because fetch cannot report upload progress.
export function sendReport(info, pdf, onProgress) {
  const json = new TextEncoder().encode(JSON.stringify(info));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/report");
    xhr.setRequestHeader("x-init-data", tg.initData);
    xhr.setRequestHeader("x-info-size", json.length);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.floor((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status === 200 ? resolve(JSON.parse(xhr.responseText)) : reject(failure(xhr.status, xhr.responseText));
    xhr.onerror = () => reject(new Error("network error"));
    xhr.send(new Blob([json, pdf]));
  });
}
