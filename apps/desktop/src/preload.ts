import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("lecit", {
  read: () => ipcRenderer.invoke("settings:read"),
  save: (change: unknown) => ipcRenderer.invoke("settings:save", change),
  importEnv: () => ipcRenderer.invoke("settings:import"),
});
