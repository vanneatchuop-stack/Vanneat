import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { setText } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const save = $("save-project");
let busy;
let projects = [];
let handlers; // { confirmed(key, ...args), refused(), current(), use(project) }

export function setUpProjects(callbacks) {
  handlers = callbacks;
  busy = busyPage($("projects"), $("projects-status"), {
    refused: callbacks.refused,
    errors: { 409: "projectTaken", 410: "error410" },
  });
}

const toBase64 = (png) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([png]));
});
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

// A saved project, to fill in a report with
export async function openProject(id) {
  const project = await (await api("projects/open", { id })).json();
  return { ...project, logos: project.logos.map(fromBase64) };
}

const short = (name) => ([...name].length > 30 ? `${[...name].slice(0, 30).join("")}…` : name);

async function change(path, body) {
  ({ projects } = await (await api(path, body)).json());
  $("project-list").replaceChildren(...projects.map(row));
  showSave();
}

export function loadProjects() {
  $("project-list").replaceChildren();
  save.hidden = true;
  return busy("loading", async () => {
    await change("projects");
    return projects.length ? null : "noProjects";
  });
}

// The button that saves the project of the report, or its changes.
function showSave() {
  const { name } = handlers.current();
  const earlier = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
  save.hidden = !name || (earlier && !earlier.mine);
  setText(save, earlier ? "updateProject" : "saveProject", short(name));
  $("name-first").hidden = Boolean(name);
}

save.addEventListener("click", () => busy("loading", async () => {
  const { logos, ...project } = handlers.current();
  await change("projects/save", { ...project, logos: await Promise.all(logos.map(toBase64)) });
  return ["projectSaved", short(project.name)];
}));

function row({ id, name, location, groups, mine }) {
  const item = $("project-row").content.firstElementChild.cloneNode(true);
  const part = (kind) => item.querySelector(`.${kind}`);
  part("avatar").textContent = [...name][0].toUpperCase();
  part("name").textContent = name;
  part("about").textContent = [location, ...groups].filter(Boolean).join("  |  ");
  part("use").addEventListener("click", () => busy("loading", async () => handlers.use(await openProject(id))));
  part("remove").hidden = !mine;
  setText(part("remove"), "remove");
  part("remove").addEventListener("click", async () => {
    if (!(await handlers.confirmed("confirmProject", short(name)))) return;
    busy("loading", async () => {
      await change("projects/remove", { id });
      return ["projectRemoved", short(name)];
    });
  });
  return item;
}
