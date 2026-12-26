import { once } from "node:events";
import { accessSync, constants, createWriteStream } from "node:fs";
import { createServer } from "node:net";
import { delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  safeStorage,
  shell,
  type UtilityProcess,
  utilityProcess,
} from "electron";
import {
  applyChange,
  type Change,
  type Cipher,
  changeFromEnv,
  computerImage,
  type Env,
  loadSaved,
  readEnvFile,
  serverEnv,
  type View,
  view,
  writeSaved,
} from "./settings.ts";
import { downloadImage, readStatus } from "./status.ts";

let server: UtilityProcess | undefined;
let window: BrowserWindow | undefined;
let settingsWindow: BrowserWindow | undefined;
let url: string | undefined;
let problem: string | undefined;
let port: number | undefined;

const bundled = (name: string) => join(import.meta.dirname, name);
const settingsFile = () => join(app.getPath("userData"), "settings.json");

// Without a system keychain (some Linux setups) keys are stored as they are, in a private file.
const cipher: Cipher = {
  encrypt: (text) =>
    safeStorage.isEncryptionAvailable()
      ? `keychain:${safeStorage.encryptString(text).toString("base64")}`
      : `plain:${text}`,
  decrypt: (stored) =>
    stored.startsWith("keychain:")
      ? safeStorage.decryptString(Buffer.from(stored.slice("keychain:".length), "base64"))
      : stored.slice("plain:".length),
};

/** The environment before saved settings: the shell's, plus the repository's .env in development. */
function baseEnv(): Env {
  const repository = app.isPackaged ? {} : readEnvFile(bundled("../../../.env"));
  return { ...process.env, ...repository };
}

// Apps opened from the dock miss the shell's PATH, which is where Docker lives.
const searchPath = () => [process.env.PATH, "/usr/local/bin", "/opt/homebrew/bin"].join(delimiter);

/** The bundled microVM program, where this machine can run it. Otherwise Docker is used. */
function microVm() {
  const root = app.isPackaged ? process.resourcesPath : bundled("../vendor");
  const msb = join(root, "microsandbox/bin/msb");
  try {
    accessSync(msb, constants.X_OK);
    if (process.platform === "linux") accessSync("/dev/kvm", constants.R_OK | constants.W_OK);
    return msb;
  } catch {
    return undefined;
  }
}

function machine() {
  const msb = microVm();
  const wanted = serverEnv(baseEnv(), loadSaved(settingsFile()), cipher, msb).LECIT_COMPUTER_IMAGE;
  const image = wanted || computerImage(baseEnv().LECIT_COMPUTER_IMAGE, msb);
  return { image, msb, path: searchPath() };
}

const loginSupported = () => app.isPackaged && process.platform !== "linux";

const currentView = (): View => ({
  ...view(baseEnv(), loadSaved(settingsFile()), safeStorage.isEncryptionAvailable()),
  login: loginSupported() ? app.getLoginItemSettings().openAtLogin : undefined,
  database:
    baseEnv().DATABASE_URL || loadSaved(settingsFile()).secrets.DATABASE_URL
      ? "Your own Postgres"
      : "Built in, in the app's data folder",
  problem,
});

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
  port ??= await freePort();
  const base = baseEnv();
  const env = {
    DATABASE_URL: `pglite:${join(data, "database")}`,
    ...serverEnv(base, loadSaved(settingsFile()), cipher, microVm()),
    PATH: searchPath(),
    LECIT_DATA: data,
    LECIT_MODELS: join(data, "models"),
    LECIT_WEB: bundled("web"),
    LECIT_MIGRATIONS: bundled("migrations"),
    COPILOTKIT_TELEMETRY_DISABLED: "true",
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
  window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 720,
    minHeight: 560,
    webPreferences: { preload: bundled("app-preload.cjs") },
  });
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

async function stopServer() {
  const child = server;
  if (!child) return;
  const { pid } = child;
  const exited = once(child, "exit");
  const force = setTimeout(() => pid && process.kill(pid, "SIGKILL"), 5000);
  child.kill();
  await exited;
  clearTimeout(force);
}

/** Starts the server and shows the app, or the settings with the reason it could not. */
async function launch() {
  try {
    url = await startServer();
    problem = undefined;
    if (window) await window.loadURL(url);
    else openWindow(url);
  } catch (error) {
    url = undefined;
    problem = error instanceof Error ? error.message : String(error);
    window?.close();
    openSettings();
  }
}

function openSettings() {
  if (settingsWindow) return settingsWindow.focus();
  settingsWindow = new BrowserWindow({
    width: 820,
    height: 600,
    minWidth: 640,
    minHeight: 480,
    title: "Settings",
    autoHideMenuBar: true,
    webPreferences: { preload: bundled("preload.cjs") },
  });
  settingsWindow.on("closed", () => {
    settingsWindow = undefined;
  });
  void settingsWindow.loadFile(bundled("settings.html"));
}

async function restart() {
  await stopServer();
  await launch();
  return currentView();
}

async function save(change: Change) {
  writeSaved(settingsFile(), applyChange(loadSaved(settingsFile()), change, cipher));
  return restart();
}

async function importEnv() {
  const { filePaths } = await dialog.showOpenDialog({
    message: "Choose a .env file",
    properties: ["openFile", "showHiddenFiles"],
  });
  const [file] = filePaths;
  return file ? save(changeFromEnv(readEnvFile(file), currentView())) : undefined;
}

// Only the settings page, loaded from the app's own files, may read or change settings.
function handle<T>(channel: string, run: (input: T) => unknown) {
  ipcMain.handle(`settings:${channel}`, (event, input: T) => {
    if (event.sender !== settingsWindow?.webContents) throw new Error("Not allowed.");
    return run(input);
  });
}

function setMenu() {
  const settings = { label: "Settings…", accelerator: "CmdOrCtrl+,", click: openSettings };
  const mac: MenuItemConstructorOptions = {
    label: app.name,
    submenu: [
      { role: "about" },
      { type: "separator" },
      settings,
      { type: "separator" },
      { role: "hide" },
      { role: "hideOthers" },
      { role: "unhide" },
      { type: "separator" },
      { role: "quit" },
    ],
  };
  const file: MenuItemConstructorOptions = {
    label: "File",
    submenu:
      process.platform === "darwin"
        ? [{ role: "close" }]
        : [settings, { role: "close" }, { role: "quit" }],
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [mac] : []),
      file,
      { role: "editMenu" },
      { role: "viewMenu" },
      { role: "windowMenu" },
    ]),
  );
}

async function start() {
  await app.whenReady();
  // A packaged app has the icon in its bundle; a development run shows Electron's without this.
  if (!app.isPackaged) app.dock?.setIcon(join(import.meta.dirname, "../build/icon.png"));
  setMenu();
  handle("read", currentView);
  handle("status", () => readStatus(url, machine()));
  handle("download", async () => {
    await downloadImage(machine());
    return restart();
  });
  handle("save", save);
  handle("import", importEnv);
  handle("restart", restart);
  handle("check", async () => {
    if (!url) return false;
    const headers = { "content-type": "application/json" };
    const response = await fetch(`${url}/api/watch`, { method: "POST", headers, body: "{}" });
    return response.ok;
  });
  handle("log", () => shell.openPath(join(app.getPath("userData"), "server.log")));
  handle("data", () => shell.openPath(app.getPath("userData")));
  handle("login", (openAtLogin: boolean) => {
    if (loginSupported()) app.setLoginItemSettings({ openAtLogin });
  });
  ipcMain.handle("settings:open", (event) => {
    if (event.sender === window?.webContents) openSettings();
  });
  await launch();
}

// One process owns the embedded database, so a second launch only raises the first.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => (window ?? settingsWindow)?.focus());
  app.on("activate", () => {
    if (window) return;
    if (url) openWindow(url);
    else openSettings();
  });
  // Lecit keeps watching its sources after the window closes on macOS.
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("will-quit", (event) => {
    if (!server) return;
    event.preventDefault();
    void stopServer().then(() => app.quit());
  });
  void start();
} else {
  app.quit();
}
