import { setText } from "./i18n.js";

// For a page with a status line: runs one request at a time and explains a failure.
// The action returns the text to show afterwards: null, a key, or [key, ...args].
// errors gives the text for an HTTP status that has its own explanation.
export function busyPage(page, status, { refused, errors = {} }) {
  function say(message, isError = false) {
    if (message) setText(status, ...[message].flat());
    else status.replaceChildren();
    status.classList.toggle("error", isError);
  }

  return async function busy(message, action) {
    page.inert = true;
    say(message);
    try {
      say(await action());
    } catch (err) {
      console.error(err);
      if (err.status === 403) refused();
      say(errors[err.status] ?? "didNotWork", true);
    }
    page.inert = false;
  };
}
