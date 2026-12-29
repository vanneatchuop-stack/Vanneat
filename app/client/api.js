const tg = window.Telegram?.WebApp;

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

// Calls the server as the signed-in Telegram user. Errors carry the HTTP status.
export async function api(path, body = {}, { signal } = {}) {
  const res = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "x-init-data": tg.initData },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw failure(res.status, await res.text());
  return res;
}

const SILENT = 60; // seconds without progress: the connection is gone, even if the phone has not noticed
const ANSWER = 120; // seconds in which the server passes a report on

// Uploads a PDF or another file, and before it what the server has to know about it, as JSON. Without a PDF, this asks whether it has
// arrived. An error without a status means that there is no connection. This uses XMLHttpRequest because fetch cannot
// report upload progress.
export function upload(path, info, pdf, { onProgress, signal } = {}) {
  const json = new TextEncoder().encode(JSON.stringify(info));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const lost = () => reject(new Error("no connection"));
    let timer;
    const wait = (seconds) => {
      clearTimeout(timer);
      timer = setTimeout(() => xhr.abort(), seconds * 1000);
    };
    xhr.open("POST", `/api/${path}`);
    xhr.setRequestHeader("x-init-data", tg.initData);
    xhr.setRequestHeader("x-info-size", json.length);
    xhr.upload.onprogress = (e) => {
      wait(SILENT);
      if (e.lengthComputable) onProgress?.(Math.floor((e.loaded / e.total) * 100));
    };
    xhr.upload.onload = () => wait(ANSWER);
    xhr.onload = () => {
      if (xhr.status !== 200) return reject(failure(xhr.status, xhr.responseText));
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        lost(); // the page of a Wi-Fi that wants a login first
      }
    };
    xhr.onerror = xhr.onabort = lost;
    xhr.onloadend = () => clearTimeout(timer);
    signal?.addEventListener("abort", () => xhr.abort());
    wait(SILENT);
    xhr.send(new Blob(pdf ? [json, pdf] : [json]));
  });
}
