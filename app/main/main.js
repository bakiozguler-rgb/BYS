const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
let mammoth = null;
try { mammoth = require("mammoth"); } catch (e) { }

// ── CURSOR KİLİTLENME KÖK ÇÖZÜMÜ (Windows) ─────────────────────────────────
// Electron'da Windows'un pencere occlusion hesaplaması, context menu veya
// dialog kapandıktan sonra webContents'in focus'unu kalıcı olarak kaybetmesine
// neden olabiliyor. Bu switch bunu devre dışı bırakır.
if (process.platform === "win32") {
  app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
}
// GPU process restart'ın neden olduğu focus kayıplarını önle
app.commandLine.appendSwitch("disable-renderer-backgrounding");

let win = null;
let folderWins = [];        // Birden çok klasör penceresi
let folderWin = null;      // Alias → son açılan (geriye uyumluluk)
let pendingTransfer = null;  // tekli (geriye uyumluluk)
let pendingTransfers = [];    // çoklu transfer listesi

// ==========================
// WINDOW
// ==========================
function createWindow() {
  win = new BrowserWindow({
    width: 1300,
    height: 850,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      sandbox: false
    }
  });

  // Menü çubuğunu tamamen kaldır (File Edit View vs.)
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  win.setAutoHideMenuBar(true);

  // Program tam ekran (maximize) açılsın
  win.maximize();

  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  // win.webContents.openDevTools(); // Geliştirme modunda açmak için yorum satırını kaldırın
  // Ana pencere kapanınca tüm klasör pencerelerini de kapat
  win.on("closed", () => {
    folderWins.forEach(w => { try { if (!w.isDestroyed()) w.close(); } catch (e) { } });
    folderWins = []; folderWin = null; win = null;
  });

  // ── CURSOR KİLİTLENME KÖK ÇÖZÜMÜ ──────────────────────────────────────
  // Electron'da menu.popup() / dialog kapandıktan sonra BrowserWindow focus
  // alsa bile webContents focus almayabiliyor.  win.on("focus") + app seviyesi
  // event ile webContents.focus() zorlanıyor.
  win.on("focus", () => {
    setTimeout(() => {
      if (win && !win.isDestroyed() && win.isFocused())
        win.webContents.focus();
    }, 60);
  });
  // Renderer process input beklerken de focus'u zorla
  win.webContents.on("before-input-event", () => {
    // Sadece focus yoksa müdahale et
    if (win && !win.isDestroyed() && !win.webContents.isFocused()) {
      win.webContents.focus();
    }
  });
  app.on("browser-window-focus", (_ev, bw) => {
    if (bw === win) {
      setTimeout(() => {
        if (win && !win.isDestroyed()) win.webContents.focus();
      }, 80);
    }
  });
  // Context menu kapatıldıktan sonra focus iade et
  win.webContents.on("context-menu", () => {
    setTimeout(() => {
      if (win && !win.isDestroyed()) win.webContents.focus();
    }, 120);
  });
}


// ==========================
// APP EVENTS
// ==========================
app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Kapanırken otomatik yedek
app.on("before-quit", () => {
  try {
    const s = readBackupSettings();
    if (!s.autoOnClose) return;
    console.log("🟢 [BACKUP] Kapanış yedeği alınıyor...");
    doBackup(s);
  } catch (e) {
    console.error("🔴 [BACKUP] Kapanış yedeği başarısız:", e);
  }
});

// Uygulama açılışında periyodik yedek kontrolü
app.whenReady().then(() => {
  setTimeout(() => {
    try {
      const s = readBackupSettings();
      if (!s.periodic || s.periodic === "never") return;

      const today = new Date().toISOString().split("T")[0];
      const lastDate = s.lastBackup ? new Date(s.lastBackup) : null;
      const now = new Date();
      let shouldBackup = false;

      if (!lastDate) {
        shouldBackup = true;
      } else if (s.periodic === "daily") {
        shouldBackup = s.lastBackup !== today;
      } else if (s.periodic === "weekly") {
        const diffDays = Math.floor((now - lastDate) / (1000 * 60 * 60 * 24));
        shouldBackup = diffDays >= 7;
      }

      if (shouldBackup) {
        console.log("🟢 [BACKUP] Periyodik yedek alınıyor...");
        const result = doBackup(s);
        if (win && win.webContents && result.success) {
          win.webContents.send("backup-auto-done", result);
        }
      }
    } catch (e) {
      console.error("🔴 [BACKUP] Periyodik yedek hatası:", e);
    }
  }, 5000); // Pencere açıldıktan 5 sn sonra kontrol et
});

// ==========================
// DATA ROOT
// ==========================
const DATA_ROOT = path.join(app.getPath("userData"), "data");

// ==========================
// BACKUP (YEDEKLEME) SİSTEMİ
// ==========================

const BACKUP_SETTINGS_FILE = path.join(DATA_ROOT, "_backup_settings.json");

function ensureBackupSettings() {
  if (!fs.existsSync(DATA_ROOT)) fs.mkdirSync(DATA_ROOT, { recursive: true });
  if (!fs.existsSync(BACKUP_SETTINGS_FILE)) {
    const defaults = {
      backupDir: path.join(app.getPath("userData"), "yedekler"),
      keepCount: 7,
      autoOnClose: true,
      periodic: "weekly",  // "never" | "daily" | "weekly"
      lastBackup: null
    };
    fs.writeFileSync(BACKUP_SETTINGS_FILE, JSON.stringify(defaults, null, 2));
  }
}

function readBackupSettings() {
  ensureBackupSettings();
  try { return JSON.parse(fs.readFileSync(BACKUP_SETTINGS_FILE, "utf8")); }
  catch { return {}; }
}

function writeBackupSettings(s) {
  ensureBackupSettings();
  fs.writeFileSync(BACKUP_SETTINGS_FILE, JSON.stringify(s, null, 2));
}

// Dizini özyinelemeli kopyala
function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

// Dizin boyutunu hesapla (byte)
function getDirSize(dir) {
  if (!fs.existsSync(dir)) return 0;
  let size = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      size += entry.isDirectory() ? getDirSize(full) : fs.statSync(full).size;
    }
  } catch { }
  return size;
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

// Yedek al
function doBackup(settings) {
  const s = settings || readBackupSettings();
  const dir = s.backupDir || path.join(app.getPath("userData"), "yedekler");

  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}-${String(now.getSeconds()).padStart(2, "0")}`;
  const dest = path.join(dir, `yedek_${stamp}`);

  console.log("🟢 [BACKUP] Yedek alınıyor:", dest);
  copyDirRecursive(DATA_ROOT, dest);

  // Eski yedekleri temizle
  const keep = s.keepCount || 7;
  const all = fs.readdirSync(dir)
    .filter(n => n.startsWith("yedek_"))
    .map(n => ({ name: n, time: fs.statSync(path.join(dir, n)).mtimeMs }))
    .sort((a, b) => b.time - a.time);

  if (all.length > keep) {
    all.slice(keep).forEach(item => {
      try { fs.rmSync(path.join(dir, item.name), { recursive: true, force: true }); }
      catch (e) { console.error("🔴 [BACKUP] Eski yedek silinemedi:", e); }
    });
    console.log(`✅ [BACKUP] ${all.length - keep} eski yedek silindi`);
  }

  // lastBackup güncelle
  const today = now.toISOString().split("T")[0];
  const newS = { ...s, lastBackup: today };
  writeBackupSettings(newS);

  const size = getDirSize(dest);
  console.log(`✅ [BACKUP] Yedek tamamlandı: ${formatSize(size)}`);
  return { success: true, name: path.basename(dest), size: formatSize(size), date: stamp };
}

// IPC: Yedek ayarlarını getir
ipcMain.handle("backup-get-settings", () => {
  return readBackupSettings();
});

// IPC: Yedek ayarlarını kaydet
ipcMain.handle("backup-save-settings", (_, settings) => {
  // backupDir değiştiyse yeni klasörü oluştur
  if (settings.backupDir && !fs.existsSync(settings.backupDir)) {
    fs.mkdirSync(settings.backupDir, { recursive: true });
  }
  writeBackupSettings(settings);
  return true;
});

// IPC: Şimdi yedekle
ipcMain.handle("backup-now", () => {
  try { return doBackup(); }
  catch (e) {
    console.error("🔴 [BACKUP] Hata:", e);
    return { success: false, error: e.message };
  }
});

// IPC: Yedek klasörü seç
ipcMain.handle("backup-choose-dir", async () => {
  const res = await dialog.showOpenDialog(win, {
    title: "Yedek Klasörü Seç",
    properties: ["openDirectory", "createDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

// IPC: Bulut klasörlerini otomatik tespit et
ipcMain.handle("backup-detect-cloud", () => {
  const home = app.getPath("home");
  const username = path.basename(home);
  const platform = process.platform;
  const found = [];

  const candidates = [];

  if (platform === "win32") {
    // OneDrive — birden fazla hesap olabilir
    const oneDriveEnv = process.env.OneDrive || process.env.OneDriveConsumer;
    if (oneDriveEnv) candidates.push({ name: "OneDrive", icon: "☁️", path: oneDriveEnv });

    // OneDrive İş hesabı
    const oneDriveBiz = process.env.OneDriveCommercial;
    if (oneDriveBiz) candidates.push({ name: "OneDrive İş", icon: "🏢", path: oneDriveBiz });

    // Google Drive (Drive for Desktop)
    for (const drive of ["C", "D", "E", "F", "G"]) {
      const gdrive = `${drive}:\\My Drive`;
      const gdrive2 = path.join("C:\\Users", username, "Google Drive");
      if (fs.existsSync(gdrive)) candidates.push({ name: "Google Drive", icon: "🟢", path: gdrive });
      if (fs.existsSync(gdrive2)) candidates.push({ name: "Google Drive", icon: "🟢", path: gdrive2 });
    }

    // Dropbox
    const dropboxInfo = path.join(process.env.APPDATA || "", "Dropbox", "info.json");
    if (fs.existsSync(dropboxInfo)) {
      try {
        const info = JSON.parse(fs.readFileSync(dropboxInfo, "utf8"));
        const dbPath = info.personal?.path || info.business?.path;
        if (dbPath) candidates.push({ name: "Dropbox", icon: "📦", path: dbPath });
      } catch { }
    }
    // Dropbox fallback
    const dbFallback = path.join(home, "Dropbox");
    if (fs.existsSync(dbFallback)) candidates.push({ name: "Dropbox", icon: "📦", path: dbFallback });

  } else if (platform === "darwin") {
    // iCloud Drive
    const icloud = path.join(home, "Library", "Mobile Documents", "com~apple~CloudDocs");
    if (fs.existsSync(icloud)) candidates.push({ name: "iCloud Drive", icon: "🍎", path: icloud });

    // OneDrive (Mac)
    const onedriveMac = path.join(home, "OneDrive");
    if (fs.existsSync(onedriveMac)) candidates.push({ name: "OneDrive", icon: "☁️", path: onedriveMac });

    // Google Drive (Mac)
    const gdriveMac = path.join(home, "Google Drive");
    if (fs.existsSync(gdriveMac)) candidates.push({ name: "Google Drive", icon: "🟢", path: gdriveMac });

    // Dropbox (Mac)
    const dropboxMac = path.join(home, "Dropbox");
    if (fs.existsSync(dropboxMac)) candidates.push({ name: "Dropbox", icon: "📦", path: dropboxMac });

  } else {
    // Linux
    const gdriveLin = path.join(home, "Google Drive");
    if (fs.existsSync(gdriveLin)) candidates.push({ name: "Google Drive", icon: "🟢", path: gdriveLin });

    const dropboxLin = path.join(home, "Dropbox");
    if (fs.existsSync(dropboxLin)) candidates.push({ name: "Dropbox", icon: "📦", path: dropboxLin });
  }

  // Tekrar eden yolları filtrele
  const seen = new Set();
  for (const c of candidates) {
    if (!seen.has(c.path) && fs.existsSync(c.path)) {
      seen.add(c.path);
      found.push(c);
    }
  }

  console.log("🟢 [BACKUP] Tespit edilen bulut klasörleri:", found.map(f => f.name));
  return found;
});

// IPC: Yedek listesi
ipcMain.handle("backup-list", () => {
  const s = readBackupSettings();
  const dir = s.backupDir || path.join(app.getPath("userData"), "yedekler");
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir)
    .filter(n => n.startsWith("yedek_"))
    .map(n => {
      const full = path.join(dir, n);
      const stat = fs.statSync(full);
      return {
        name: n,
        date: stat.mtime.toLocaleString("tr-TR"),
        mtime: stat.mtimeMs,
        size: formatSize(getDirSize(full)),
        path: full
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
});

// IPC: Yedeği geri yükle
ipcMain.handle("backup-restore", async (_, backupName) => {
  const s = readBackupSettings();
  const dir = s.backupDir || path.join(app.getPath("userData"), "yedekler");
  const backupDir = path.join(dir, backupName);

  if (!fs.existsSync(backupDir)) return { success: false, error: "Yedek bulunamadı" };

  try {
    // Geri yüklemeden önce mevcut veriyi geçici yedeğe al
    const safeStamp = `geri_yukle_oncesi_${Date.now()}`;
    const safeBackup = path.join(dir, safeStamp);
    copyDirRecursive(DATA_ROOT, safeBackup);

    // DATA_ROOT içeriğini temizle (klasörün kendisini silmeden)
    for (const entry of fs.readdirSync(DATA_ROOT)) {
      const full = path.join(DATA_ROOT, entry);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) fs.rmSync(full, { recursive: true, force: true });
      else fs.unlinkSync(full);
    }

    // Yedeği geri kopyala
    for (const entry of fs.readdirSync(backupDir, { withFileTypes: true })) {
      const s2 = path.join(backupDir, entry.name);
      const d2 = path.join(DATA_ROOT, entry.name);
      if (entry.isDirectory()) copyDirRecursive(s2, d2);
      else fs.copyFileSync(s2, d2);
    }

    console.log("✅ [BACKUP] Geri yükleme tamamlandı:", backupName);
    return { success: true };
  } catch (e) {
    console.error("🔴 [BACKUP] Geri yükleme hatası:", e);
    return { success: false, error: e.message };
  }
});

// IPC: Programı yeniden başlat
ipcMain.handle("backup-relaunch", () => {
  app.relaunch();
  app.quit();
});

// IPC: Yedeği sil
ipcMain.handle("backup-delete", (_, backupName) => {
  const s = readBackupSettings();
  const dir = s.backupDir || path.join(app.getPath("userData"), "yedekler");
  const backupDir = path.join(dir, backupName);
  try {
    fs.rmSync(backupDir, { recursive: true, force: true });
    return true;
  } catch (e) {
    console.error("🔴 [BACKUP] Silme hatası:", e);
    return false;
  }
});

// IPC: Yedek klasörünü Explorer/Finder'da aç
ipcMain.handle("backup-open-dir", () => {
  const s = readBackupSettings();
  const dir = s.backupDir || path.join(app.getPath("userData"), "yedekler");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
  return true;
});



function ensureDayFolder(date) {
  const dir = path.join(DATA_ROOT, date);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const meta = path.join(dir, "meta.json");
  if (!fs.existsSync(meta)) {
    fs.writeFileSync(meta, JSON.stringify({ tags: {} }, null, 2));
  }

  return dir;
}

function ensureFoldersRoot() {
  const dir = path.join(DATA_ROOT, "folders");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function uniqueName(dest) {
  if (!fs.existsSync(dest)) return dest;

  const ext = path.extname(dest);
  const base = path.basename(dest, ext);
  const dir = path.dirname(dest);

  let i = 1;
  while (fs.existsSync(path.join(dir, `${base}(${i})${ext}`))) i++;

  return path.join(dir, `${base}(${i})${ext}`);
}

// ==========================
// DAY FILES
// ==========================
// ================= NOTE SAVE =================
ipcMain.handle("note-autosave", (_, date, text) => {
  const dir = ensureDayFolder(date);
  const file = path.join(dir, "note_autosave.md");
  fs.writeFileSync(file, text || "", "utf8");
  return true;
});

ipcMain.handle("note-load-autosave", (_, date) => {
  const dir = ensureDayFolder(date);
  const file = path.join(dir, "note_autosave.md");

  if (!fs.existsSync(file)) {
    // Eski .txt formatında kayıt varsa oku (geriye dönük uyumluluk)
    const oldFile = path.join(dir, "note_autosave.txt");
    if (fs.existsSync(oldFile)) return fs.readFileSync(oldFile, "utf8");
    return "";
  }
  return fs.readFileSync(file, "utf8");
});


ipcMain.handle("note-save", (_, date, text) => {
  const dir = ensureDayFolder(date);

  const now = new Date();
  const name = `not_${String(now.getDate()).padStart(2, "0")}_${String(now.getMonth() + 1).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}.md`;

  const target = uniqueName(path.join(dir, name));
  fs.writeFileSync(target, text || "", "utf8");

  return path.basename(target);
});


ipcMain.handle("note-search", async (_, { query = "", dateFrom = "", dateTo = "" }) => {
  console.log("🟢 [MAIN] note-search:", { query, dateFrom, dateTo });
  const results = [];
  if (!fs.existsSync(DATA_ROOT)) return results;

  const q = query.trim().toLowerCase();
  const days = fs.readdirSync(DATA_ROOT)
    .filter(name => {
      const full = path.join(DATA_ROOT, name);
      return fs.statSync(full).isDirectory() && name !== "folders" && /^\d{4}-\d{2}-\d{2}$/.test(name);
    })
    .sort()
    .reverse();

  for (const day of days) {
    if (dateFrom && day < dateFrom) continue;
    if (dateTo && day > dateTo) continue;

    const dayDir = path.join(DATA_ROOT, day);
    const files = fs.readdirSync(dayDir).filter(f => f === "note_autosave.md" || f.startsWith("not_"));

    for (const file of files) {
      const filePath = path.join(dayDir, file);
      const text = fs.readFileSync(filePath, "utf8");
      if (q && !text.toLowerCase().includes(q)) continue;

      results.push({
        date: day,
        file: file,
        snippet: q ? buildSnippet(text, q) : text.slice(0, 150).trim() + "...",
        isAutosave: file === "note_autosave.md"
      });
    }
  }
  return results;
});

ipcMain.handle("note-delete", async (_, date, file) => {
  console.log("🟢 [MAIN] note-delete:", { date, file });
  const filePath = path.join(DATA_ROOT, date, file);
  if (!fs.existsSync(filePath)) return false;

  try {
    if (file === "note_autosave.md") {
      // Autosave'i silmek yerine içini boşaltmak daha güvenli olabilir
      fs.writeFileSync(filePath, "", "utf8");
    } else {
      fs.unlinkSync(filePath);
    }
    return true;
  } catch (err) {
    console.error("🔴 [MAIN] note-delete error:", err);
    return false;
  }
});

ipcMain.handle("list-day-files", (_, date) => {
  const dir = ensureDayFolder(date);
  return fs.readdirSync(dir)
    .filter(f => f !== "meta.json" && f !== "note_autosave.md");
});

ipcMain.handle("create-empty-file", (_, date, type) => {
  console.log("🟢 [MAIN] create-empty-file çağrıldı:", { date, type });

  const dir = ensureDayFolder(date);
  const target = uniqueName(path.join(dir, `yeni_dosya.${type}`));

  fs.writeFileSync(target, "");
  console.log("✅ [MAIN] Dosya oluşturuldu:", target);

  return path.basename(target);
});

ipcMain.handle("upload-from-computer", async (_, date) => {
  console.log("🟢 [MAIN] upload-from-computer çağrıldı:", date);

  const res = await dialog.showOpenDialog(win, {
    properties: ["openFile", "multiSelections"],
    title: "Dosya Seç"
  });

  if (res.canceled || !res.filePaths.length) {
    console.log("🟡 [MAIN] Kullanıcı dosya seçmedi");
    return { success: false, files: [] };
  }

  const dir = ensureDayFolder(date);
  const uploaded = [];

  res.filePaths.forEach(src => {
    const fileName = path.basename(src);
    const dest = uniqueName(path.join(dir, fileName));

    try {
      fs.copyFileSync(src, dest);
      uploaded.push(path.basename(dest));
      console.log("✅ [MAIN] Dosya kopyalandı:", fileName);
    } catch (err) {
      console.error("🔴 [MAIN] Kopyalama hatası:", err);
    }
  });

  return { success: true, files: uploaded };
});

// 🟢 YENİ: Takvim tabanlı geçmişten yükleme (TAM ÇALIŞAN VERSİYON)
ipcMain.handle("load-from-history", async (_, currentDate) => {
  console.log("🟢 [MAIN] load-from-history çağrıldı:", currentDate);

  if (!fs.existsSync(DATA_ROOT)) {
    return { success: false, message: "Geçmiş gün bulunamadı" };
  }

  // Tüm günleri ve dosya sayılarını getir
  const daysWithFiles = {};

  fs.readdirSync(DATA_ROOT).forEach(name => {
    const full = path.join(DATA_ROOT, name);
    if (fs.statSync(full).isDirectory() && name !== "folders" && name !== currentDate) {
      const files = fs.readdirSync(full).filter(f => f !== "meta.json");
      if (files.length > 0) {
        daysWithFiles[name] = files.length;
      }
    }
  });

  if (Object.keys(daysWithFiles).length === 0) {
    return { success: false, message: "Geçmişte dosya bulunamadı" };
  }

  console.log("🟢 [MAIN] Dosya bulunan günler:", daysWithFiles);

  // Takvim ile gün seçimi
  const selectedDay = await new Promise((resolve) => {
    const calendarWin = new BrowserWindow({
      width: 600,
      height: 700,
      title: "Geçmiş Gün Seç",
      parent: win,
      modal: true,
      resizable: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, "..", "preload", "preload.js")
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          * { 
            margin: 0; 
            padding: 0; 
            box-sizing: border-box; 
          }
          
          html, body {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }
          
          body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
            padding: 25px;
            background: #f8f9fa;
          }
          
          .calendar-container {
            background: white;
            border-radius: 12px;
            padding: 25px;
            box-shadow: 0 2px 12px rgba(0,0,0,0.1);
            height: 100%;
            display: flex;
            flex-direction: column;
          }
          
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 25px;
          }
          
          .month-title {
            font-size: 24px;
            font-weight: 600;
            color: #333;
          }
          
          .nav-btn {
            background: #667eea;
            color: white;
            border: none;
            width: 44px;
            height: 44px;
            border-radius: 10px;
            cursor: pointer;
            font-size: 18px;
            transition: all 0.2s;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
          }
          
          .nav-btn:hover {
            background: #5568d3;
            transform: scale(1.08);
          }
          
          .nav-btn:active {
            transform: scale(0.95);
          }
          
          .weekdays {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 8px;
            margin-bottom: 10px;
          }
          
          .weekday {
            text-align: center;
            font-size: 14px;
            font-weight: 600;
            color: #666;
            padding: 10px 0;
          }
          
          .days {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 10px;
            flex: 1;
          }
          
          .day {
            aspect-ratio: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            border-radius: 10px;
            font-size: 16px;
            cursor: pointer;
            transition: all 0.2s;
            position: relative;
            background: #f8f9fa;
            color: #333;
            border: 2px solid transparent;
          }
          
          .day:hover {
            background: #e9ecef;
            transform: scale(1.05);
          }
          
          .day.empty {
            background: transparent;
            cursor: default;
            pointer-events: none;
          }
          
          .day.empty:hover {
            transform: none;
          }
          
          .day.today {
            background: #667eea;
            color: white;
            font-weight: bold;
            border-color: #5568d3;
          }
          
          .day.has-files {
            background: #e3f2fd;
            border: 2px solid #2196f3;
            font-weight: 600;
          }
          
          .day.has-files:hover {
            background: #bbdefb;
            border-color: #1976d2;
            transform: scale(1.1);
          }
          
          .file-badge {
            position: absolute;
            top: 4px;
            right: 4px;
            background: #f44336;
            color: white;
            font-size: 10px;
            font-weight: bold;
            padding: 2px 6px;
            border-radius: 10px;
            min-width: 18px;
            text-align: center;
          }
          
          .day-number {
            font-size: 18px;
          }
          
          .info-box {
            margin-top: 20px;
            padding: 15px;
            background: #e3f2fd;
            border-left: 4px solid #2196f3;
            border-radius: 6px;
            font-size: 14px;
            color: #1565c0;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          
          .button-row {
            display: flex;
            gap: 10px;
            margin-top: 20px;
          }
          
          .btn {
            flex: 1;
            padding: 12px;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            font-size: 15px;
            font-weight: 600;
            transition: all 0.2s;
          }
          
          .today-btn {
            background: #4caf50;
            color: white;
          }
          
          .today-btn:hover {
            background: #43a047;
            transform: translateY(-2px);
          }
          
          .cancel-btn {
            background: #f5f5f5;
            color: #666;
          }
          
          .cancel-btn:hover {
            background: #e0e0e0;
          }
        </style>
      </head>
      <body>
        <div class="calendar-container">
          <div class="header">
            <button class="nav-btn" id="prevBtn">◀</button>
            <div class="month-title" id="monthTitle"></div>
            <button class="nav-btn" id="nextBtn">▶</button>
          </div>
          
          <div class="weekdays">
            <div class="weekday">Pt</div>
            <div class="weekday">Sa</div>
            <div class="weekday">Ça</div>
            <div class="weekday">Pe</div>
            <div class="weekday">Cu</div>
            <div class="weekday">Ct</div>
            <div class="weekday">Pa</div>
          </div>
          
          <div class="days" id="daysGrid"></div>
          
          <div class="info-box">
            <span>💡</span>
            <span>Mavi renkteki günlerde dosya var. Üzerindeki sayı dosya sayısını gösterir.</span>
          </div>
          
          <div class="button-row">
            <button class="btn cancel-btn" id="cancelBtn">❌ İptal</button>
            <button class="btn today-btn" id="todayBtn">📅 Bugüne Git</button>
          </div>
        </div>
        
        <script>
          const { ipcRenderer } = require('electron');
          const daysWithFiles = ${JSON.stringify(daysWithFiles)};
          
          let currentMonth = new Date();
          const today = new Date();
          
          // En eski tarihten başla
          const dates = Object.keys(daysWithFiles).sort();
          if (dates.length > 0) {
            currentMonth = new Date(dates[0]);
          }
          
          const monthNames = [
            'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
            'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
          ];
          
          function renderCalendar() {
            const year = currentMonth.getFullYear();
            const month = currentMonth.getMonth();
            
            // Başlık
            document.getElementById('monthTitle').textContent = 
              monthNames[month] + ' ' + year;
            
            // Grid temizle
            const grid = document.getElementById('daysGrid');
            grid.innerHTML = '';
            
            // Ayın ilk ve son günü
            const firstDay = new Date(year, month, 1);
            const lastDay = new Date(year, month + 1, 0);
            const daysInMonth = lastDay.getDate();
            
            // İlk günün haftanın hangi günü (Pazartesi=0)
            let startDay = firstDay.getDay() - 1;
            if (startDay === -1) startDay = 6;
            
            // Önceki aydan boş hücreler
            for (let i = 0; i < startDay; i++) {
              const empty = document.createElement('div');
              empty.className = 'day empty';
              grid.appendChild(empty);
            }
            
            // Günler
            for (let day = 1; day <= daysInMonth; day++) {
              const dateStr = \`\${year}-\${String(month + 1).padStart(2, '0')}-\${String(day).padStart(2, '0')}\`;
              const fileCount = daysWithFiles[dateStr];
              
              const dayDiv = document.createElement('div');
              dayDiv.className = 'day';
              
              const dayNumber = document.createElement('div');
              dayNumber.className = 'day-number';
              dayNumber.textContent = day;
              dayDiv.appendChild(dayNumber);
              
              // Bugün mü?
              const isToday = 
                year === today.getFullYear() &&
                month === today.getMonth() &&
                day === today.getDate();
              
              if (isToday) {
                dayDiv.classList.add('today');
              }
              
              if (fileCount) {
                dayDiv.classList.add('has-files');
                
                // Dosya sayısı badge
                const badge = document.createElement('div');
                badge.className = 'file-badge';
                badge.textContent = fileCount;
                dayDiv.appendChild(badge);
                
                dayDiv.onclick = () => {
                  ipcRenderer.send('day-selected', dateStr);
                };
                dayDiv.style.cursor = 'pointer';
              }
              
              grid.appendChild(dayDiv);
            }
          }
          
          document.getElementById('prevBtn').onclick = () => {
            currentMonth.setMonth(currentMonth.getMonth() - 1);
            renderCalendar();
          };
          
          document.getElementById('nextBtn').onclick = () => {
            currentMonth.setMonth(currentMonth.getMonth() + 1);
            renderCalendar();
          };
          
          document.getElementById('todayBtn').onclick = () => {
            currentMonth = new Date();
            renderCalendar();
          };
          
          document.getElementById('cancelBtn').onclick = () => {
            ipcRenderer.send('day-selected', null);
          };
          
          renderCalendar();
        </script>
      </body>
      </html>
    `;

    // Unique dosya adı (cache sorununu önlemek için)
    const tmpPath = path.join(app.getPath("temp"), `calendar-select-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    calendarWin.loadFile(tmpPath);

    // Pencere kapanınca temp dosyayı temizle
    calendarWin.on("closed", () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (err) {
        console.error("Temp dosya silinemedi:", err);
      }
    });

    ipcMain.once("day-selected", (_, day) => {
      calendarWin.close();
      resolve(day);
    });

    calendarWin.on("closed", () => resolve(null));
  });

  if (!selectedDay) {
    return { success: false, message: "Gün seçilmedi" };
  }

  console.log("🟢 [MAIN] Seçilen gün:", selectedDay);

  // Seçilen günün dosyalarını listele
  const dayDir = path.join(DATA_ROOT, selectedDay);
  const files = fs.readdirSync(dayDir).filter(f => f !== "meta.json");

  if (!files.length) {
    return { success: false, message: "Bu günde dosya yok" };
  }

  // Dosya seçimi
  const selectedFiles = await new Promise((resolve) => {
    const fileWin = new BrowserWindow({
      width: 450,
      height: 550,
      title: `Dosya Seç (${selectedDay})`,
      parent: win,
      modal: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, "..", "preload", "preload.js")
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
            padding: 20px;
            background: #f5f5f5;
          }
          h3 { 
            margin-bottom: 15px; 
            color: #333;
            font-size: 18px;
          }
          .date-badge {
            display: inline-block;
            background: #667eea;
            color: white;
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 12px;
            margin-bottom: 15px;
          }
          .file-list {
            background: white;
            border-radius: 8px;
            padding: 15px;
            max-height: 350px;
            overflow-y: auto;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          }
          .file-item { 
            padding: 12px;
            margin: 5px 0;
            border: 2px solid #e0e0e0;
            border-radius: 6px;
            display: flex;
            align-items: center;
            transition: all 0.2s;
            cursor: pointer;
          }
          .file-item:hover {
            background: #f5f5f5;
            border-color: #667eea;
          }
          .file-item input { 
            margin-right: 12px;
            width: 18px;
            height: 18px;
            cursor: pointer;
          }
          .file-name {
            flex: 1;
            font-size: 14px;
            color: #333;
          }
          .actions {
            margin-top: 20px;
            display: flex;
            gap: 10px;
          }
          button { 
            flex: 1;
            padding: 12px 20px;
            cursor: pointer;
            border: none;
            border-radius: 6px;
            font-size: 14px;
            font-weight: 500;
            transition: all 0.2s;
          }
          .btn-primary {
            background: #4CAF50;
            color: white;
          }
          .btn-primary:hover {
            background: #45a049;
          }
          .btn-primary:disabled {
            background: #ccc;
            cursor: not-allowed;
          }
          .btn-secondary {
            background: #f44336;
            color: white;
          }
          .btn-secondary:hover {
            background: #da190b;
          }
          .select-all {
            margin: 10px 0;
            font-size: 13px;
            color: #667eea;
            cursor: pointer;
            text-decoration: underline;
          }
          .select-all:hover {
            color: #5568d3;
          }
        </style>
      </head>
      <body>
        <h3>📂 Dosya Seç</h3>
        <div class="date-badge">${selectedDay}</div>
        <div class="select-all" onclick="selectAll()">✓ Tümünü Seç</div>
        
        <div class="file-list" id="list"></div>
        
        <div class="actions">
          <button class="btn-secondary" onclick="cancel()">İptal</button>
          <button class="btn-primary" id="confirmBtn" onclick="confirm()" disabled>Seçilenleri Yükle</button>
        </div>
        
        <script>
          const { ipcRenderer } = require('electron');
          const files = ${JSON.stringify(files)};
          const list = document.getElementById('list');
          const confirmBtn = document.getElementById('confirmBtn');
          const selected = new Set();
          
          function updateButton() {
            confirmBtn.disabled = selected.size === 0;
            confirmBtn.textContent = selected.size > 0 
              ? \`\${selected.size} Dosyayı Yükle\` 
              : 'Dosya Seçin';
          }
          
          files.forEach(file => {
            const div = document.createElement('div');
            div.className = 'file-item';
            
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.id = 'cb-' + file;
            cb.onchange = () => {
              if (cb.checked) selected.add(file);
              else selected.delete(file);
              updateButton();
            };
            
            const label = document.createElement('label');
            label.htmlFor = 'cb-' + file;
            label.className = 'file-name';
            
            const ext = file.split('.').pop().toLowerCase();
            const icon = ext === 'txt' ? '📝' : ext === 'docx' || ext === 'doc' ? '📄' : ext === 'xlsx' || ext === 'xls' ? '📊' : '📎';
            
            label.textContent = icon + ' ' + file;
            
            div.appendChild(cb);
            div.appendChild(label);
            div.onclick = (e) => {
              if (e.target !== cb) {
                cb.checked = !cb.checked;
                cb.onchange();
              }
            };
            
            list.appendChild(div);
          });
          
          function selectAll() {
            document.querySelectorAll('input[type=checkbox]').forEach(cb => {
              cb.checked = true;
              selected.add(cb.id.replace('cb-', ''));
            });
            updateButton();
          }
          
          function confirm() {
            if (selected.size > 0) {
              ipcRenderer.send('files-selected', Array.from(selected));
            }
          }
          
          function cancel() {
            ipcRenderer.send('files-selected', []);
          }
        </script>
      </body>
      </html>
    `;

    // Unique dosya adı (cache sorununu önlemek için)
    const tmpPath = path.join(app.getPath("temp"), `file-select-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    fileWin.loadFile(tmpPath);

    // Pencere kapanınca temp dosyayı temizle
    fileWin.on("closed", () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (err) {
        console.error("Temp dosya silinemedi:", err);
      }
      resolve([]);
    });

    ipcMain.once("files-selected", (_, selectedList) => {
      fileWin.close();
      resolve(selectedList);
    });
  });

  if (!selectedFiles.length) {
    return { success: false, message: "Dosya seçilmedi" };
  }

  console.log("🟢 [MAIN] Seçilen dosyalar:", selectedFiles);

  // Dosyaları kopyala
  const destDir = ensureDayFolder(currentDate);
  const copied = [];

  selectedFiles.forEach(file => {
    const src = path.join(dayDir, file);

    // İsmin sonuna _gg_aa_yy ekle
    const ext = path.extname(file);
    const base = path.basename(file, ext);
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = String(now.getFullYear());
    const newFileName = `${base}_${dd}_${mm}_${yyyy}${ext}`;

    const dest = uniqueName(path.join(destDir, newFileName));

    try {
      fs.copyFileSync(src, dest);
      copied.push(path.basename(dest));
      console.log("✅ [MAIN] Dosya kopyalandı:", file, "->", path.basename(dest));
    } catch (err) {
      console.error("🔴 [MAIN] Kopyalama hatası:", err);
    }
  });

  return { success: true, files: copied };
});

ipcMain.handle("list-all-days", () => {
  if (!fs.existsSync(DATA_ROOT)) return [];

  return fs.readdirSync(DATA_ROOT)
    .filter(name => {
      const full = path.join(DATA_ROOT, name);
      return fs.statSync(full).isDirectory() && name !== "folders";
    })
    .sort()
    .reverse();
});

ipcMain.handle("rename-day-file", (_, date, oldName, newName) => {
  const dir = ensureDayFolder(date);
  fs.renameSync(path.join(dir, oldName), path.join(dir, newName));
  return true;
});

// Gün dosyası için yeniden adlandırma penceresi
ipcMain.handle("show-rename-day-file-dialog", async (_, date, oldName) => {
  const newName = await new Promise((resolve) => {
    const renameWin = new BrowserWindow({
      width: 450,
      height: 250,
      title: "Yeniden Adlandır",
      parent: win,
      modal: true,
      resizable: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          html, body {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }
          
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            padding: 35px 40px;
            display: flex;
            flex-direction: column;
            justify-content: center;
          }
          
          label {
            display: block;
            margin-bottom: 12px;
            font-weight: 500;
            font-size: 15px;
          }
          
          input[type="text"] {
            padding: 10px 15px;
            font-size: 15px;
            border: 1px solid #ccc;
            border-radius: 4px;
            width: 100%;
            margin-bottom: 30px;
          }
          
          input[type="text"]:focus {
            outline: none;
            border-color: #667eea;
            box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          }
          
          .buttons {
            display: flex;
            gap: 10px;
            justify-content: flex-end;
          }
          
          button {
            padding: 10px 30px;
            font-size: 14px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            min-width: 100px;
          }
          
          .btn-ok {
            background: #667eea;
            color: white;
          }
          
          .btn-ok:hover {
            background: #5568d3;
          }
          
          .btn-ok:disabled {
            background: #ccc;
            cursor: not-allowed;
          }
          
          .btn-cancel {
            background: #e0e0e0;
            color: #333;
          }
          
          .btn-cancel:hover {
            background: #d0d0d0;
          }
        </style>
      </head>
      <body>
        <label>Yeni isim:</label>
        <input type="text" id="nameInput" value="${oldName.replace(/"/g, '&quot;')}">
        
        <div class="buttons">
          <button class="btn-cancel" onclick="cancel()">İptal</button>
          <button class="btn-ok" id="btnOk" onclick="confirm()">Tamam</button>
        </div>
        
        <script>
          const { ipcRenderer } = require('electron');
          const input = document.getElementById('nameInput');
          const btnOk = document.getElementById('btnOk');
          
          // Enter tuşu ile onaylama
          input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') confirm();
          });
          
          // ESC tuşu ile iptal
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') cancel();
          });
          
          // Input boşsa butonu devre dışı bırak
          input.addEventListener('input', () => {
            btnOk.disabled = !input.value.trim();
          });
          
          function confirm() {
            const newName = input.value.trim();
            if (newName) {
              ipcRenderer.send('rename-day-result', newName);
            }
          }
          
          function cancel() {
            ipcRenderer.send('rename-day-result', null);
          }
          
          // İsmi seç ve focus
          setTimeout(() => {
            input.select();
            input.focus();
          }, 100);
        </script>
      </body>
      </html>
    `;

    const tmpPath = path.join(app.getPath("temp"), `rename-day-dialog-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    renameWin.loadFile(tmpPath);

    renameWin.on("closed", () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (err) { }
      resolve(null);
    });

    ipcMain.once("rename-day-result", (_, name) => {
      renameWin.close();
      resolve(name);
    });
  });

  if (!newName || newName === oldName) {
    return { success: false, message: "İptal edildi" };
  }

  // Yeniden adlandır
  try {
    const dir = ensureDayFolder(date);
    const oldPath = path.join(dir, oldName);
    const newPath = path.join(dir, newName);

    if (fs.existsSync(newPath)) {
      return { success: false, message: "Bu isimde bir dosya zaten var" };
    }

    fs.renameSync(oldPath, newPath);
    return { success: true, newName };
  } catch (err) {
    return { success: false, message: err.message };
  }
});

ipcMain.handle("delete-day-file", (_, date, file) => {
  const dir = ensureDayFolder(date);
  const target = path.join(dir, file);
  if (fs.existsSync(target)) fs.unlinkSync(target);
  return true;
});

ipcMain.handle("open-file", (_, date, file) => {
  const filePath = path.join(ensureDayFolder(date), file);
  console.log("🟢 [MAIN] Dosya açılıyor:", filePath);
  shell.openPath(filePath);
});

// ==========================
// CONTEXT MENU
// ==========================

// Tekli dosya transferi
ipcMain.on("set-pending-transfer", (_, file, date) => {
  pendingTransfer = { file, date };
  pendingTransfers = [{ file, date }];
  console.log("🔵 [MAIN] pendingTransfer set edildi:", pendingTransfer);
});

// Çoklu dosya transferi
ipcMain.on("set-pending-transfers", (_, transfers) => {
  pendingTransfers = Array.isArray(transfers) ? transfers : [];
  pendingTransfer = pendingTransfers[0] || null;
  console.log("🔵 [MAIN] pendingTransfers set edildi:", pendingTransfers.length, "dosya");
});

// Gün→Gün çoklu kopyala
ipcMain.handle("copy-files-to-date", (_, files, fromDate, toDate) => {
  if (!files || !files.length) return { success: false, count: 0 };
  const destDir = ensureDayFolder(toDate);
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear());
  let copied = 0, errors = [];
  for (const file of files) {
    const src = path.join(ensureDayFolder(fromDate), file);
    if (!fs.existsSync(src)) { errors.push(file); continue; }
    const ext = path.extname(file);
    const base = path.basename(file, ext);
    const dest = uniqueName(path.join(destDir, `${base}_${dd}_${mm}_${yyyy}${ext}`));
    try { fs.copyFileSync(src, dest); copied++; } catch (e) { errors.push(file); }
  }
  if (win && !win.isDestroyed()) win.webContents.send("refresh-day-files", toDate);
  return { success: copied > 0, count: copied, errors };
});

ipcMain.on("show-day-context", (event, file, date) => {
  console.log("🔵 [MAIN] Context menu açıldı:", { file, date });

  pendingTransfer = { file, date };
  console.log("🔵 [MAIN] pendingTransfer set edildi:", pendingTransfer);

  // Bugünün tarihi
  const today = new Date().toISOString().split('T')[0];
  const isToday = date === today;

  const menuTemplate = [
    {
      label: "📂 Aç",
      click: () => {
        const filePath = path.join(ensureDayFolder(date), file);
        shell.openPath(filePath);
      }
    },
    {
      label: "👁️ Önizle",
      click: () => win.webContents.send("ctx-preview", file, date)
    },
    { type: "separator" },
    {
      label: "📁 Klasöre Kaydet",
      click: () => {
        console.log("🔵 [MAIN] Klasöre Kaydet - ctx-save-folder gönderiliyor");
        pendingTransfer = { file, date };
        win.webContents.send("ctx-save-folder", file, date);
      }
    },
    {
      label: "💾 PC'ye Kaydet",
      click: () => win.webContents.send("ctx-save-pc", file, date)
    }
  ];

  // Eğer bugün değilse "Bugüne Kopyala" ekle
  if (!isToday) {
    menuTemplate.push({
      label: "📅 Bugüne Kopyala",
      click: () => win.webContents.send("ctx-copy-to-today", file, date)
    });
  }

  menuTemplate.push(
    { type: "separator" },
    {
      label: "✏️ İsmini Değiştir",
      click: () => win.webContents.send("ctx-rename", file, date)
    },
    {
      label: "🗑️ Sil",
      click: () => win.webContents.send("ctx-delete", file, date)
    }
  );

  const senderWin = BrowserWindow.fromWebContents(event.sender);
  const menu = Menu.buildFromTemplate(menuTemplate);
  menu.popup({
    window: senderWin,
    callback: () => {
      // Menü kapanınca pencereye focus iade et — imleç kilitleme önlemi
      if (senderWin && !senderWin.isDestroyed()) {
        senderWin.focus();
        senderWin.webContents.focus();
      }
    }
  });
});

ipcMain.handle("save-to-pc", async (_, date, file) => {
  const res = await dialog.showSaveDialog({ defaultPath: file });
  if (res.canceled) return;

  fs.copyFileSync(
    path.join(ensureDayFolder(date), file),
    res.filePath
  );
});

// Günlük çoklu dosyayı PC'ye kaydet
ipcMain.handle("save-day-files-multi-pc", async (_, date, files) => {
  if (!files || files.length === 0) return { success: false, count: 0 };

  const res = await dialog.showOpenDialog(win, {
    properties: ['openDirectory'],
    title: `${files.length} Dosyayı İndirmek İçin Klasör Seçin`
  });

  if (res.canceled || res.filePaths.length === 0) return { canceled: true };
  const destDir = res.filePaths[0];

  let count = 0;
  console.log("🟢 [MAIN] save-day-files-multi-pc çağırdı. Date:", date);
  console.log("🟢 [MAIN] save-day-files-multi-pc dosyalar:", files);
  for (const file of files) {
    try {
      const src = path.join(ensureDayFolder(date), file);
      if (fs.existsSync(src)) {
        const dest = path.join(destDir, file);
        console.log("🟢 [MAIN] Kopyalanan dosya src:", src, "dest:", dest);
        fs.copyFileSync(src, dest);
        count++;
      } else {
        console.log("🔴 [MAIN] Kaynak dosya bulunamadı:", src);
      }
    } catch (e) {
      console.error("Çoklu indirme hatası:", e);
    }
  }

  return { success: count > 0, count };
});

// Dosyayı bugüne kopyala
ipcMain.handle("copy-file-to-today", (_, date, file) => {
  const today = new Date().toISOString().split('T')[0];

  if (date === today) {
    return { success: false, message: "Zaten bugünsünüz" };
  }

  const src = path.join(ensureDayFolder(date), file);
  const destDir = ensureDayFolder(today);

  // İsmin sonuna _gg_aa_yy ekle
  const ext = path.extname(file);
  const base = path.basename(file, ext);
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear());
  const newName = `${base}_${dd}_${mm}_${yyyy}${ext}`;
  const dest = uniqueName(path.join(destDir, newName));

  try {
    fs.copyFileSync(src, dest);
    return { success: true, newName: path.basename(dest) };
  } catch (err) {
    return { success: false, message: err.message };
  }
});

// Klasör dosyasını PC'ye kaydet
ipcMain.handle("save-folder-file-to-pc", async (_, relPath) => {
  const fileName = path.basename(relPath);
  const _pw = (folderWin && !folderWin.isDestroyed()) ? folderWin : win;
  const res = await dialog.showSaveDialog(_pw, {
    defaultPath: fileName
  });

  if (res.canceled) return false;

  const src = path.join(ensureFoldersRoot(), relPath);
  fs.copyFileSync(src, res.filePath);
  return true;
});

// Çoklu Klasör dosyasını PC'ye kaydet
ipcMain.handle("save-folder-files-multi-pc", async (_, relPaths) => {
  if (!relPaths || relPaths.length === 0) return { success: false, count: 0 };

  const _pw = (folderWin && !folderWin.isDestroyed()) ? folderWin : win;
  const res = await dialog.showOpenDialog(_pw, {
    properties: ['openDirectory'],
    title: `${relPaths.length} Dosyayı İndirmek İçin Klasör Seçin`
  });

  if (res.canceled || res.filePaths.length === 0) return { canceled: true };
  const destDir = res.filePaths[0];

  let count = 0;
  console.log("🟢 [MAIN] save-folder-files-multi-pc paths:", relPaths);
  for (const relPath of relPaths) {
    try {
      const fileName = path.basename(relPath);
      const src = path.join(ensureFoldersRoot(), relPath);
      if (fs.existsSync(src)) {
        const dest = path.join(destDir, fileName);
        console.log("🟢 [MAIN] Kopyalanan dosya src:", src, "dest:", dest);
        fs.copyFileSync(src, dest);
        count++;
      } else {
        console.log("🔴 [MAIN] Kaynak dosya bulunamadı:", src);
      }
    } catch (e) {
      console.error("Çoklu indirme hatası:", e);
    }
  }

  return { success: count > 0, count };
});

// Klasör dosyasını güne kaydet
ipcMain.handle("save-folder-file-to-day", async (_, relPath) => {
  // Tarih seçimi için basit dialog
  const selectedDate = await new Promise((resolve) => {
    const dateWin = new BrowserWindow({
      width: 450,
      height: 280,
      title: "Gün Seç",
      parent: (folderWin && !folderWin.isDestroyed()) ? folderWin : win,
      modal: true,
      resizable: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          html, body {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }
          
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            padding: 40px;
            text-align: center;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
          }
          
          label {
            display: block;
            margin-bottom: 15px;
            font-weight: 500;
            font-size: 15px;
          }
          
          input[type="date"] {
            padding: 10px 15px;
            font-size: 15px;
            border: 1px solid #ccc;
            border-radius: 4px;
            width: 220px;
            margin-bottom: 30px;
          }
          
          input[type="date"]:focus {
            outline: none;
            border-color: #667eea;
            box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          }
          
          .buttons {
            display: flex;
            gap: 10px;
            justify-content: center;
          }
          
          button {
            padding: 10px 30px;
            font-size: 14px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            min-width: 100px;
          }
          
          .btn-ok {
            background: #667eea;
            color: white;
          }
          
          .btn-ok:hover {
            background: #5568d3;
          }
          
          .btn-cancel {
            background: #e0e0e0;
            color: #333;
          }
          
          .btn-cancel:hover {
            background: #d0d0d0;
          }
        </style>
      </head>
      <body>
        <label>Hangi güne kaydetmek istiyorsunuz?</label>
        <input type="date" id="dateInput" value="${new Date().toISOString().split('T')[0]}">
        
        <div class="buttons">
          <button class="btn-cancel" onclick="cancel()">İptal</button>
          <button class="btn-ok" onclick="confirm()">Kaydet</button>
        </div>
        
        <script>
          const { ipcRenderer } = require('electron');
          
          function confirm() {
            const date = document.getElementById('dateInput').value;
            ipcRenderer.send('date-selected', date);
          }
          
          function cancel() {
            ipcRenderer.send('date-selected', null);
          }
          
          document.getElementById('dateInput').focus();
        </script>
      </body>
      </html>
    `;

    const tmpPath = path.join(app.getPath("temp"), `date-select-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    dateWin.loadFile(tmpPath);

    dateWin.on("closed", () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (err) { }
      resolve(null);
    });

    ipcMain.once("date-selected", (_, date) => {
      dateWin.close();
      resolve(date);
    });
  });

  if (!selectedDate) return false;

  // Dosyayı seçilen güne kopyala
  const fileName = path.basename(relPath);
  const src = path.join(ensureFoldersRoot(), relPath);
  const destDir = ensureDayFolder(selectedDate);
  const dest = uniqueName(path.join(destDir, fileName));

  fs.copyFileSync(src, dest);

  // Ana pencereyi yenile
  if (win) {
    win.webContents.send("refresh-day-files", selectedDate);
  }

  return true;
});

// Klasör dosyasını güne kaydet — ÇOKLU
ipcMain.handle("save-folder-files-to-day-multi", async (_, relPaths) => {
  if (!relPaths || !relPaths.length) return { success: false, count: 0 };

  // Tek tarih seçimi — tüm dosyalar aynı güne gidecek
  const selectedDate = await new Promise((resolve) => {
    const dateWin = new BrowserWindow({
      width: 450, height: 280,
      title: `Gün Seç (${relPaths.length} dosya)`,
      parent: win, modal: true, resizable: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false }
    });

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
* { margin:0; padding:0; box-sizing:border-box; }
html,body { width:100%; height:100%; overflow:hidden; }
body { font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
       padding:40px; text-align:center; display:flex; flex-direction:column;
       justify-content:center; align-items:center; }
label { display:block; margin-bottom:8px; font-weight:500; font-size:15px; }
.sub  { font-size:12px; color:#888; margin-bottom:20px; }
input[type="date"] { padding:10px 15px; font-size:15px; border:1px solid #ccc;
                     border-radius:4px; width:220px; margin-bottom:30px; }
input[type="date"]:focus { outline:none; border-color:#667eea; }
.buttons { display:flex; gap:10px; justify-content:center; }
button { padding:10px 30px; font-size:14px; border:none; border-radius:4px;
         cursor:pointer; min-width:100px; }
.btn-ok { background:#667eea; color:white; }
.btn-ok:hover { background:#5568d3; }
.btn-cancel { background:#e0e0e0; color:#333; }
</style></head><body>
<label>Hangi güne kaydetmek istiyorsunuz?</label>
<div class="sub">${relPaths.length} dosya aktarılacak</div>
<input type="date" id="dateInput" value="${new Date().toISOString().split('T')[0]}">
<div class="buttons">
  <button class="btn-cancel" onclick="cancel()">İptal</button>
  <button class="btn-ok" onclick="confirm()">Kaydet</button>
</div>
<script>
  const { ipcRenderer } = require('electron');
  function confirm() { ipcRenderer.send('date-selected-multi', document.getElementById('dateInput').value); }
  function cancel()  { ipcRenderer.send('date-selected-multi', null); }
  document.getElementById('dateInput').focus();
</script></body></html>`;

    const tmpPath = path.join(app.getPath("temp"), `date-select-multi-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    dateWin.loadFile(tmpPath);
    dateWin.on("closed", () => { try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (e) { } resolve(null); });
    ipcMain.once("date-selected-multi", (_, date) => { dateWin.close(); resolve(date); });
  });

  if (!selectedDate) return { success: false, count: 0 };

  const destDir = ensureDayFolder(selectedDate);
  let copied = 0;
  for (const relPath of relPaths) {
    const src = path.join(ensureFoldersRoot(), relPath);
    if (!fs.existsSync(src)) continue;
    const dest = uniqueName(path.join(destDir, path.basename(relPath)));
    try { fs.copyFileSync(src, dest); copied++; } catch (e) { }
  }

  if (copied > 0 && win) win.webContents.send("refresh-day-files", selectedDate);
  return { success: copied > 0, count: copied };
});

// Klasör dosyası için yeniden adlandırma penceresi
ipcMain.handle("show-rename-dialog", async (_, oldPath, oldName) => {
  const newName = await new Promise((resolve) => {
    const renameWin = new BrowserWindow({
      width: 450,
      height: 250,
      title: "Yeniden Adlandır",
      parent: (folderWin && !folderWin.isDestroyed()) ? folderWin : win,
      modal: true,
      resizable: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          
          html, body {
            width: 100%;
            height: 100%;
            overflow: hidden;
          }
          
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            padding: 35px 40px;
            display: flex;
            flex-direction: column;
            justify-content: center;
          }
          
          label {
            display: block;
            margin-bottom: 12px;
            font-weight: 500;
            font-size: 15px;
          }
          
          input[type="text"] {
            padding: 10px 15px;
            font-size: 15px;
            border: 1px solid #ccc;
            border-radius: 4px;
            width: 100%;
            margin-bottom: 30px;
          }
          
          input[type="text"]:focus {
            outline: none;
            border-color: #667eea;
            box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          }
          
          .buttons {
            display: flex;
            gap: 10px;
            justify-content: flex-end;
          }
          
          button {
            padding: 10px 30px;
            font-size: 14px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            min-width: 100px;
          }
          
          .btn-ok {
            background: #667eea;
            color: white;
          }
          
          .btn-ok:hover {
            background: #5568d3;
          }
          
          .btn-ok:disabled {
            background: #ccc;
            cursor: not-allowed;
          }
          
          .btn-cancel {
            background: #e0e0e0;
            color: #333;
          }
          
          .btn-cancel:hover {
            background: #d0d0d0;
          }
        </style>
      </head>
      <body>
        <label>Yeni isim:</label>
        <input type="text" id="nameInput" value="${oldName.replace(/"/g, '&quot;')}">
        
        <div class="buttons">
          <button class="btn-cancel" onclick="cancel()">İptal</button>
          <button class="btn-ok" id="btnOk" onclick="confirm()">Tamam</button>
        </div>
        
        <script>
          const { ipcRenderer } = require('electron');
          const input = document.getElementById('nameInput');
          const btnOk = document.getElementById('btnOk');
          
          // Enter tuşu ile onaylama
          input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') confirm();
          });
          
          // ESC tuşu ile iptal
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') cancel();
          });
          
          // Input boşsa butonu devre dışı bırak
          input.addEventListener('input', () => {
            btnOk.disabled = !input.value.trim();
          });
          
          function confirm() {
            const newName = input.value.trim();
            if (newName) {
              ipcRenderer.send('rename-result', newName);
            }
          }
          
          function cancel() {
            ipcRenderer.send('rename-result', null);
          }
          
          // İsmi seç ve focus
          setTimeout(() => {
            input.select();
            input.focus();
          }, 100);
        </script>
      </body>
      </html>
    `;

    const tmpPath = path.join(app.getPath("temp"), `rename-dialog-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html);
    renameWin.loadFile(tmpPath);

    renameWin.on("closed", () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (err) { }
      resolve(null);
    });

    ipcMain.once("rename-result", (_, name) => {
      renameWin.close();
      resolve(name);
    });
  });

  if (!newName || newName === oldName) {
    return { success: false, message: "İptal edildi" };
  }

  // Yeniden adlandır
  try {
    const oldFull = path.join(ensureFoldersRoot(), oldPath);
    const dir = path.dirname(oldFull);
    const newFull = path.join(dir, newName);

    if (fs.existsSync(newFull)) {
      return { success: false, message: "Bu isimde bir dosya/klasör zaten var" };
    }

    fs.renameSync(oldFull, newFull);
    return { success: true, newName };
  } catch (err) {
    return { success: false, message: err.message };
  }
});

// ==========================
// FOLDER WINDOW
// ==========================
ipcMain.on("open-folder-window", (_event, forceNew) => {
  // Açık ve canlı pencere varsa → öne getir (yanlışlıkla çoğalmasın)
  const alive = folderWins.filter(w => !w.isDestroyed());
  if (alive.length > 0 && !forceNew) {
    const last = alive[alive.length - 1];
    if (last.isMinimized()) last.restore();
    last.focus();
    setTimeout(() => { if (!last.isDestroyed()) last.webContents.focus(); }, 60);
    return;
  }
  createFolderWindow();
});

ipcMain.on("close-folder-window", (event) => {
  const sw = BrowserWindow.fromWebContents(event.sender);
  if (sw && !sw.isDestroyed()) sw.close();
});

function createFolderWindow() {
  // Artık ayrı pencere açmıyoruz, ana pencereye sinyal gönder
  if (win && win.webContents) {
    win.webContents.send("open-folder-panel");
  }

  // Pending transfer varsa bildir
  if (pendingTransfers.length > 0 || pendingTransfer) {
    setTimeout(() => {
      if (win && win.webContents) {
        win.webContents.send("pending-ready");
      }
    }, 200);
  }
}

ipcMain.handle("list-folder-content", (_, folderPath) => {
  try {
    const base = ensureFoldersRoot();
    const dir = path.join(base, folderPath || "");
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => !e.name.startsWith(".") && e.name !== "_meta.json")
      .map(e => {
        const normalizedPath = (folderPath || "").split("\\").join("/").replace(/\/+$/, "");
        const rel = normalizedPath ? normalizedPath + "/" + e.name : e.name;
        return { name: e.name, type: e.isDirectory() ? "folder" : "file", path: rel };
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name, "tr");
      });
  } catch (err) {
    console.error("\u{1F534} [MAIN] list-folder-content hata:", err);
    return [];
  }
});

ipcMain.handle("create-folder", (_, parent, name) => {
  const target = path.join(ensureFoldersRoot(), parent || "", name);
  fs.mkdirSync(target, { recursive: true });
  return true;
});

ipcMain.handle("add-file-to-folder", async (event, relPath) => {
  const win = BrowserWindow.fromWebContents(event.sender);

  const res = await dialog.showOpenDialog(win, {
    properties: ["openFile"]
  });

  if (res.canceled) return false;

  const src = res.filePaths[0];
  const fileName = path.basename(src);

  const destDir = path.join(ensureFoldersRoot(), relPath || "");
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  const dest = uniqueName(path.join(destDir, fileName));
  fs.copyFileSync(src, dest);

  return true;
});

ipcMain.handle("open-folder-file", (_, relPath) => {
  shell.openPath(path.join(ensureFoldersRoot(), relPath));
});

ipcMain.handle("commit-pending-to-folder", (_, folderPath) => {
  const transfers = pendingTransfers.length > 0 ? pendingTransfers
    : pendingTransfer ? [pendingTransfer] : [];
  if (!transfers.length) return { success: false, count: 0 };

  const destDir = path.join(ensureFoldersRoot(), folderPath || "");
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  const now2 = new Date();
  const dd2 = String(now2.getDate()).padStart(2, "0");
  const mm2 = String(now2.getMonth() + 1).padStart(2, "0");
  const yyyy2 = String(now2.getFullYear());

  let copied = 0, errors = [];
  for (const { file, date } of transfers) {
    const src = path.join(ensureDayFolder(date), file);
    if (!fs.existsSync(src)) { errors.push(file); continue; }
    const ext2 = path.extname(file);
    const base2 = path.basename(file, ext2);
    const dest = uniqueName(path.join(destDir, `${base2}_${dd2}_${mm2}_${yyyy2}${ext2}`));
    try { fs.copyFileSync(src, dest); copied++; } catch (e) { errors.push(file); }
  }
  pendingTransfer = null; pendingTransfers = [];
  console.log(`✅ [MAIN] commit-pending-to-folder: ${copied} kopyalandı`);
  return { success: copied > 0, count: copied, errors };
});

// copy-pending-to-folder — commit ile aynı mantık (çoklu destekli)
ipcMain.handle("copy-pending-to-folder", (_, folderPath) => {
  const transfers = pendingTransfers.length > 0 ? pendingTransfers
    : pendingTransfer ? [pendingTransfer] : [];
  if (!transfers.length) return false;

  const destDir = path.join(ensureFoldersRoot(), folderPath || "");
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  const now2 = new Date();
  const dd2 = String(now2.getDate()).padStart(2, "0");
  const mm2 = String(now2.getMonth() + 1).padStart(2, "0");
  const yyyy2 = String(now2.getFullYear());

  let copied = 0;
  for (const { file, date } of transfers) {
    const src = path.join(ensureDayFolder(date), file);
    if (!fs.existsSync(src)) continue;
    const ext2 = path.extname(file);
    const base2 = path.basename(file, ext2);
    const dest = uniqueName(path.join(destDir, `${base2}_${dd2}_${mm2}_${yyyy2}${ext2}`));
    try { fs.copyFileSync(src, dest); copied++; } catch (e) { }
  }
  pendingTransfer = null; pendingTransfers = [];
  return copied > 0 ? { success: true, count: copied } : false;
});

ipcMain.handle("copy-file-to-folder", (_, date, file, folderPath) => {
  const src = path.join(ensureDayFolder(date), file);
  const destDir = path.join(ensureFoldersRoot(), folderPath || "");

  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  // İsmin sonuna _gg_aa_yy ekle
  const ext = path.extname(file);
  const base = path.basename(file, ext);
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear());
  const namedFile = `${base}_${dd}_${mm}_${yyyy}${ext}`;

  const dest = uniqueName(path.join(destDir, namedFile));
  fs.copyFileSync(src, dest);

  return true;
});

ipcMain.handle("delete-folder-items", (_, relPath, items) => {
  items.forEach(p => {
    const full = path.join(ensureFoldersRoot(), p);
    if (!fs.existsSync(full)) return;

    const stat = fs.statSync(full);
    if (stat.isDirectory())
      fs.rmSync(full, { recursive: true, force: true });
    else
      fs.unlinkSync(full);
  });

  return true;
});

// ==========================
// FOLDER CONTEXT MENU
// ==========================
ipcMain.on("show-folder-context", async (event, item, selectedPaths) => {
  const sw = BrowserWindow.fromWebContents(event.sender);
  const tpl = [];
  const isMulti = Array.isArray(selectedPaths) && selectedPaths.length > 1;

  if (item.type === "folder") {
    tpl.push({ label: "📂 Aç", click: () => event.sender.send("folder-ctx-open", item) });
  } else {
    tpl.push({ label: "📂 Aç", click: () => shell.openPath(path.join(ensureFoldersRoot(), item.path)) });
    tpl.push({ label: "👁️ Önizle", click: () => event.sender.send("folder-ctx-preview", item) });
  }
  tpl.push({ type: "separator" });

  if (item.type === "folder") {
    tpl.push({
      label: "💻 Bilgisayardan Al",
      click: async () => {
        const res = await dialog.showOpenDialog(sw, {
          title: "Klasöre eklenecek dosyaları seçin",
          properties: ["openFile", "multiSelections"]
        });
        if (res.canceled || !res.filePaths.length) return;
        const destDir = path.join(ensureFoldersRoot(), item.path);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        let copied = 0;
        for (const src of res.filePaths) {
          const dest = uniqueName(path.join(destDir, path.basename(src)));
          try { fs.copyFileSync(src, dest); copied++; } catch (e) { }
        }
        event.sender.send("folder-upload-done", { count: copied, path: item.path });
      }
    });
  } else {
    const saveToDayLabel = isMulti ? `📅 Güne Kaydet (${selectedPaths.length} dosya)` : "📅 Güne Kaydet";
    tpl.push({
      label: saveToDayLabel,
      click: () => {
        if (isMulti) {
          event.sender.send("folder-ctx-save-to-day-multi", selectedPaths);
        } else {
          event.sender.send("folder-ctx-save-to-day", item);
        }
      }
    });
    const savePcLabel = isMulti ? `💾 Hepsini PC'ye Kaydet (${selectedPaths.length} dosya)` : "💾 Bilgisayara Kaydet";
    tpl.push({
      label: savePcLabel,
      click: () => {
        if (isMulti) {
          event.sender.send("folder-ctx-save-pc-multi", selectedPaths);
        } else {
          event.sender.send("folder-ctx-save-pc", item);
        }
      }
    });
  }

  tpl.push({ type: "separator" });
  if (item.type !== "folder") {
    tpl.push({ label: "🏷️ Etiket Ekle/Düzenle", click: () => event.sender.send("folder-ctx-tag", item) });
  }
  tpl.push({ label: "✏️ Yeniden Adlandır", click: () => event.sender.send("folder-ctx-rename", item) });
  tpl.push({ label: "🗑️ Sil", click: () => event.sender.send("folder-ctx-delete", item) });

  const menu = Menu.buildFromTemplate(tpl);
  menu.popup({
    window: sw,
    callback: () => {
      if (sw && !sw.isDestroyed()) { sw.focus(); sw.webContents.focus(); }
    }
  });
});

// Klasör penceresinden bilgisayardan dosya yükle (mevcut klasöre)
ipcMain.handle("upload-to-folder", async (event, folderRelPath) => {
  const sw = BrowserWindow.fromWebContents(event.sender);
  const res = await dialog.showOpenDialog(sw, {
    title: "Klasöre eklenecek dosyaları seçin",
    properties: ["openFile", "multiSelections"]
  });
  if (res.canceled || !res.filePaths.length) return { success: false, count: 0 };
  const destDir = path.join(ensureFoldersRoot(), folderRelPath || "");
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
  let copied = 0;
  for (const src of res.filePaths) {
    const dest = uniqueName(path.join(destDir, path.basename(src)));
    try { fs.copyFileSync(src, dest); copied++; } catch (e) { }
  }
  return { success: copied > 0, count: copied };
});

// Klasördeki dosyayı veya klasörü yeniden adlandır
ipcMain.handle("rename-folder-item", (_, oldPath, newName) => {
  const oldFull = path.join(ensureFoldersRoot(), oldPath);
  const dir = path.dirname(oldFull);
  const newFull = path.join(dir, newName);

  if (fs.existsSync(newFull)) {
    throw new Error("Bu isimde bir dosya/klasör zaten var");
  }

  fs.renameSync(oldFull, newFull);
  return true;
});

// ==========================
// REMINDERS (HATIRLATICILAR)
// ==========================
const REMINDERS_FILE = path.join(DATA_ROOT, "reminders.json");

function ensureRemindersFile() {
  if (!fs.existsSync(DATA_ROOT)) fs.mkdirSync(DATA_ROOT, { recursive: true });
  if (!fs.existsSync(REMINDERS_FILE))
    fs.writeFileSync(REMINDERS_FILE, JSON.stringify({ reminders: [] }, null, 2));
}

function readReminders() {
  ensureRemindersFile();
  try {
    return JSON.parse(fs.readFileSync(REMINDERS_FILE, "utf8")).reminders || [];
  } catch { return []; }
}

function writeReminders(list) {
  ensureRemindersFile();
  fs.writeFileSync(REMINDERS_FILE, JSON.stringify({ reminders: list }, null, 2));
}

// Tüm hatırlatıcıları listele
ipcMain.handle("reminder-list", () => {
  console.log("🟢 [MAIN] reminder-list");
  return readReminders();
});

// Hatırlatıcı kaydet
ipcMain.handle("reminder-save", (_, reminder) => {
  console.log("🟢 [MAIN] reminder-save:", reminder);
  const list = readReminders();
  if (!reminder.id) {
    reminder.id = Date.now().toString();
    reminder.createdAt = new Date().toISOString().split("T")[0];
    reminder.shown = false;
    list.push(reminder);
  } else {
    const i = list.findIndex(r => r.id === reminder.id);
    if (i !== -1) list[i] = reminder;
  }
  writeReminders(list);
  return true;
});

// Hatırlatıcı sil
ipcMain.handle("reminder-delete", (_, id) => {
  console.log("🟢 [MAIN] reminder-delete:", id);
  const list = readReminders().filter(r => r.id !== id);
  writeReminders(list);
  return true;
});

// Bugünün hatırlatıcılarını getir
ipcMain.handle("reminder-get-today", () => {
  const today = new Date().toISOString().split("T")[0];
  return readReminders().filter(r => r.date === today);
});

// Hatırlatıcıları uyarı penceresinde göster
function showReminderAlert(reminders) {
  if (!reminders || reminders.length === 0) return;

  // Pencere yüksekliğini içeriğe göre hesapla (buton alanı +70)
  const alertWin = new BrowserWindow({
    width: 440,
    height: Math.min(180 + reminders.length * 110, 640),
    title: "🔔 Hatırlatıcı",
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  const today = new Date().toISOString().split("T")[0];
  const todayFormatted = new Date(today).toLocaleDateString("tr-TR", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });

  // Tekrar Hatırlat için ID listesini JSON olarak göm
  const reminderIds = JSON.stringify(reminders.map(r => r.id));

  const items = reminders.map(r => {
    const isPast = r.date < today;
    const dateLabel = isPast
      ? `<div style="font-size:11px;color:#999;margin-bottom:6px;">📅 ${r.date} <span style="background:#fff3e0;color:#e65100;padding:1px 7px;border-radius:8px;font-size:10px;font-weight:700;margin-left:4px;">GEÇMİŞ</span></div>`
      : "";
    return `
    <div style="background:white;border:1.5px solid ${isPast ? "#ffcc80" : "#ce93d8"};border-radius:10px;padding:14px 16px;margin-bottom:10px;">
      ${dateLabel}
      <div style="font-weight:700;font-size:15px;color:#4a148c;margin-bottom:6px;">📌 ${r.title}</div>
      ${r.note ? `<div style="font-size:13px;color:#555;white-space:pre-wrap;">${r.note}</div>` : ""}
    </div>`;
  }).join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #f3e5f5;
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }
    .header {
      background: linear-gradient(135deg, #4a148c, #7c4dff);
      color: white;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .header-icon { font-size: 28px; }
    .header-text { flex: 1; }
    .header-title { font-size: 16px; font-weight: 700; margin-bottom: 2px; }
    .header-date  { font-size: 12px; opacity: 0.85; }
    .content { flex: 1; padding: 14px 16px; overflow-y: auto; }
    .btn-row {
      display: flex;
      gap: 0;
      flex-shrink: 0;
      border-top: 1px solid #d1c4e9;
    }
    .btn {
      flex: 1;
      padding: 14px;
      border: none;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      letter-spacing: 0.2px;
      transition: filter 0.15s;
    }
    .btn:hover { filter: brightness(0.92); }
    .btn-close  {
      background: #ede7f6;
      color: #4a148c;
      border-right: 1px solid #d1c4e9;
    }
    .btn-remind {
      background: linear-gradient(135deg, #7c4dff, #651fff);
      color: white;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-icon">🔔</div>
    <div class="header-text">
      <div class="header-title">${reminders.length} Hatırlatıcı</div>
      <div class="header-date">${todayFormatted}</div>
    </div>
  </div>

  <div class="content">${items}</div>

  <div class="btn-row">
    <button class="btn btn-close"  onclick="closeWindow()">✕ Kapat</button>
    <button class="btn btn-remind" onclick="remindAgain()">🔔 Tekrar Hatırlat</button>
  </div>

  <script>
    const { ipcRenderer } = require('electron');
    const ids = ${reminderIds};

    function closeWindow() {
      window.close();
    }

    function remindAgain() {
      ipcRenderer.send('reminder-reset-shown-batch', ids);
      window.close();
    }
  </script>
</body>
</html>`;

  const tmpPath = path.join(app.getPath("temp"), `reminder-alert-${Date.now()}.html`);
  fs.writeFileSync(tmpPath, html, "utf8");
  alertWin.loadFile(tmpPath);
  alertWin.on("closed", () => {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch { }
  });
}

// Gün ve Saat kontrolü: gösterilmemiş hatırlatıcıları kontrol et ve shown=true yap
function checkAndFireReminders() {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  const currentHour = String(now.getHours()).padStart(2, '0');
  const currentMinute = String(now.getMinutes()).padStart(2, '0');
  const currentTime = `${currentHour}:${currentMinute}`;

  const list = readReminders();
  const toFire = list.filter(r => {
    if (r.shown) return false;

    // Geçmiş günler hemen gösterilir
    if (r.date < today) return true;

    // Bugünse, saat (varsa) gelmiş mi?
    if (r.date === today) {
      if (!r.time) return true; // saat yoksa hemen göster
      return r.time <= currentTime; // saat varsa gelmesini bekle
    }

    return false; // gelecek günler
  });

  if (toFire.length > 0) {
    toFire.forEach(r => { r.shown = true; });
    writeReminders(list);
    showReminderAlert(toFire);
    console.log(`🔔 [MAIN] ${toFire.length} hatırlatıcı ateşlendi`);

    // Renderer'ı bilgilendir (rozeti güncelle)
    if (win && win.webContents) {
      win.webContents.send("reminders-fired", toFire);
    }
  }
}

// Uygulama açılışında kontrol et
app.whenReady().then(() => {
  setTimeout(checkAndFireReminders, 3000); // 3 sn sonra (pencere yüklensin)
});

// Her 60 saniyede tekrar kontrol (gün değişimi için)
setInterval(checkAndFireReminders, 60 * 1000);

// Tekrar Hatırlat: belirtilen ID'lerin shown=false yapılması
ipcMain.on("reminder-reset-shown-batch", (_, ids) => {
  console.log("🟢 [MAIN] reminder-reset-shown-batch:", ids);
  const list = readReminders();
  ids.forEach(id => {
    const r = list.find(x => x.id === id);
    if (r) r.shown = false;
  });
  writeReminders(list);
  console.log(`✅ [MAIN] ${ids.length} hatırlatıcı sıfırlandı — bir sonraki açılışta tekrar gösterilecek`);
});

// Reminder'ların gösterilmişini sıfırla (tekil)
ipcMain.handle("reminder-reset-shown", (_, id) => {
  const list = readReminders();
  const r = list.find(x => x.id === id);
  if (r) { r.shown = false; writeReminders(list); }
  return true;
});

// Hatırlatıcısı olan günlerin listesi (takvimde dot için)
ipcMain.handle("reminder-get-days", () => {
  return readReminders().map(r => r.date);
});

// ==========================
// PEOPLE MANAGEMENT
// ==========================
const PEOPLE_FILE = path.join(DATA_ROOT, "people.json");

function ensurePeopleFile() {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }

  if (!fs.existsSync(PEOPLE_FILE)) {
    fs.writeFileSync(PEOPLE_FILE, JSON.stringify({ people: [] }, null, 2));
  }
}

// Tüm kişileri listele
ipcMain.handle("people-list", () => {
  console.log("🟢 [MAIN] people-list çağrıldı");
  ensurePeopleFile();

  try {
    const data = fs.readFileSync(PEOPLE_FILE, "utf8");
    const parsed = JSON.parse(data);
    console.log("✅ [MAIN] Kişiler yüklendi:", parsed.people.length);
    return parsed.people || [];
  } catch (err) {
    console.error("🔴 [MAIN] Kişi listesi okuma hatası:", err);
    return [];
  }
});

// Yeni kişi ekle
ipcMain.handle("people-save", (_, person) => {
  console.log("🟢 [MAIN] people-save çağrıldı:", person);
  ensurePeopleFile();

  try {
    const data = fs.readFileSync(PEOPLE_FILE, "utf8");
    const parsed = JSON.parse(data);

    if (!person.id) {
      // Yeni kişi - ID oluştur
      person.id = Date.now().toString();
      parsed.people.push(person);
      console.log("✅ [MAIN] Yeni kişi eklendi:", person.name);
    } else {
      // Var olan kişiyi güncelle
      const index = parsed.people.findIndex(p => p.id === person.id);
      if (index !== -1) {
        parsed.people[index] = person;
        console.log("✅ [MAIN] Kişi güncellendi:", person.name);
      }
    }

    fs.writeFileSync(PEOPLE_FILE, JSON.stringify(parsed, null, 2));
    return true;
  } catch (err) {
    console.error("🔴 [MAIN] Kişi kaydetme hatası:", err);
    return false;
  }
});

// Kişi sil
ipcMain.handle("people-delete", (_, personId) => {
  console.log("🟢 [MAIN] people-delete çağrıldı:", personId);
  ensurePeopleFile();

  try {
    const data = fs.readFileSync(PEOPLE_FILE, "utf8");
    const parsed = JSON.parse(data);

    parsed.people = parsed.people.filter(p => p.id !== personId);

    fs.writeFileSync(PEOPLE_FILE, JSON.stringify(parsed, null, 2));
    console.log("✅ [MAIN] Kişi silindi");
    return true;
  } catch (err) {
    console.error("🔴 [MAIN] Kişi silme hatası:", err);
    return false;
  }
});

// ==========================
// AGENDA (AJANDA) SYSTEM
// ==========================
const AGENDA_FILE = path.join(DATA_ROOT, "agenda.json");

function ensureAgendaFile() {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }

  if (!fs.existsSync(AGENDA_FILE)) {
    fs.writeFileSync(AGENDA_FILE, JSON.stringify({ agenda: [] }, null, 2));
  }
}

function readAgenda() {
  ensureAgendaFile();
  try {
    const data = fs.readFileSync(AGENDA_FILE, "utf8");
    return JSON.parse(data).agenda || [];
  } catch (err) {
    console.error("🔴 [MAIN] Ajanda okuma hatası:", err);
    return [];
  }
}

function writeAgenda(list) {
  ensureAgendaFile();
  fs.writeFileSync(AGENDA_FILE, JSON.stringify({ agenda: list }, null, 2));
}

ipcMain.handle("agenda-list", () => {
  console.log("🟢 [MAIN] agenda-list");
  return readAgenda();
});

ipcMain.handle("agenda-save", (_, item) => {
  console.log("🟢 [MAIN] agenda-save:", item);
  const list = readAgenda();
  if (!item.id) {
    item.id = Date.now().toString();
    list.push(item);
  } else {
    const i = list.findIndex(r => r.id === item.id);
    if (i !== -1) list[i] = item;
  }
  writeAgenda(list);
  return true;
});

ipcMain.handle("agenda-delete", (_, id) => {
  console.log("🟢 [MAIN] agenda-delete:", id);
  const list = readAgenda().filter(r => r.id !== id);
  writeAgenda(list);
  return true;
});

// ==========================
// TAGS SYSTEM
// ==========================

// ==========================
// GLOBAL DOSYA ARAMA
// ==========================
ipcMain.handle("search-files", (_, { query = "", nameQuery = "", tagQuery = "", dateFrom = "", dateTo = "", page = 0, pageSize = 30 }) => {
  // Geriye dönük uyumluluk: eski 'query' parametresi hâlâ çalışsın
  // Yeni parametreler: nameQuery (sadece dosya adı), tagQuery (sadece etiket)
  console.log("🟢 [MAIN] search-files:", { query, nameQuery, tagQuery, dateFrom, dateTo, page, pageSize });

  if (!fs.existsSync(DATA_ROOT)) return { results: [], total: 0 };

  // Arama modunu belirle
  // nameQuery veya tagQuery geldiyse → ayrı ayrı filtrele (AND mantığı)
  // Sadece eski query geldiyse → OR mantığı (isim VEYA etiket)
  const lName = nameQuery.toLowerCase().trim();
  const lTag = tagQuery.toLowerCase().trim();
  const lq = query.toLowerCase().trim(); // legacy

  const allResults = [];

  // Tüm gün klasörlerini tara
  const days = fs.readdirSync(DATA_ROOT)
    .filter(name => {
      const full = path.join(DATA_ROOT, name);
      return fs.statSync(full).isDirectory() && name !== "folders" && /^\d{4}-\d{2}-\d{2}$/.test(name);
    })
    .sort()
    .reverse();

  for (const day of days) {
    // Tarih aralığı filtresi
    if (dateFrom && day < dateFrom) continue;
    if (dateTo && day > dateTo) continue;

    const dayDir = path.join(DATA_ROOT, day);
    const metaFile = path.join(dayDir, "meta.json");
    let tags = {};

    try {
      if (fs.existsSync(metaFile)) {
        tags = JSON.parse(fs.readFileSync(metaFile, "utf8")).tags || {};
      }
    } catch (e) { }

    const files = fs.readdirSync(dayDir)
      .filter(f => f !== "meta.json" && f !== "note_autosave.md");

    for (const file of files) {
      const fileTags = tags[file] || [];

      if (lName || lTag) {
        // YENİ MOD: nameQuery ve/veya tagQuery geldi → her biri kendi alanında arar
        if (lName && !file.toLowerCase().includes(lName)) continue;
        if (lTag && !fileTags.some(t => t.toLowerCase().includes(lTag))) continue;
      } else if (lq) {
        // ESKİ MOD: tek query → dosya adı VEYA etiket (geriye dönük uyumluluk)
        const nameMatch = file.toLowerCase().includes(lq);
        const tagMatch = fileTags.some(t => t.toLowerCase().includes(lq));
        if (!nameMatch && !tagMatch) continue;
      }
      // Hiçbir filtre yoksa → tüm dosyalar

      let stat = null;
      try { stat = fs.statSync(path.join(dayDir, file)); } catch (e) { }

      allResults.push({
        date: day,
        file,
        tags: fileTags,
        size: stat ? stat.size : 0,
        ext: path.extname(file).replace(".", "").toLowerCase()
      });
    }
  }

  // Klasör dosyalarını da tara
  if (!dateFrom && !dateTo) {
    const foldersRoot = ensureFoldersRoot();
    function scanFolderDir(dir, relBase) {
      let ftags = {};
      try {
        const mf = path.join(dir, ".meta.json");
        if (fs.existsSync(mf)) ftags = JSON.parse(fs.readFileSync(mf, "utf8")).tags || {};
      } catch (e) { }
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const entry of entries) {
        if (entry.name.startsWith(".")) continue;
        const entryRel = relBase ? relBase + "/" + entry.name : entry.name;
        if (entry.isDirectory()) { scanFolderDir(path.join(dir, entry.name), entryRel); continue; }
        const fname = entry.name, ffileTags = ftags[fname] || [];
        if (lName || lTag) {
          if (lName && !fname.toLowerCase().includes(lName)) continue;
          if (lTag && !ffileTags.some(t => t.toLowerCase().includes(lTag))) continue;
        } else if (lq) {
          if (!fname.toLowerCase().includes(lq) && !ffileTags.some(t => t.toLowerCase().includes(lq))) continue;
        } else continue;
        let stat = null; try { stat = fs.statSync(path.join(dir, fname)); } catch (e) { }
        allResults.push({
          date: "klasör", file: fname, folder: entryRel,
          tags: ffileTags, size: stat ? stat.size : 0,
          ext: path.extname(fname).replace(".", "").toLowerCase(), source: "folder"
        });
      }
    }
    if (fs.existsSync(foldersRoot)) scanFolderDir(foldersRoot, "");
  }

  const total = allResults.length;
  const results = allResults.slice(page * pageSize, (page + 1) * pageSize);

  console.log(`✅ [MAIN] search-files: ${total} sonuç bulundu, sayfa ${page}`);
  return { results, total, page, pageSize };
});

// Çoklu gün dosya silme
ipcMain.handle("delete-files-multi", (_, items) => {
  // items: [{ date, file }, ...]
  let deleted = 0;
  for (const { date, file } of items) {
    try {
      const target = path.join(ensureDayFolder(date), file);
      if (fs.existsSync(target)) { fs.unlinkSync(target); deleted++; }
    } catch (e) {
      console.error("🔴 [MAIN] delete-files-multi hata:", e);
    }
  }
  console.log(`✅ [MAIN] delete-files-multi: ${deleted} dosya silindi`);
  return { deleted };
});

// Tüm günlerdeki etiketleri topla (etiket önerileri için)
ipcMain.handle("get-all-tags", () => {
  const allTags = new Set();
  if (!fs.existsSync(DATA_ROOT)) return [];

  fs.readdirSync(DATA_ROOT).forEach(name => {
    const full = path.join(DATA_ROOT, name);
    if (!fs.statSync(full).isDirectory() || name === "folders") return;

    const metaFile = path.join(full, "meta.json");
    if (!fs.existsSync(metaFile)) return;

    try {
      const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
      if (meta.tags) {
        Object.values(meta.tags).forEach(tags => {
          if (Array.isArray(tags)) tags.forEach(t => allTags.add(t));
        });
      }
    } catch (err) { }
  });

  // Klasör etiketlerini de topla
  const foldersRoot2 = ensureFoldersRoot();
  function scanFolderTags(dir) {
    const mf = path.join(dir, ".meta.json");
    if (fs.existsSync(mf)) { try { const m = JSON.parse(fs.readFileSync(mf, "utf8")); if (m.tags) Object.values(m.tags).forEach(arr => { if (Array.isArray(arr)) arr.forEach(t => allTags.add(t)); }); } catch (e) { } }
    try { fs.readdirSync(dir, { withFileTypes: true }).forEach(e => { if (e.isDirectory() && !e.name.startsWith(".")) scanFolderTags(path.join(dir, e.name)); }); } catch (e) { }
  }
  if (fs.existsSync(foldersRoot2)) scanFolderTags(foldersRoot2);

  return Array.from(allTags).sort();
});

// Günlük dosya meta verilerini al
ipcMain.handle("get-day-meta", (_, date) => {
  const dir = ensureDayFolder(date);
  const metaFile = path.join(dir, "meta.json");

  try {
    if (fs.existsSync(metaFile)) {
      const data = fs.readFileSync(metaFile, "utf8");
      return JSON.parse(data);
    }
    return { tags: {} };
  } catch (err) {
    console.error("🔴 [MAIN] Meta okuma hatası:", err);
    return { tags: {} };
  }
});

// Günlük dosyaya etiket ekle/güncelle
ipcMain.handle("set-file-tags", (_, date, filename, tags) => {
  const dir = ensureDayFolder(date);
  const metaFile = path.join(dir, "meta.json");

  try {
    let meta = { tags: {} };

    if (fs.existsSync(metaFile)) {
      const data = fs.readFileSync(metaFile, "utf8");
      meta = JSON.parse(data);
    }

    if (!meta.tags) meta.tags = {};

    if (tags.length === 0) {
      delete meta.tags[filename];
    } else {
      meta.tags[filename] = tags;
    }

    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
    console.log("✅ [MAIN] Etiketler kaydedildi:", filename, tags);
    return true;
  } catch (err) {
    console.error("🔴 [MAIN] Etiket kaydetme hatası:", err);
    return false;
  }
});

// Klasör meta verilerini al
ipcMain.handle("get-folder-meta", (_, folderPath) => {
  const fullPath = path.join(ensureFoldersRoot(), folderPath);
  const metaFile = path.join(fullPath, ".meta.json");

  try {
    if (fs.existsSync(metaFile)) {
      const data = fs.readFileSync(metaFile, "utf8");
      return JSON.parse(data);
    }
    return { tags: {} };
  } catch (err) {
    console.error("🔴 [MAIN] Klasör meta okuma hatası:", err);
    return { tags: {} };
  }
});

// Klasör dosyasına etiket ekle/güncelle
ipcMain.handle("set-folder-file-tags", (_, folderPath, filename, tags) => {
  const fullPath = path.join(ensureFoldersRoot(), folderPath);
  const metaFile = path.join(fullPath, ".meta.json");

  try {
    let meta = { tags: {} };

    if (fs.existsSync(metaFile)) {
      const data = fs.readFileSync(metaFile, "utf8");
      meta = JSON.parse(data);
    }

    if (!meta.tags) meta.tags = {};

    if (tags.length === 0) {
      delete meta.tags[filename];
    } else {
      meta.tags[filename] = tags;
    }

    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
    console.log("✅ [MAIN] Klasör etiketleri kaydedildi:", filename, tags);
    return true;
  } catch (err) {
    console.error("🔴 [MAIN] Klasör etiket kaydetme hatası:", err);
    return false;
  }
});

// Etiketi TÜM dosyalardan sil (global)
ipcMain.handle("delete-tag-globally", (_, tagToDelete) => {
  if (!fs.existsSync(DATA_ROOT)) return { success: true, count: 0 };

  let deletedCount = 0;

  try {
    // Tüm gün klasörlerini tara
    const days = fs.readdirSync(DATA_ROOT)
      .filter(name => {
        const full = path.join(DATA_ROOT, name);
        return fs.statSync(full).isDirectory() && name !== "folders" && /^\d{4}-\d{2}-\d{2}$/.test(name);
      });

    for (const day of days) {
      const metaFile = path.join(DATA_ROOT, day, "meta.json");
      if (!fs.existsSync(metaFile)) continue;

      let meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
      if (!meta.tags) continue;

      let changed = false;
      for (const filename in meta.tags) {
        const tags = meta.tags[filename];
        if (!Array.isArray(tags)) continue;

        const newTags = tags.filter(t => t !== tagToDelete);
        if (newTags.length !== tags.length) {
          if (newTags.length === 0) {
            delete meta.tags[filename];
          } else {
            meta.tags[filename] = newTags;
          }
          changed = true;
          deletedCount++;
        }
      }

      if (changed) {
        fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
      }
    }

    // Klasör dosyalarını da tara
    const foldersRoot = path.join(DATA_ROOT, "folders");
    if (fs.existsSync(foldersRoot)) {
      function scanFolder(dir) {
        const metaFile = path.join(dir, ".meta.json");
        if (fs.existsSync(metaFile)) {
          let meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
          if (meta.tags) {
            let changed = false;
            for (const filename in meta.tags) {
              const tags = meta.tags[filename];
              if (!Array.isArray(tags)) continue;

              const newTags = tags.filter(t => t !== tagToDelete);
              if (newTags.length !== tags.length) {
                if (newTags.length === 0) {
                  delete meta.tags[filename];
                } else {
                  meta.tags[filename] = newTags;
                }
                changed = true;
                deletedCount++;
              }
            }
            if (changed) {
              fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
            }
          }
        }

        // Alt klasörleri tara
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isDirectory() && entry.name !== ".meta.json") {
              scanFolder(path.join(dir, entry.name));
            }
          }
        } catch (e) { }
      }

      scanFolder(foldersRoot);
    }

    console.log(`✅ [MAIN] Etiket silindi: "${tagToDelete}" - ${deletedCount} dosyadan kaldırıldı`);
    return { success: true, count: deletedCount };
  } catch (err) {
    console.error("🔴 [MAIN] Etiket silme hatası:", err);
    return { success: false, error: err.message };
  }
});


// ==========================
// STICKY NOTES
// ==========================
const STICKY_FILE = path.join(DATA_ROOT, "_sticky_notes.json");
function ensureStickyFile() {
  if (!fs.existsSync(DATA_ROOT)) fs.mkdirSync(DATA_ROOT, { recursive: true });
  if (!fs.existsSync(STICKY_FILE))
    fs.writeFileSync(STICKY_FILE, JSON.stringify({ notes: [] }, null, 2));
}
function readStickyNotes() {
  ensureStickyFile();
  try { return JSON.parse(fs.readFileSync(STICKY_FILE, "utf8")).notes || []; }
  catch { return []; }
}
function writeStickyNotes(notes) {
  ensureStickyFile();
  fs.writeFileSync(STICKY_FILE, JSON.stringify({ notes }, null, 2));
}
ipcMain.handle("sticky-list", () => readStickyNotes());
ipcMain.handle("sticky-save", (_, note) => {
  const notes = readStickyNotes();
  const idx = notes.findIndex(n => n.id === note.id);
  if (idx !== -1) {
    notes[idx] = { ...notes[idx], ...note, updatedAt: new Date().toISOString() };
  } else {
    notes.unshift({
      ...note, id: Date.now().toString(),
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
  }
  writeStickyNotes(notes);
  return notes;
});
ipcMain.handle("sticky-delete", (_, id) => {
  const notes = readStickyNotes().filter(n => n.id !== id);
  writeStickyNotes(notes);
  return notes;
});

// ==========================
// FULL-TEXT SEARCH (İÇERİK ARAMA)
// ==========================
const zlib = require("zlib");

// ── ZIP PARSER ──────────────────────────────────────────────────────────────
// Central Directory tabanlı güvenilir ZIP parser.
// Local header'ların "data descriptor" sorununu (sıkıştırılmış boyut = 0)
// tamamen atlar; boyut bilgisini her zaman CD'den alır.
function parseZipEntries(buf) {
  // 1) EOCD (End of Central Directory) imzasını bul: PK\x05\x06
  const EOCD_SIG = 0x06054b50;
  let eocdPos = -1;
  // ZIP comment en fazla 65535 bayt; sondan geriye tara
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.length - i < 4) continue;
    if (buf.readUInt32LE(i) === EOCD_SIG) { eocdPos = i; break; }
  }

  if (eocdPos !== -1) {
    // 2) CD ofset ve boyutunu oku
    const cdCount = buf.readUInt16LE(eocdPos + 10);
    const cdSize = buf.readUInt32LE(eocdPos + 12);
    const cdOffset = buf.readUInt32LE(eocdPos + 16);
    const CD_SIG = 0x02014b50;

    if (cdOffset < buf.length && cdOffset + cdSize <= buf.length) {
      const entries = [];
      let pos = cdOffset;
      while (pos + 46 <= buf.length && buf.readUInt32LE(pos) === CD_SIG) {
        const compression = buf.readUInt16LE(pos + 10);
        const compressedSz = buf.readUInt32LE(pos + 20);
        const fileNameLen = buf.readUInt16LE(pos + 28);
        const extraLen = buf.readUInt16LE(pos + 30);
        const commentLen = buf.readUInt16LE(pos + 32);
        const localOffset = buf.readUInt32LE(pos + 42);
        let fileName;
        try { fileName = buf.slice(pos + 46, pos + 46 + fileNameLen).toString("utf8"); }
        catch { fileName = buf.slice(pos + 46, pos + 46 + fileNameLen).toString("latin1"); }

        // Local file header'dan gerçek data offset'i hesapla
        let dataOffset = localOffset + 30;
        if (localOffset + 30 <= buf.length) {
          const lfnLen = buf.readUInt16LE(localOffset + 26);
          const lExLen = buf.readUInt16LE(localOffset + 28);
          dataOffset = localOffset + 30 + lfnLen + lExLen;
        }

        // ZIP64 extended info kontrolü (boyut 0xFFFFFFFF ise)
        let realCompSz = compressedSz;
        if (compressedSz === 0xFFFFFFFF && extraLen > 0) {
          // ZIP64 extra field'ı tara
          let ep = pos + 46 + fileNameLen;
          const epEnd = ep + extraLen;
          while (ep + 4 <= epEnd && ep + 4 <= buf.length) {
            const tag = buf.readUInt16LE(ep);
            const sz = buf.readUInt16LE(ep + 2);
            if (tag === 0x0001 && ep + 4 + sz <= buf.length) {
              // ZIP64: uncompressedSize (8 byte) + compressedSize (8 byte)
              if (sz >= 16) realCompSz = Number(buf.readBigUInt64LE(ep + 12));
              else if (sz >= 8) realCompSz = Number(buf.readBigUInt64LE(ep + 4));
              break;
            }
            ep += 4 + sz;
          }
        }

        entries.push({
          name: fileName, compressionMethod: compression,
          compressedSize: realCompSz, dataOffset
        });
        pos += 46 + fileNameLen + extraLen + commentLen;
      }
      if (entries.length > 0) return entries;
    }
  }

  // 3) CD bulunamazsa yedeğe dön: local header tarama (kısmi ZIP desteği)
  const entries = [];
  let i = 0;
  while (i < buf.length - 30) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4B && buf[i + 2] === 0x03 && buf[i + 3] === 0x04) {
      const compression = buf.readUInt16LE(i + 8);
      const compressedSz = buf.readUInt32LE(i + 18);
      const fileNameLen = buf.readUInt16LE(i + 26);
      const extraLen = buf.readUInt16LE(i + 28);
      let fileName;
      try { fileName = buf.slice(i + 30, i + 30 + fileNameLen).toString("utf8"); }
      catch { fileName = buf.slice(i + 30, i + 30 + fileNameLen).toString("latin1"); }
      const dataOffset = i + 30 + fileNameLen + extraLen;

      if (compressedSz === 0 && compression !== 0) { i++; continue; } // data descriptor — atla

      entries.push({
        name: fileName, compressionMethod: compression,
        compressedSize: compressedSz, dataOffset
      });
      i = dataOffset + (compressedSz || 1);
    } else {
      i++;
    }
  }
  return entries;
}

// Deflate decompress (inflateRaw — ZIP için)
function inflateZip(buf) {
  try { return zlib.inflateRawSync(buf, { maxOutputLength: 10 * 1024 * 1024 }); }
  catch (e) {
    try { return zlib.inflateSync(buf, { maxOutputLength: 10 * 1024 * 1024 }); }
    catch (e2) { return null; }
  }
}

// ZIP entry'den metin al
function readZipEntry(zipBuf, entry) {
  const data = zipBuf.slice(entry.dataOffset, entry.dataOffset + entry.compressedSize);
  if (entry.compressionMethod === 0) return data;   // Store
  if (entry.compressionMethod === 8) return inflateZip(data); // Deflate
  return null;
}

// ── DOCX / ODT ───────────────────────────────────────────────────────────────
function extractDocxText(zipBuf) {
  try {
    const entries = parseZipEntries(zipBuf);
    const targets = ["word/document.xml", "content.xml",
      "word/comments.xml", "word/footnotes.xml",
      "word/endnotes.xml", "word/header1.xml", "word/footer1.xml"];
    let combined = "";
    for (const name of targets) {
      const entry = entries.find(e => e.name === name);
      if (!entry) continue;
      const raw = readZipEntry(zipBuf, entry);
      if (!raw) continue;
      const clean = raw.toString("utf8")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();
      combined += " " + clean;
    }
    return combined.trim().slice(0, 500000);
  } catch (e) {
    console.error("🔴 [FTS] extractDocxText hata:", e.message);
    return "";
  }
}

// ── UDF (UYAP Doküman Formatı) ────────────────────────────────────────────────
// UDF, ZIP tabanlı bir formattır. İçindeki content.xml dosyası
// <content><![CDATA[...]]></content> yapısında düz metin barındırır.
function extractUdfText(zipBuf) {
  try {
    const entries = parseZipEntries(zipBuf);

    // content.xml'i bul
    const contentEntry = entries.find(e => e.name === "content.xml");
    if (!contentEntry) return "";

    const raw = readZipEntry(zipBuf, contentEntry);
    if (!raw) return "";

    const xmlStr = raw.toString("utf8");

    // Yöntem 1: CDATA bölümlerini çıkar
    const cdataMatches = xmlStr.match(/<!\[CDATA\[([\s\S]*?)\]\]>/g) || [];
    if (cdataMatches.length > 0) {
      const text = cdataMatches
        .map(m => m.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, ""))
        .join("\n")
        .trim();
      if (text.length > 10) return text.slice(0, 500000);
    }

    // Yöntem 2: XML etiketlerini soyarak düz metin al
    const fallback = xmlStr
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/\s{2,}/g, " ")
      .trim();

    return fallback.slice(0, 500000);
  } catch (e) {
    console.error("🔴 [FTS] extractUdfText hata:", e.message);
    return "";
  }
}

// ── XLSX ─────────────────────────────────────────────────────────────────────
function extractXlsxText(zipBuf) {
  try {
    const entries = parseZipEntries(zipBuf);
    const targets = entries.filter(e =>
      e.name === "xl/sharedStrings.xml" ||
      e.name.startsWith("xl/worksheets/")
    );
    let combined = "";
    for (const entry of targets) {
      const raw = readZipEntry(zipBuf, entry);
      if (!raw) continue;
      const clean = raw.toString("utf8")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();
      combined += " " + clean;
    }
    return combined.trim().slice(0, 500000);
  } catch (e) {
    return "";
  }
}

// ── PDF ───────────────────────────────────────────────────────────────────────
// ASCII85 decoder (PDF'in ASCII85Decode filtresi için)
function decodeASCII85(buf) {
  const out = [];
  let tuple = 0, count = 0;
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b === 0x7E && i + 1 < buf.length && buf[i + 1] === 0x3E) break; // ~>
    if (b === 0x7A) { out.push(0, 0, 0, 0); continue; } // z = 4 zeros
    // whitespace skip
    if (b === 0x20 || b === 0x09 || b === 0x0A || b === 0x0D || b === 0x0C) continue;
    if (b < 0x21 || b > 0x75) continue;
    tuple = tuple * 85 + (b - 0x21);
    count++;
    if (count === 5) {
      out.push((tuple >>> 24) & 0xFF, (tuple >>> 16) & 0xFF,
        (tuple >>> 8) & 0xFF, tuple & 0xFF);
      tuple = 0; count = 0;
    }
  }
  if (count > 0) {
    for (let k = count; k < 5; k++) tuple = tuple * 85 + 84; // pad with 'u'
    const bytes = [(tuple >>> 24) & 0xFF, (tuple >>> 16) & 0xFF,
    (tuple >>> 8) & 0xFF, tuple & 0xFF];
    out.push(...bytes.slice(0, count - 1));
  }
  return Buffer.from(out);
}

// PDF stream'ini filter zinciriyle decompress et
function decompressPdfStream(data, filterStr) {
  // Filter listesini parse et: "/FlateDecode", "[/ASCII85Decode /FlateDecode]" vs.
  const filters = [];
  const fRe = /\/(ASCII85Decode|A85|FlateDecode|Fl|ASCIIHexDecode|AHx|LZWDecode|LZW|RunLengthDecode|RL)\b/g;
  let fm;
  while ((fm = fRe.exec(filterStr)) !== null) filters.push(fm[1]);

  let buf = data;
  for (const filter of filters) {
    if (!buf) return null;
    if (filter === "ASCII85Decode" || filter === "A85") {
      buf = decodeASCII85(buf);
    } else if (filter === "FlateDecode" || filter === "Fl") {
      try { buf = zlib.inflateSync(buf, { maxOutputLength: 5 * 1024 * 1024 }); }
      catch (e) {
        try { buf = zlib.inflateRawSync(buf, { maxOutputLength: 5 * 1024 * 1024 }); }
        catch (e2) { return null; }
      }
    } else if (filter === "ASCIIHexDecode" || filter === "AHx") {
      const hex = buf.toString("ascii").replace(/\s/g, "").replace(/>$/, "");
      buf = Buffer.from(hex, "hex");
    }
    // LZW, RunLength: desteklenmiyor, null döndür
    else { return null; }
  }
  return buf;
}

// Windows-1252 / PDFDocEncoding → Unicode dönüşüm tablosu
// (PDF'lerin çoğu Türkçe karakterleri bu kodlamada saklar)
// PDF'lerde sıkça kullanılan karakter kodlama haritaları.
// Öncelik sırası: PDF kullanılan encoding'e göre dinamik seçilir.

// Windows-1252 (cp1252) — Batı Avrupa PDF'leri için
const WIN1252_MAP = {
  0x80: "\u20AC", 0x82: "\u201A", 0x83: "\u0192", 0x84: "\u201E", 0x85: "\u2026",
  0x86: "\u2020", 0x87: "\u2021", 0x88: "\u02C6", 0x89: "\u2030", 0x8A: "\u0160",
  0x8B: "\u2039", 0x8C: "\u0152", 0x8E: "\u017D", 0x91: "\u2018", 0x92: "\u2019",
  0x93: "\u201C", 0x94: "\u201D", 0x95: "\u2022", 0x96: "\u2013", 0x97: "\u2014",
  0x98: "\u02DC", 0x99: "\u2122", 0x9A: "\u0161", 0x9B: "\u203A", 0x9C: "\u0153",
  0x9E: "\u017E", 0x9F: "\u0178",
};

// Windows-1254 (cp1254) — Türkçe PDF'ler için (ISO-8859-9 uyumlu)
// cp1252 ile farklar: 0xD0=Ğ, 0xDD=İ, 0xDE=Ş, 0xF0=ğ, 0xFD=ı, 0xFE=ş
const WIN1254_OVERRIDE = {
  0xD0: "\u011E", // Ğ
  0xDD: "\u0130", // İ
  0xDE: "\u015E", // Ş
  0xF0: "\u011F", // ğ
  0xFD: "\u0131", // ı
  0xFE: "\u015F", // ş
  // cp1254'ün cp1252'den farklı olduğu diğer noktalar
  0x80: "\u20AC",
  0x8A: "\u015E", // bazı eski encoderlarda Ş burada
  0x8C: "\u0152",
  0x9A: "\u015F", // ş
  0x9C: "\u0153",
};

// Tam WIN1254 haritası (cp1254): cp1252 + Türkçe override
const WIN1254_MAP = { ...WIN1252_MAP, ...WIN1254_OVERRIDE };

// PDF metninde Türkçe olup olmadığını tahmin et
// (ilk 200 char içinde Türkçe büyük harf range'i var mı?)
function detectTurkishEncoding(rawStr) {
  // 0xD0,0xDD,0xDE (Ğ,İ,Ş) veya 0xF0,0xFD,0xFE (ğ,ı,ş) byte'ları varsa muhtemelen Türkçe
  for (let i = 0; i < Math.min(rawStr.length, 300); i++) {
    const c = rawStr.charCodeAt(i);
    if (c === 0xD0 || c === 0xDD || c === 0xDE || c === 0xF0 || c === 0xFD || c === 0xFE) return true;
  }
  return false;
}

// Birleşik karakter haritası: önce Türkçe'yi dene, yoksa Latin1
function getCharMap(rawStr) {
  return detectTurkishEncoding(rawStr) ? WIN1254_MAP : WIN1252_MAP;
}

// PDF string'in UTF-16BE olup olmadığını kontrol et
// UTF-16BE: \xFE\xFF BOM ile başlar VEYA alternatif \x00+ASCII pattern'i var
function isUtf16BE(raw) {
  // BOM kontrolü: \xFE\xFF
  if (raw.length >= 2 && raw.charCodeAt(0) === 0xFE && raw.charCodeAt(1) === 0xFF) return true;
  // \x00 + ASCII çift pattern: ilk 20 byte'ın yarısından fazlası çift indexte \x00 ise UTF-16BE
  if (raw.length < 4) return false;
  let nullCount = 0;
  const checkLen = Math.min(raw.length, 40);
  for (let i = 0; i < checkLen - 1; i += 2) {
    if (raw.charCodeAt(i) === 0x00) nullCount++;
  }
  return nullCount >= Math.floor(checkLen / 4); // %50+ çift-index null → UTF-16BE
}

// UTF-16BE string'i düz metne dönüştür (kaçış dizileri çözüldükten sonra)
function decodeUtf16BEPdfString(raw) {
  // Önce octal/backslash escape'leri byte dizisine çevir
  const bytes = [];
  let i = 0;
  // BOM varsa atla
  if (raw.length >= 2 && raw.charCodeAt(0) === 0xFE && raw.charCodeAt(1) === 0xFF) i = 2;
  while (i < raw.length) {
    if (raw[i] === "\\") {
      const next = raw[i + 1];
      if (next === "n") { bytes.push(0x00, 0x20); i += 2; continue; }
      if (next === "r") { bytes.push(0x00, 0x20); i += 2; continue; }
      if (next === "t") { bytes.push(0x00, 0x20); i += 2; continue; }
      if (next === "(") { bytes.push(0x00, 0x28); i += 2; continue; }
      if (next === ")") { bytes.push(0x00, 0x29); i += 2; continue; }
      if (next === "\\") { bytes.push(0x00, 0x5C); i += 2; continue; }
      const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/);
      if (oct) {
        bytes.push(parseInt(oct[0], 8));
        i += 1 + oct[0].length;
        continue;
      }
      bytes.push(raw.charCodeAt(i + 1) || 0); i += 2; continue;
    }
    bytes.push(raw.charCodeAt(i));
    i++;
  }
  // Byte çiftlerini UTF-16BE olarak oku
  let result = "";
  for (let j = 0; j + 1 < bytes.length; j += 2) {
    const codePoint = (bytes[j] << 8) | bytes[j + 1];
    if (codePoint === 0) continue; // null karakter atla
    if (codePoint >= 0x20) result += String.fromCodePoint(codePoint);
  }
  return result;
}

// PDF octal kaçış dizisini byte değerine dönüştür, sonra Win1254/Win1252 uygula
function pdfStringDecode(raw) {
  // UTF-16BE tespiti — en yaygın unicode PDF encoding'i
  if (isUtf16BE(raw)) return decodeUtf16BEPdfString(raw);

  const charMap = getCharMap(raw); // Türkçe PDF ise WIN1254, değilse WIN1252
  let result = "";
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === "\\") {
      const next = raw[i + 1];
      if (next === "n") { result += " "; i += 2; continue; }
      if (next === "r") { result += " "; i += 2; continue; }
      if (next === "t") { result += " "; i += 2; continue; }
      if (next === "(") { result += "("; i += 2; continue; }
      if (next === ")") { result += ")"; i += 2; continue; }
      if (next === "\\") { result += "\\"; i += 2; continue; }
      // Octal: \ddd
      const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/);
      if (oct) {
        const byte = parseInt(oct[0], 8);
        result += charMap[byte] || (byte >= 0x20 ? String.fromCharCode(byte) : "");
        i += 1 + oct[0].length;
        continue;
      }
      result += next || ""; i += 2; continue;
    }
    // Normal karakter — önce charMap'e bak, sonra doğrudan kullan
    const code = raw.charCodeAt(i);
    if (code >= 0x20 && code < 0x80) {
      result += raw[i]; // Standart ASCII — doğrudan
    } else if (code >= 0x80) {
      result += charMap[code] || String.fromCharCode(code);
    }
    i++;
  }
  return result;
}

// ToUnicode CMap parse: PDF CMap stream'inden CID→Unicode tablosu çıkar
function parseCMapStream(cmapText) {
  const cmap = {};
  // beginbfchar bölümü: <srcCID> <dstUnicode>
  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let bm;
  while ((bm = bfcharRe.exec(cmapText)) !== null) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pm;
    while ((pm = pairRe.exec(bm[1])) !== null) {
      const src = parseInt(pm[1], 16);
      const dst = parseInt(pm[2], 16);
      if (dst >= 0x0020) cmap[src] = String.fromCodePoint(dst);
    }
  }
  // beginbfrange bölümü: <start> <end> <dstStart>
  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((bm = bfrangeRe.exec(cmapText)) !== null) {
    const tripleRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let tm;
    while ((tm = tripleRe.exec(bm[1])) !== null) {
      const start = parseInt(tm[1], 16);
      const end = parseInt(tm[2], 16);
      const dst = parseInt(tm[3], 16);
      for (let offset = 0; offset <= end - start; offset++) {
        const cp = dst + offset;
        if (cp >= 0x0020) cmap[start + offset] = String.fromCodePoint(cp);
      }
    }
  }
  return cmap;
}

// Hex string'i CID haritalarından çöz: <XXXX> veya <XX>
function decodeHexPdfString(hexStr, cidMaps) {
  const clean = hexStr.replace(/\s/g, "");
  // Önce 2-byte CID dene (2-byte hex = 1 char), sonra 1-byte
  // Hem 4 hex karakter (2 byte CID) hem de 2 hex karakter (1 byte CID) destekle
  let result = "";
  const step = clean.length >= 4 && clean.length % 4 === 0 ? 4 : 2;
  for (let i = 0; i < clean.length; i += step) {
    const chunk = clean.slice(i, i + step);
    if (!chunk || chunk.length < 2) continue;
    const cid = parseInt(chunk, 16);
    let ch = "";
    // Her haritayı sırayla dene, ilk bulduğu sonucu al
    for (const cmap of cidMaps) {
      if (cmap[cid] !== undefined) { ch = cmap[cid]; break; }
    }
    if (ch) result += ch;
  }
  return result;
}

// BT...ET bloklarından metin çıkar
// cidMaps: ToUnicode haritaları dizisi (extractPdfText tarafından doldurulur)
function extractFromBTET(text, cidMaps) {
  const maps = cidMaps || [];
  let result = "";
  const btRe = /BT[\s\S]{0,8000}?ET/g;
  let m;
  while ((m = btRe.exec(text)) !== null) {
    const block = m[0];
    // Hem (string) Tj hem <hex> Tj formlarını aynı geçişte işle
    // Token tabanlı tarama: /Fx Tf | (str) Tj | <hex> Tj | [(...)...] TJ | [<hex>...] TJ
    let currentMaps = maps; // aktif font için harita listesi (ileride font tracking yapılabilir)
    const tokenRe = /\/([A-Za-z]+\d*)\s+[\d.]+\s+Tf|\(([^)\\]|\\[\s\S])*\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|\[([^\]]*)\]\s*TJ/g;
    let t;
    while ((t = tokenRe.exec(block)) !== null) {
      const token = t[0];
      if (/\s+Tf$/.test(token)) {
        // Font değişikliği — ileride per-font CMap tracking için yer bırakıldı
        // Şimdilik tüm haritalar kullanılmaya devam ediyor
      } else if (token.startsWith("(")) {
        // (string) Tj
        const inner = token.slice(1, token.lastIndexOf(")"));
        result += pdfStringDecode(inner) + " ";
      } else if (token.startsWith("<")) {
        // <hex> Tj
        const hexStr = token.slice(1, token.indexOf(">"));
        const decoded = decodeHexPdfString(hexStr, currentMaps);
        if (decoded) result += decoded;
        else result += " "; // bilinmeyen CID → boşluk bırak
      } else if (token.startsWith("[")) {
        // [(str)(str)...] TJ veya [<hex><hex>...] TJ
        const inner = t[4] || "";
        // Parantez string'leri
        const partsStr = inner.match(/\(([^)\\]|\\[\s\S])*\)/g) || [];
        partsStr.forEach(p => { result += pdfStringDecode(p.slice(1, -1)) + " "; });
        // Hex string'leri
        const partsHex = inner.match(/<[0-9A-Fa-f\s]+>/g) || [];
        partsHex.forEach(h => {
          const decoded = decodeHexPdfString(h.slice(1, -1), currentMaps);
          if (decoded) result += decoded;
        });
        if (partsStr.length > 0 || partsHex.length > 0) result += " ";
      }
    }
  }
  return result;
}

function extractPdfText(pdfBuf) {
  try {
    // PDF'i binary string olarak oku
    const str = pdfBuf.toString("binary");
    let allText = "";

    // ── Aşama 1: ToUnicode CMap stream'lerini topla ─────────────────────────
    // CID fontlu PDF'ler (2025_ucret.pdf gibi) hex string kullanır: <XXXX> Tj
    // Bu stream'ler BT/ET bloklarından ÖNCE geldiği için ayrı geçişte toplanır.
    const cidMaps = [];
    const cmapStreamRe = /<<([\s\S]{1,800}?)>>\s*stream\r?\n([\s\S]+?)(?:\r?\n)?endstream/g;
    let cmapMatch;
    while ((cmapMatch = cmapStreamRe.exec(str)) !== null) {
      const hdr = cmapMatch[1];
      const data = Buffer.from(cmapMatch[2], "binary");
      if (!/\/Filter/.test(hdr)) continue;
      const dec = decompressPdfStream(data, hdr);
      if (!dec) continue;
      const decText = dec.toString("latin1");
      if (/beginbfchar|beginbfrange/i.test(decText.slice(0, 600))) {
        const cmap = parseCMapStream(decText);
        if (Object.keys(cmap).length > 0) cidMaps.push(cmap);
      }
    }

    // ── Aşama 2: İçerik stream'lerini işle ─────────────────────────────────

    // Her stream bloğunu işle
    // <<...>> stream ... endstream
    const streamRe = /<<([\s\S]{1,800}?)>>\s*stream\r?\n([\s\S]+?)(?:\r?\n)?endstream/g;
    let m;
    while ((m = streamRe.exec(str)) !== null) {
      const hdr = m[1];
      const data = Buffer.from(m[2], "binary");

      // Sadece metin içerebilecek stream'ler — metadata/image/xobject atla
      if (/\/Subtype\s*\/Image/.test(hdr)) continue;
      if (/\/Type\s*\/XObject/.test(hdr) && !/\/Subtype\s*\/Form/.test(hdr)) continue;
      if (/\/Type\s*\/Metadata/.test(hdr)) continue; // XMP metadata stream — atla

      // Font ve encoding stream'lerini atla (gömülü font binary'leri, CMap tabloları)
      if (/\/Type\s*\/Font/.test(hdr)) continue;
      if (/\/Type\s*\/CMap/.test(hdr)) continue;
      if (/\/Type\s*\/FontDescriptor/.test(hdr)) continue;
      if (/\/Subtype\s*\/(Type1C?|TrueType|CIDFontType[02]|OpenType|Type3)/.test(hdr)) continue;
      // CMap stream'leri (begincmap içerenleri) — decompress sonrası kontrol ediliyor

      let streamText = null;

      if (/\/Filter/.test(hdr)) {
        const decompressed = decompressPdfStream(data, hdr);
        if (decompressed) {
          // latin1 kullan: utf8 ile decode edilirse 0xDD gibi Türkçe byte'lar
          // U+FFFD'ye dönüşür ve WIN1254_MAP çalışmaz.
          streamText = decompressed.toString("latin1");
        }
      } else {
        // Filtre yok — ham metin
        streamText = data.toString("latin1");
      }

      if (!streamText) continue;

      // ── Decompress sonrası ek filtreler ─────────────────────────────────
      // CMap stream'leri: gömülü font karakter haritaları — atla
      if (/begincmap|endcmap|beginbfchar|beginbfrange/i.test(streamText.slice(0, 600))) continue;

      // TrueType/OpenType font binary: 3+ font tablo adı = font verisi — atla
      const FONT_TABLES = ["cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "prep", "cvt ", "fpgm", "name", "post", "OS/2"];
      const sliceCheck = streamText.slice(0, 2000);
      if (FONT_TABLES.filter(t => sliceCheck.includes(t)).length >= 3) continue;

      // PostScript / Type1 font verileri
      if (/\/FontName|\/CharStrings|\/Subrs|currentdict\s+end|^%!PS-AdobeFont/i.test(streamText.slice(0, 400))) continue;

      // BT/ET metin blokları — cidMaps: CID fontlu PDF'ler için ToUnicode haritaları
      const btText = extractFromBTET(streamText, cidMaps);
      if (btText.trim()) {
        const btWords = (btText.match(/[a-zA-ZğüşıöçĞÜŞİÖÇ\u00C0-\u024F]{2,}/gu) || []).length;
        if (btWords >= 1) allText += btText;
        continue;
      }

      // BT/ET yoksa sadece gerçek metin stream'leri kabul et (form fields, annotations)
      // XMP metadata / XML / PostScript stream'lerini atla
      if (/^<\?xpacket|^<x:xmpmeta|^<\?xml/i.test(streamText.trimStart())) continue;
      if (/xmpMM:|rdf:RDF|xmp:Creator|\/CreationDate|\/Producer/.test(streamText.slice(0, 400))) continue;
      if (/^\s*%!PS|^\s*%PDF/.test(streamText)) continue;

      // Türkçe dahil Latin karakterlere izin ver
      const printable = streamText
        .replace(/[^\x20-\x7E\u00C0-\u024F\u011E\u011F\u0130\u0131\u015E\u015F\n\t]/g, " ")
        .replace(/\s{3,}/g, "  ")
        .trim();

      // Çok sıkı kalite filtresi
      const wordCount = (printable.match(/[a-zA-ZğüşıöçĞÜŞİÖÇ]{3,}/g) || []).length;
      const letterCount = (printable.match(/[a-zA-ZğüşıöçĞÜŞİÖÇ]/g) || []).length;
      const nonSpaceLen = printable.replace(/\s/g, "").length;
      const letterRatio = letterCount / Math.max(1, nonSpaceLen);
      const symbolCount = (printable.match(/[^a-zA-ZğüşıöçĞÜŞİÖÇ\d\s.,;:!?'"()\-]/g) || []).length;
      const symbolRatio = symbolCount / Math.max(1, nonSpaceLen);

      // En az 4 kelime, %30+ harf, %20'den az özel sembol
      if (wordCount >= 4 && letterRatio >= 0.30 && symbolRatio < 0.20) {
        allText += " " + printable;
      }
    }

    return allText.replace(/\s{2,}/g, " ").trim().slice(0, 500000);
  } catch (e) {
    console.error("🔴 [FTS] extractPdfText hata:", e.message);
    return "";
  }
}

// ── DOC (Word 97-2003 binary) — basit metin tarama ──────────────────────────
function extractDocText(buf) {
  try {
    // DOC binary formatından görünür Unicode metin dizilerini çıkar
    let text = "";

    // UTF-16LE okuma: Word DOC genellikle Unicode içerir
    const str16 = buf.toString("utf16le");
    // Sadece gerçek sözcük karakterleri: en az 3 harf içeren, 5+ karakter dizileri
    const chunks16 = str16.match(/[a-zA-ZğüşıöçĞÜŞİÖÇa-zA-Z\u00C0-\u024F\d\s.,;:!?'"()\-]{5,}/g) || [];
    // Her chunk için en az 3 harf içermeli (binary garbage eleme)
    const filtered16 = chunks16.filter(c => (c.match(/[a-zA-ZğüşıöçĞÜŞİÖÇ]/g) || []).length >= 3);
    text = filtered16.join(" ");

    // Eğer yeterli metin bulunamazsa Latin-1 fallback
    if (text.replace(/\s/g, "").length < 80) {
      const str8 = buf.toString("latin1");
      const chunks8 = str8.match(/[\x20-\x7E]{6,}/g) || [];
      const filtered8 = chunks8.filter(c => {
        const letters = (c.match(/[a-zA-Z]/g) || []).length;
        return letters >= 4 && letters / c.length > 0.4; // %40+ harf oranı
      });
      text = filtered8.join(" ");
    }

    // Son kalite kontrolü: gerçek kelime sayısı
    const wordCount = (text.match(/\b[a-zA-ZğüşıöçĞÜŞİÖÇ]{3,}\b/g) || []).length;
    if (wordCount < 5) return ""; // Anlamsız binary — boş döndür

    return text.replace(/\s{2,}/g, " ").trim().slice(0, 500000);
  } catch (e) {
    return "";
  }
}

// ── Ana dispatcher ──────────────────────────────────────────────────────────
function extractTextFromFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  try {
    // Metin tabanlı dosyalar — doğrudan oku
    if ([".txt", ".md", ".json", ".xml", ".csv", ".html", ".htm",
      ".js", ".ts", ".css", ".log", ".ini", ".cfg", ".yaml", ".yml"].includes(ext)) {
      return fs.readFileSync(filePath, "utf8").slice(0, 500000);
    }

    const buf = fs.readFileSync(filePath);

    // DOCX / ODT / DOTX (ZIP tabanlı)
    if ([".docx", ".odt", ".dotx", ".docm"].includes(ext)) {
      if (buf[0] === 0x50 && buf[1] === 0x4B) return extractDocxText(buf);
      return "";
    }

    // DOC / DOT — ZIP header varsa LibreOffice ODT-as-doc, yoksa Word 97-2003 binary
    if (ext === ".doc" || ext === ".dot") {
      if (buf[0] === 0x50 && buf[1] === 0x4B) return extractDocxText(buf);
      // Word 97-2003 binary: 0xD0 0xCF imzası (OLE2 Compound Document)
      if (buf[0] === 0xD0 && buf[1] === 0xCF) return extractDocText(buf);
      // Belirsiz — yine de dene
      return extractDocText(buf);
    }

    // XLSX (ZIP tabanlı)
    if (ext === ".xlsx") {
      if (buf[0] === 0x50 && buf[1] === 0x4B) return extractXlsxText(buf);
      return "";
    }

    // PDF
    if (ext === ".pdf") {
      return extractPdfText(buf);
    }

    // UDF — UYAP Doküman Formatı (ZIP tabanlı, content.xml + CDATA)
    if (ext === ".udf") {
      if (buf[0] === 0x50 && buf[1] === 0x4B) return extractUdfText(buf);
      return null; // ZIP imzası yoksa desteklenmiyor
    }

    // Desteklenmeyen binary format
    return null;
  } catch (e) {
    console.error("🔴 [FTS] extractTextFromFile hata:", filePath, e.message);
    return null;
  }
}

// Snippet oluştur: arama teriminin etrafındaki bağlamı göster
function buildSnippet(text, query, contextLen = 120) {
  if (!text || !query) return "";
  const lower = text.toLowerCase();
  const qLower = query.toLowerCase();
  const pos = lower.indexOf(qLower);
  if (pos === -1) return "";

  const start = Math.max(0, pos - contextLen);
  const end = Math.min(text.length, pos + query.length + contextLen);
  let snippet = text.slice(start, end).replace(/\r?\n/g, " ").replace(/\s{2,}/g, " ").trim();

  if (start > 0) snippet = "..." + snippet;
  if (end < text.length) snippet = snippet + "...";

  // Bulunan terimi işaretle (||MARK_START|| ve ||MARK_END|| ile, render'da <mark> olacak)
  const markRe = new RegExp(qLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  snippet = snippet.replace(markRe, m => `||MARK_START||${m}||MARK_END||`);

  return snippet;
}

// IPC: Full-text search
ipcMain.handle("full-text-search", async (_, { query = "", dateFrom = "", dateTo = "", scope = "both", page = 0, pageSize = 20 }) => {
  console.log("🟢 [FTS] full-text-search:", { query, dateFrom, dateTo, scope, page, pageSize });

  if (!query || query.trim().length < 2) {
    return { results: [], total: 0, page: 0 };
  }

  const q = query.trim();
  const allHits = [];

  // ── GÜN DOSYALARI ──
  if ((scope === "both" || scope === "days") && fs.existsSync(DATA_ROOT)) {
    const days = fs.readdirSync(DATA_ROOT)
      .filter(name => {
        const full = path.join(DATA_ROOT, name);
        return fs.statSync(full).isDirectory() && name !== "folders" && /^\d{4}-\d{2}-\d{2}$/.test(name);
      })
      .sort()
      .reverse();

    for (const day of days) {
      if (dateFrom && day < dateFrom) continue;
      if (dateTo && day > dateTo) continue;

      const dayDir = path.join(DATA_ROOT, day);
      const files = fs.readdirSync(dayDir).filter(f => f !== "meta.json" && f !== "note_autosave.md");

      for (const file of files) {
        const filePath = path.join(dayDir, file);
        const text = extractTextFromFile(filePath);
        if (!text) continue;

        const lowerText = text.toLowerCase();
        const lowerQ = q.toLowerCase();

        if (!lowerText.includes(lowerQ)) continue;

        // Kaç tane eşleşme var?
        const matchCount = (lowerText.match(new RegExp(lowerQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;

        allHits.push({
          type: "day",
          date: day,
          file,
          ext: path.extname(file).replace(".", "").toLowerCase(),
          snippet: buildSnippet(text, q),
          matchCount,
          location: null
        });
      }
    }
  }

  // ── KLASÖR DOSYALARI ──
  if (scope === "both" || scope === "folders") {
    const foldersRoot = path.join(DATA_ROOT, "folders");
    if (fs.existsSync(foldersRoot)) {
      function scanFolderFTS(dir, relBase) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relPath = relBase ? relBase + "/" + entry.name : entry.name;
          if (entry.isDirectory()) {
            scanFolderFTS(fullPath, relPath);
          } else if (!entry.name.startsWith(".")) {
            const text = extractTextFromFile(fullPath);
            if (!text) continue;

            const lowerText = text.toLowerCase();
            const lowerQ = q.toLowerCase();
            if (!lowerText.includes(lowerQ)) continue;

            const matchCount = (lowerText.match(new RegExp(lowerQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
            // folderPath = relBase (klasör), file = entry.name
            allHits.push({
              type: "folder",
              date: null,
              file: entry.name,
              folderRel: relBase || "",
              relPath: relPath,
              ext: path.extname(entry.name).replace(".", "").toLowerCase(),
              snippet: buildSnippet(text, q),
              matchCount,
              location: relBase || "Ana Klasör"
            });
          }
        }
      }
      scanFolderFTS(foldersRoot, "");
    }
  }

  // Eşleşme sayısına göre sırala (en çok eşleşen önce)
  allHits.sort((a, b) => b.matchCount - a.matchCount);

  const total = allHits.length;
  const results = allHits.slice(page * pageSize, (page + 1) * pageSize);

  console.log(`✅ [FTS] full-text-search: ${total} dosyada eşleşme bulundu`);
  return { results, total, page, pageSize };
});

// ── IPC: Dosya Önizleme ─────────────────────────────────────────────────────
// Bir dosyanın metin içeriğini ya da görsel verisini döndürür
ipcMain.handle("fts-preview-file", async (_, { type, date, relPath, file }) => {
  try {
    let filePath;
    if (type === "day") {
      filePath = path.join(DATA_ROOT, date, file);
    } else {
      filePath = path.join(DATA_ROOT, "folders", relPath || file);
    }
    if (!fs.existsSync(filePath)) return { error: "Dosya bulunamadı: " + file };

    const ext = path.extname(filePath).toLowerCase();

    // Görseller — base64
    const IMG = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".svg"];
    if (IMG.includes(ext)) {
      const b64 = fs.readFileSync(filePath).toString("base64");
      const mime = {
        ".png": "image/png", ".gif": "image/gif", ".svg": "image/svg+xml",
        ".bmp": "image/bmp", ".webp": "image/webp"
      }[ext] || "image/jpeg";
      return { type: "image", data: `data:${mime};base64,${b64}`, ext };
    }

    // PDF / Word → ayrı pencerede açılacak
    const RICH = [".pdf", ".docx", ".doc", ".dot", ".dotx", ".docm", ".odt"];
    if (RICH.includes(ext)) {
      return { type: "rich", filePath, ext };
    }

    // Metin tabanlı
    const text = extractTextFromFile(filePath);
    if (text === null) return { type: "binary", ext };
    if (!text) return { type: "empty", ext };
    return { type: "text", text: text.slice(0, 100000), ext };
  } catch (e) {
    console.error("🔴 [PREVIEW] fts-preview-file hata:", e.message);
    return { error: e.message };
  }
});

// ── Zengin önizleme penceresi ─────────────────────────────────────────────────
ipcMain.handle("open-rich-preview", async (_, { filePath, fileName, ext }) => {
  try {
    if (!fs.existsSync(filePath)) return { error: "Dosya bulunamadı" };

    // PDF — Electron native PDF görüntüleyici
    if (ext === ".pdf") {
      const w = new BrowserWindow({
        width: 900, height: 780,
        title: fileName || path.basename(filePath),
        show: false,
        webPreferences: { contextIsolation: false, nodeIntegration: false }
      });
      await w.loadURL("file:///" + filePath.replace(/\\/g, "/"));
      w.show();
      return { ok: true };
    }

    // DOCX / DOT / DOC / ODT — mammoth → HTML → geçici dosya → pencere
    const WORD = [".docx", ".dot", ".dotx", ".doc", ".docm", ".odt"];
    if (WORD.includes(ext)) {
      let htmlBody = "";
      if (mammoth) {
        try {
          const r = await mammoth.convertToHtml({ buffer: fs.readFileSync(filePath) });
          if (r.value && r.value.trim().length > 10) htmlBody = r.value;
        } catch (e) { }
      }
      if (!htmlBody) {
        const raw = extractTextFromFile(filePath) || "(İçerik okunamadı)";
        htmlBody = "<pre style='white-space:pre-wrap'>" +
          raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</pre>";
      }

      const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>${(fileName || "").replace(/</g, "&lt;")}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.7;
     color:#222;background:#f4f4f4;padding:30px}
.page{background:#fff;max-width:840px;margin:0 auto;padding:56px 72px;
      box-shadow:0 2px 16px rgba(0,0,0,.15);min-height:100vh}
table{border-collapse:collapse;width:100%;margin:8px 0}
td,th{border:1px solid #bbb;padding:5px 10px}
th{background:#f0f0f0;font-weight:700}
p{margin:0 0 8px}h1{font-size:18pt;margin:16px 0 8px}
h2{font-size:15pt;margin:14px 0 6px}h3{font-size:13pt;margin:12px 0 5px}
ul,ol{margin:4px 0 4px 22px}img{max-width:100%;height:auto}
strong,b{font-weight:700}em,i{font-style:italic}
</style></head><body><div class="page">${htmlBody}</div></body></html>`;

      const tmp = path.join(os.tmpdir(), "bys_preview_" + Date.now() + ".html");
      fs.writeFileSync(tmp, html, "utf8");
      const w = new BrowserWindow({
        width: 900, height: 780,
        title: fileName || path.basename(filePath),
        show: false,
        webPreferences: { contextIsolation: false, nodeIntegration: false }
      });
      await w.loadFile(tmp);
      w.show();
      w.on("closed", () => { try { fs.unlinkSync(tmp); } catch (e) { } });
      return { ok: true };
    }
    return { error: "Desteklenmeyen format: " + ext };
  } catch (e) {
    console.error("🔴 [RICH-PREVIEW]", e.message);
    return { error: e.message };
  }
});
