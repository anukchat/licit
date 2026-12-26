import type { Change, View } from "../settings.ts";
import type { Computer, Status } from "../status.ts";

declare const lecit: {
  read(): Promise<View>;
  status(): Promise<Status>;
  save(change: Change): Promise<View>;
  importEnv(): Promise<View | undefined>;
  checkNow(): Promise<boolean>;
  restart(): Promise<View>;
  download(): Promise<View>;
  openLog(): Promise<void>;
  openData(): Promise<void>;
  setLogin(open: boolean): Promise<void>;
};

const BROWSER_KEY = "CLOAKBROWSER_LICENSE_KEY";
const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = find<HTMLFormElement>("form");
const provider = find<HTMLSelectElement>("provider");
const model = find<HTMLInputElement>("model-id");
const key = find<HTMLInputElement>("key");
const computer = find<HTMLInputElement>("use-computer");
const library = find<HTMLInputElement>("use-library");
const databaseUrl = find<HTMLInputElement>("database-url");
const jevKey = find<HTMLInputElement>("jev-key");
const removeDatabase = find<HTMLButtonElement>("remove-database");
const browserKey = find<HTMLInputElement>("browser-key");
const watch = find<HTMLSelectElement>("watch");
const login = find<HTMLInputElement>("login");
const remove = find<HTMLButtonElement>("remove");
const tabs = document.querySelectorAll<HTMLButtonElement>("nav button");
const EDITABLE = ["model", "library", "computer", "monitoring"];
const MACHINE: Record<Computer, string> = {
  ready: "Ready.",
  "no-docker": "Unavailable: Docker is not running. Lecit works without it.",
  "no-image": "Unavailable: the computer is not downloaded or built. Lecit works without it.",
};

let current: View;

const keyName = () => current.providers.find((item) => item.id === provider.value)?.key;

function open(section: string) {
  for (const tab of tabs) {
    const chosen = tab.dataset.section === section;
    if (chosen) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
    find(tab.dataset.section ?? "").hidden = !chosen;
  }
  find("footer").hidden = !EDITABLE.includes(section);
}

function source(name: string | undefined) {
  const from = name && current.keys[name];
  if (from === "saved") return "A key is saved. Type to replace it.";
  if (from === "env") return "A key is set in your environment. Type to override it.";
  return name ? "No key yet." : "Set this provider's key in your environment.";
}

function showKey() {
  const name = keyName();
  key.disabled = !name;
  key.value = "";
  find("key-hint").textContent = source(name);
  remove.hidden = !name || current.keys[name] !== "saved";
}

async function showStatus() {
  const status = await lecit.status();
  find("state").textContent = status.running ? "Running" : "Stopped";
  find("matters").textContent = String(status.matters);
  find("sources").textContent = status.lastRead
    ? `${status.sources}, last new version ${new Date(status.lastRead).toLocaleString()}`
    : String(status.sources);
  const how = status.microVm ? "Runs in its own small virtual machine. " : "Runs in Docker. ";
  find("machine-hint").textContent = how + MACHINE[status.computer];
  find("download").hidden = !status.microVm || status.computer !== "no-image";
  find("machine").textContent = current.computer ? MACHINE[status.computer] : "Turned off";
}

function show(next: View) {
  current = next;
  const [id = "", ...rest] = next.model.split("/");
  const known = next.providers.map((item) => new Option(item.name, item.id));
  const other = id && !next.providers.some((item) => item.id === id);
  provider.replaceChildren(...known, ...(other ? [new Option(id, id)] : []));
  if (id) provider.value = id;
  model.value = rest.join("/");
  computer.checked = next.computer;
  library.checked = next.library;
  databaseUrl.value = "";
  jevKey.value = "";
  find("database-hint").textContent = next.keys.DATABASE_URL
    ? "An address is set. Type to replace it."
    : "Built in, unless you enter a postgres:// address.";
  removeDatabase.hidden = next.keys.DATABASE_URL !== "saved";
  find("jev-hint").textContent = next.keys.JEV_API_KEY
    ? source("JEV_API_KEY")
    : "Without a key, search results are not reordered or checked by Jev.";
  browserKey.value = "";
  find("browser-hint").textContent =
    next.keys[BROWSER_KEY] === undefined
      ? "Without a key the computer uses Chromium."
      : source(BROWSER_KEY);
  const schedules = next.schedules.map((item) => new Option(item.name, item.cron));
  const custom = !next.schedules.some((item) => item.cron === next.watch);
  watch.replaceChildren(
    ...schedules,
    ...(custom ? [new Option(`Custom (${next.watch})`, next.watch)] : []),
  );
  watch.value = next.watch;
  find("current-model").textContent = next.model || "Not set";
  find("database").textContent = next.database ?? "";
  find("login-row").hidden = next.login === undefined;
  login.checked = next.login ?? false;
  find("storage").textContent = next.encrypted
    ? "Saved keys are encrypted with your system keychain."
    : "No system keychain was found, so saved keys are kept in a file only you can read.";
  const problem = find("problem");
  problem.hidden = !next.problem;
  problem.textContent = next.problem ?? "";
  showKey();
  void showStatus();
}

async function busy(work: () => Promise<View | undefined>) {
  const buttons = form.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  find("state").textContent = "Restarting…";
  find("save").textContent = "Restarting…";
  try {
    const next = await work();
    if (next) show(next);
    else void showStatus();
  } catch (error) {
    const problem = find("problem");
    problem.hidden = false;
    problem.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    for (const button of buttons) button.disabled = false;
    find("save").textContent = "Save and restart";
  }
}

function change(secrets: Record<string, string>): Change {
  return {
    model: `${provider.value}/${model.value.trim()}`,
    computer: computer.checked,
    library: library.checked,
    watch: watch.value,
    secrets,
  };
}

for (const tab of tabs) tab.addEventListener("click", () => open(tab.dataset.section ?? ""));

provider.addEventListener("change", () => {
  model.value = "";
  showKey();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!model.value.trim()) {
    open("model");
    model.focus();
    return;
  }
  const name = keyName();
  const secrets: Record<string, string> = {};
  if (name && key.value.trim()) secrets[name] = key.value.trim();
  if (browserKey.value.trim()) secrets[BROWSER_KEY] = browserKey.value.trim();
  if (databaseUrl.value.trim()) secrets.DATABASE_URL = databaseUrl.value.trim();
  if (jevKey.value.trim()) secrets.JEV_API_KEY = jevKey.value.trim();
  void busy(() => lecit.save(change(secrets)));
});

remove.addEventListener("click", () => {
  const name = keyName();
  if (name) void busy(() => lecit.save(change({ [name]: "" })));
});

removeDatabase.addEventListener(
  "click",
  () => void busy(() => lecit.save(change({ DATABASE_URL: "" }))),
);
find("import").addEventListener("click", () => void busy(() => lecit.importEnv()));
find("restart").addEventListener("click", () => void busy(() => lecit.restart()));
find("download").addEventListener("click", () => {
  find("machine-hint").textContent = "Downloading. This can take several minutes.";
  void busy(() => lecit.download());
});
find("open-log").addEventListener("click", () => void lecit.openLog());
find("open-data").addEventListener("click", () => void lecit.openData());
login.addEventListener("change", () => void lecit.setLogin(login.checked));
find("check").addEventListener("click", async () => {
  const started = await lecit.checkNow();
  find("check-result").textContent = started ? "Check started." : "Lecit is not running.";
});

void lecit.read().then((view) => {
  show(view);
  // Without a model there is nothing to look at yet, so start where it is set.
  if (view.problem) open("model");
});
