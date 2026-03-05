const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // Gün sistemi
  listTodayFiles: () => ipcRenderer.invoke("list-today-files"),
  addFileFromPC: () => ipcRenderer.invoke("add-file-from-pc"),
  openFile: (f) => ipcRenderer.invoke("open-file", f),

  // Klasör sistemi
  listFolders: (path) => ipcRenderer.invoke("list-folders", path),
  createFolder: (parent, name) =>
    ipcRenderer.invoke("create-folder", parent, name),
});