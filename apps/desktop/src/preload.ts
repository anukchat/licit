import { contextBridge, ipcRenderer } from "electron";

const call = (channel: string, input?: unknown) => ipcRenderer.invoke(`settings:${channel}`, input);

contextBridge.exposeInMainWorld("lecit", {
  read: () => call("read"),
  status: () => call("status"),
  save: (change: unknown) => call("save", change),
  importEnv: () => call("import"),
  checkNow: () => call("check"),
  restart: () => call("restart"),
  download: () => call("download"),
  openLog: () => call("log"),
  openData: () => call("data"),
  setLogin: (open: boolean) => call("login", open),
});
