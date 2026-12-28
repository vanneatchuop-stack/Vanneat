import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { t } from "./i18n.js";

// The list where the author chooses who checks and signs the report on their own phone.
const $ = (id) => document.getElementById(id);
const dialog = $("team");
let busy;
let handlers; // { choose(person), refused() }, where person is { id, name }, or null to sign on this phone

export function setUpTeam({ choose, refused }) {
  handlers = { choose };
  busy = busyPage(dialog, $("team-status"), {
    refused() {
      dialog.close();
      refused();
    },
  });
}

export function openTeam(chosen) {
  const list = $("team-list");
  list.replaceChildren(row(null, !chosen));
  dialog.showModal();
  busy("loading", async (isLatest) => {
    const { team } = await (await api("team")).json();
    if (!isLatest()) return null;
    list.append(...team.map((person) => row(person, person.id === chosen?.id)));
    return team.length ? null : "noTeam";
  }, { typing: true });
}

function row(person, isChosen) {
  const item = $("person-row").content.firstElementChild.cloneNode(true);
  const part = (kind) => item.querySelector(`.${kind}`);
  if (person) part("avatar").textContent = [...person.name][0].toUpperCase(); // instead of the phone
  part("name").textContent = person?.name ?? t("onThisPhone");
  part("about").textContent = person?.username ? `@${person.username}` : "";
  part("use").setAttribute("aria-pressed", isChosen);
  part("use").addEventListener("click", () => {
    dialog.close();
    handlers.choose(person && { id: person.id, name: person.name });
  });
  return item;
}

$("team-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) dialog.close(); // tapped outside
});
