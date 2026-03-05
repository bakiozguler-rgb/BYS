const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");

let mainWindow = null;

const DATA_ROOT = path.join(app.getPath("userData"), "data");

// =======================
// UTIL
// =======================
function todayString() {
  return new Date().toISOString().split("T")[0];
}

function ensureTodayFolder() {
  const dayPath = path.join(DATA_ROOT, todayString());
  if (!fs.existsSync(dayPath)) {
    fs.mkdirSync(dayPath, { recursive: true });
  }
  return dayPath;
}

function ensureFoldersRoot() {
  const foldersRoot = path.join(DATA_ROOT, "folders");
  if (!fs.existsSync(foldersRoot)) {
    fs.mkdirSync(foldersRoot, { recursive: true });
  }
  return foldersRoot;
}

// =======================
// MAIN WINDOW
// =======================
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 850,
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      sandbox: false
    },
  });

  mainWindow.loadFile(
    path.join(__dirname, "../renderer/index.html")
  );
}

// =======================
// GÜN SİSTEMİ IPC
// =======================
ipcMain.handle("list-today-files", () => {
  const dir = ensureTodayFolder();
  return fs.readdirSync(dir).filter(
    (f) =>
      !f.endsWith(".note.txt") &&
      !f.startsWith("_") &&
      fs.statSync(path.join(dir, f)).isFile()
  );
});

ipcMain.handle("add-file-from-pc", async () => {
  const res = await dialog.showOpenDialog({ properties: ["openFile"] });
  if (res.canceled) return null;

  const src = res.filePaths[0];
  const dest = path.join(ensureTodayFolder(), path.basename(src));
  fs.copyFileSync(src, dest);
  return path.basename(src);
});

ipcMain.handle("open-file", (_, fileName) => {
  shell.openPath(path.join(ensureTodayFolder(), fileName));
});

// =======================
// KLASÖR SİSTEMİ IPC
// =======================

ipcMain.handle("list-folders", (_, relativePath = "") => {
  const base = ensureFoldersRoot();
  const target = path.join(base, relativePath);

  if (!fs.existsSync(target)) return [];

  return fs.readdirSync(target)
    .filter(f =>
      fs.statSync(path.join(target, f)).isDirectory()
    )
    .map(name => ({
      name,
      path: path.join(relativePath, name)
    }));
});

ipcMain.handle("create-folder", (_, parentPath, name) => {
  const base = ensureFoldersRoot();
  const newPath = path.join(base, parentPath || "", name);

  if (!fs.existsSync(newPath)) {
    fs.mkdirSync(newPath, { recursive: true });
  }

  return true;
});

// =======================
// APP LIFECYCLE
// =======================
app.whenReady().then(createMainWindow);

app.on("window-all-closed", () => {
  app.quit();
});