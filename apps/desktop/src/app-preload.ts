import { contextBridge, ipcRenderer } from "electron";

// The app window can only ask for the settings to be shown; it never reads them.
contextBridge.exposeInMainWorld("lecit", {
  openSettings: () => ipcRenderer.invoke("settings:open"),
});
