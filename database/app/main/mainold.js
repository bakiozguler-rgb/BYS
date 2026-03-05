const { app, BrowserWindow } = require('electron');
const path = require('path');
const { createMenu } = require('./menuService');

let mainWindow;

function getTodayFolderName() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}_${m}_${d}`;
}

function ensureTodayFolder() {
  const baseDataPath = path.join(app.getPath("userData"), "data");
  const daysPath = path.join(baseDataPath, "gunler");

  if (!fs.existsSync(baseDataPath)) {
    fs.mkdirSync(baseDataPath);
  }

  if (!fs.existsSync(daysPath)) {
    fs.mkdirSync(daysPath);
  }

  const todayFolderName = getTodayFolderName();
  const todayPath = path.join(daysPath, todayFolderName);

  if (!fs.existsSync(todayPath)) {
    fs.mkdirSync(todayPath);
    fs.mkdirSync(path.join(todayPath, "dosyalar"));
    fs.mkdirSync(path.join(todayPath, "notlar"));

    fs.writeFileSync(
      path.join(todayPath, "meta.json"),
      JSON.stringify(
        {
          date: todayFolderName,
          createdAt: new Date().toISOString()
        },
        null,
        2
      )
    );
  }
}


function createWindow() {
  ensureTodayFolder();
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js')

    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  createMenu();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

const { ipcMain, dialog } = require("electron");
const fs = require("fs");

function getTodayFolder() {
  const d = new Date();
  const folderName = `${d.getFullYear()}_${String(d.getMonth()+1).padStart(2,'0')}_${String(d.getDate()).padStart(2,'0')}`;
  const basePath = path.join(app.getPath("documents"), "BelgeYonetimSistemi", folderName);

  if (!fs.existsSync(basePath)) {
    fs.mkdirSync(basePath, { recursive: true });
  }
  return basePath;
}


// Bilgisayardan dosya ekle
ipcMain.handle("add-file-from-pc", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"]
  });

  if (result.canceled) return null;

  const source = result.filePaths[0];
  const targetFolder = getTodayFolder();
  const target = path.join(targetFolder, path.basename(source));

  fs.copyFileSync(source, target);
  return path.basename(target);
});

// Günlük dosyaları getir
ipcMain.handle("get-today-files", () => {
  const folder = getTodayFolder();
  return fs.readdirSync(folder);
});

// Not kaydet
ipcMain.handle("save-note", (e, content) => {
  const folder = getTodayFolder();
  const d = new Date();
  const name = `not_${d.getFullYear()}_${d.getMonth()+1}_${d.getDate()}_${d.getHours()}_${d.getMinutes()}.txt`;
  fs.writeFileSync(path.join(folder, name), content, "utf8");
  return name;
});
