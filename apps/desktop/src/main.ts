import { once } from "node:events";
import { createWriteStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  shell,
  type UtilityProcess,
  utilityProcess,
} from "electron";

const SETTINGS_TEMPLATE = `# Lecit settings. Save, then quit and reopen Lecit.
# Name a model as provider/model and give that provider's key.
# LECIT_MODEL=anthropic/<model-id>
# ANTHROPIC_API_KEY=

# Optional: the agent's own computer. Needs Docker and the lecit-computer image.
# LECIT_COMPUTER_IMAGE=lecit-computer
`;

let server: UtilityProcess | undefined;
let window: BrowserWindow | undefined;
let url: string | undefined;

const bundled = (name: string) => join(import.meta.dirname, name);

function settingsFile() {
  const file = join(app.getPath("userData"), "settings.txt");
  if (!existsSync(file)) writeFileSync(file, SETTINGS_TEMPLATE, { mode: 0o600 });
  return file;
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  if (!address || typeof address === "string") throw new Error("No free port.");
  return address.port;
}

async function startServer() {
  const data = app.getPath("userData");
  const port = await freePort();
  // Apps opened from the dock miss the shell's PATH, which is where Docker lives.
  const path = [process.env.PATH, "/usr/local/bin", "/opt/homebrew/bin"].join(delimiter);
  const env = {
    ...process.env,
    PATH: path,
    DATABASE_URL: `pglite:${join(data, "database")}`,
    LECIT_DATA: data,
    LECIT_WEB: bundled("web"),
    LECIT_MIGRATIONS: bundled("migrations"),
    COPILOTKIT_TELEMETRY_DISABLED: "true",
    ...parseEnv(readFileSync(settingsFile(), "utf8")),
    HOST: "127.0.0.1",
    PORT: String(port),
  };

  const child = utilityProcess.fork(bundled("server.mjs"), [], { env, stdio: "pipe" });
  server = child;
  const log = createWriteStream(join(data, "server.log"));
  let errors = "";
  child.stdout?.pipe(log, { end: false });
  child.stderr?.pipe(log, { end: false });
  child.stderr?.on("data", (chunk) => {
    errors = (errors + chunk).slice(-2000);
  });
  let exited = false;
  child.once("exit", () => {
    exited = true;
    server = undefined;
  });

  const origin = `http://127.0.0.1:${port}`;
  while (!exited) {
    if (
      await fetch(`${origin}/api/matters`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return origin;
    await sleep(100);
  }
  const reason = errors.split("\n").filter((line) => !/^\s+at |^Node\.js /.test(line));
  throw new Error(reason.join("\n").trim() || "The server stopped without saying why.");
}

function openWindow(origin: string) {
  window = new BrowserWindow({ width: 1280, height: 840, minWidth: 720, minHeight: 560 });
  const outside = (target: string) => {
    if (/^https?:/.test(target)) void shell.openExternal(target);
  };
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    outside(target);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, target) => {
    if (new URL(target).origin === origin) return;
    event.preventDefault();
    outside(target);
  });
  window.on("closed", () => {
    window = undefined;
  });
  void window.loadURL(origin);
}

function setMenu() {
  const settings = {
    label: "Settings File…",
    accelerator: "CmdOrCtrl+,",
    click: () => void shell.openPath(settingsFile()),
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
      { label: "File", submenu: [settings, { role: "close" }, { role: "quit" }] },
      { role: "editMenu" },
      { role: "viewMenu" },
      { role: "windowMenu" },
    ]),
  );
}

async function start() {
  await app.whenReady();
  setMenu();
  try {
    url = await startServer();
    openWindow(url);
  } catch (error) {
    const { response } = await dialog.showMessageBox({
      type: "error",
      message: "Lecit could not start",
      detail: error instanceof Error ? error.message : String(error),
      buttons: ["Open settings", "Quit"],
    });
    if (response === 0) await shell.openPath(settingsFile());
    app.quit();
  }
}

// One process owns the embedded database, so a second launch only raises the first.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => window?.focus());
  app.on("activate", () => {
    if (!window && url) openWindow(url);
  });
  // Lecit keeps watching its sources after the window closes on macOS.
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("will-quit", (event) => {
    if (!server) return;
    event.preventDefault();
    const { pid } = server;
    const force = setTimeout(() => pid && process.kill(pid, "SIGKILL"), 5000);
    server.once("exit", () => {
      clearTimeout(force);
      app.quit();
    });
    server.kill();
  });
  void start();
} else {
  app.quit();
}
