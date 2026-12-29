import { api } from "./api.js";
import { busyPage } from "./busy.js";
import { lineName, setText, short, translate } from "./i18n.js";
import { chooseLines } from "./own-lines.js";

const $ = (id) => document.getElementById(id);
const save = $("save-project");
let busy;
let projects = [];
let handlers; // { confirmed(key, ...args), refused(), current(), use(project), onChange(projects), onLayer() }

export function setUpProjects(callbacks) {
  handlers = callbacks;
  busy = busyPage($("projects"), $("projects-status"), {
    refused: callbacks.refused,
    errors: { 409: "projectTaken", 410: "error410" },
  });
}

const toBase64 = (image) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([image]));
});
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

// A saved project, to fill in a report with
export async function openProject(id, { signal } = {}) {
  const project = await (await api("projects/open", { id }, { signal })).json();
  return { ...project, logos: project.logos.map(fromBase64), plan: project.plan ? fromBase64(project.plan) : null };
}

async function change(path, body) {
  ({ projects } = await (await api(path, body)).json());
  $("project-list").replaceChildren(...projects.map(row));
  handlers.onChange(projects);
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
  const { logos, plan, ...project } = handlers.current();
  await change("projects/save", { ...project, logos: await Promise.all(logos.map(toBase64)), plan: plan && (await toBase64(plan)) });
  return ["projectSaved", short(project.name)];
}));

function row({ id, name, location, groups, lines, mine }) {
  const item = $("project-row").content.firstElementChild.cloneNode(true);
  translate(item);
  const part = (kind) => item.querySelector(`.${kind}`);
  part("avatar").textContent = [...name][0].toUpperCase();
  part("name").textContent = name;
  part("about").textContent = [location, ...groups, lines.map((line) => lineName(line)).join(", ")].filter(Boolean).join("  |  ");
  part("use").addEventListener("click", () => busy("loading", async () => handlers.use(await openProject(id))));
  part("lines").hidden = part("remove").hidden = !mine;
  part("lines").addEventListener("click", () => {
    chooseLines(name, lines, (names) => busy("loading", async () => {
      await change("projects/lines", { id, lines: names });
      return ["projectSaved", short(name)];
    }));
    handlers.onLayer();
  });
  part("remove").addEventListener("click", async () => {
    if (!(await handlers.confirmed("confirmProject", short(name)))) return;
    busy("loading", async () => {
      await change("projects/remove", { id });
      return ["projectRemoved", short(name)];
    });
  });
  return item;
}
