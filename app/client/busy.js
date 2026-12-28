import { setText } from "./i18n.js";

// Shows on a button how far an upload is.
export const showProgress = (button) => (percent) =>
  (percent < 100 ? setText(button, "sendingPercent", percent) : setText(button, "sending"));

// For a page with a status line: runs one request at a time and explains a failure.
// The action returns the text to show afterwards: null, a key, or [key, ...args].
// errors gives the text for an HTTP status that has its own explanation.
export function busyPage(page, status, { refused, errors = {} }) {
  let latest = 0;

  function say(message, isError = false) {
    if (message) setText(status, ...[message].flat());
    else status.replaceChildren();
    status.classList.toggle("error", isError);
  }

  // With typing, the page stays usable, so a newer request can start before this one
  // has finished. The action can ask isLatest() whether its answer still counts.
  return async function busy(message, action, { typing = false } = {}) {
    const mine = ++latest;
    const isLatest = () => mine === latest;
    page.inert = !typing;
    say(message);
    let result;
    let failed = false;
    try {
      result = await action(isLatest);
    } catch (err) {
      console.error(err);
      if (err.status === 403) refused();
      result = errors[err.status] ?? "didNotWork";
      failed = true;
    }
    if (!isLatest()) return;
    say(result, failed);
    page.inert = false;
  };
}
