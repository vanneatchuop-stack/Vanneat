import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { t, translate } from "./i18n.js";

const $ = (id) => document.getElementById(id);
let busy;
let handlers; // { confirmed(key, ...args), refused(), botName() }

export function setUpMembers(callbacks) {
  handlers = callbacks;
  busy = busyPage($("members"), $("members-status"), {
    refused: callbacks.refused,
    errors: { 400: "whoInvalid", 409: "whoKnown" },
  });
}

async function change(path, body) {
  const { members } = await (await api(path, body)).json();
  $("member-list").replaceChildren(...members.map(row));
  return members;
}

export function loadMembers() {
  $("member-list").replaceChildren();
  return busy("loading", async () => ((await change("members")).length ? null : "noMembers"));
}

function row({ id, userId, username, name }) {
  const item = $("member-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const handle = username && `@${username}`;
  const label = name || handle || `ID ${userId}`;
  item.querySelector(".name").textContent = label;
  item.querySelector(".avatar").textContent = name || username ? [...(name || username)][0].toUpperCase() : "#";
  item.classList.toggle("waiting", !name);
  // The bot only learns someone's name when they first open it.
  item.querySelector(".about").textContent = name
    ? [handle, `ID ${userId}`].filter(Boolean).join("  |  ")
    : t("notOpened");
  item.querySelector(".remove").addEventListener("click", async () => {
    if (!(await handlers.confirmed("confirmRemove", [...label].slice(0, 30).join("")))) return;
    busy("loading", async () => {
      await change("members/remove", { id });
      return ["memberRemoved", label];
    });
  });
  return item;
}

$("add-member").addEventListener("submit", (event) => {
  event.preventDefault();
  $("who").blur();
  busy("loading", async () => {
    await change("members/add", { who: $("who").value });
    $("who").value = "";
    return ["memberAdded", handlers.botName()];
  });
});
