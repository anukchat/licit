import type { Change, View } from "../settings.ts";

declare const lecit: {
  read(): Promise<View>;
  save(change: Change): Promise<View | undefined>;
  importEnv(): Promise<View | undefined>;
};

const BROWSER_KEY = "CLOAKBROWSER_LICENSE_KEY";
const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = find<HTMLFormElement>("form");
const provider = find<HTMLSelectElement>("provider");
const model = find<HTMLInputElement>("model");
const key = find<HTMLInputElement>("key");
const computer = find<HTMLInputElement>("computer");
const browserKey = find<HTMLInputElement>("browser-key");
const remove = find<HTMLButtonElement>("remove");

let current: View;

const keyName = () => current.providers.find((item) => item.id === provider.value)?.key;

function status(name: string | undefined) {
  const source = name && current.keys[name];
  if (source === "saved") return "A key is saved. Type to replace it.";
  if (source === "env") return "A key is set in your environment. Type to override it.";
  return name ? "No key yet." : "Set this provider's key in your environment.";
}

function showKey() {
  const name = keyName();
  key.disabled = !name;
  key.value = "";
  find("key-hint").textContent = status(name);
  remove.hidden = !name || current.keys[name] !== "saved";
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
  browserKey.value = "";
  find("browser-hint").textContent =
    next.keys[BROWSER_KEY] === undefined
      ? "Without a key the computer uses Chromium."
      : status(BROWSER_KEY);
  find("storage").textContent = next.encrypted
    ? "Saved keys are encrypted with your system keychain."
    : "No system keychain was found, so saved keys are kept in a file only you can read.";
  const problem = find("problem");
  problem.hidden = !next.problem;
  problem.textContent = next.problem ?? "";
  showKey();
}

async function busy(work: () => Promise<View | undefined>) {
  const buttons = form.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  find("save").textContent = "Restarting…";
  try {
    const next = await work();
    if (next) show(next);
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
    secrets,
  };
}

provider.addEventListener("change", () => {
  model.value = "";
  showKey();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = keyName();
  const secrets: Record<string, string> = {};
  if (name && key.value.trim()) secrets[name] = key.value.trim();
  if (browserKey.value.trim()) secrets[BROWSER_KEY] = browserKey.value.trim();
  void busy(() => lecit.save(change(secrets)));
});

remove.addEventListener("click", () => {
  const name = keyName();
  if (name) void busy(() => lecit.save(change({ [name]: "" })));
});

find("import").addEventListener("click", () => void busy(() => lecit.importEnv()));

void lecit.read().then(show);
