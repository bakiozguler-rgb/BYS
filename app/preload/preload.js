// ██████ TANI v1.0 — preload.js ██████
console.log('%c[TANI] preload.js YUKLENDI — ' + new Date().toLocaleTimeString(), 'background:#c00;color:#fff;font-size:14px;padding:4px 8px;');

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // ===== NOTE =====
  noteAutosave: (date, text) =>
    ipcRenderer.invoke("note-autosave", date, text),

  noteLoadAutosave: (date) =>
    ipcRenderer.invoke("note-load-autosave", date),

  noteSave: (date, text) =>
    ipcRenderer.invoke("note-save", date, text),

  noteSearch: (params) =>
    ipcRenderer.invoke("note-search", params),

  noteDelete: (date, file) =>
    ipcRenderer.invoke("note-delete", date, file),

  // ===== DAY FILES =====
  listDayFiles: (date) =>
    ipcRenderer.invoke("list-day-files", date),

  openFile: (date, file) =>
    ipcRenderer.invoke("open-file", date, file),

  createEmptyFile: (date, type) =>
    ipcRenderer.invoke("create-empty-file", date, type),

  uploadFromComputer: (date) =>
    ipcRenderer.invoke("upload-from-computer", date),

  loadFromHistory: (date) =>
    ipcRenderer.invoke("load-from-history", date),

  listAllDays: () =>
    ipcRenderer.invoke("list-all-days"),

  deleteDayFile: (date, file) =>
    ipcRenderer.invoke("delete-day-file", date, file),

  renameDayFile: (date, oldName, newName) =>
    ipcRenderer.invoke("rename-day-file", date, oldName, newName),

  showRenameDayFileDialog: (date, oldName) =>
    ipcRenderer.invoke("show-rename-day-file-dialog", date, oldName),

  saveToPc: (date, file) =>
    ipcRenderer.invoke("save-to-pc", date, file),

  saveDayFilesMultiPc: (date, files) =>
    ipcRenderer.invoke("save-day-files-multi-pc", date, files),

  showDayContext: (file, date) =>
    ipcRenderer.send("show-day-context", file, date),

  setPendingTransfer: (file, date) =>
    ipcRenderer.send("set-pending-transfer", file, date),

  onCtxDelete: (cb) => ipcRenderer.on("ctx-delete", (_, file, date) => cb(file, date)),
  onCtxRename: (cb) => ipcRenderer.on("ctx-rename", (_, file, date) => cb(file, date)),
  onCtxSavePc: (cb) => ipcRenderer.on("ctx-save-pc", (_, file, date) => cb(file, date)),
  onCtxSaveFolder: (cb) => ipcRenderer.on("ctx-save-folder", (_, file, date) => cb(file, date)),
  onCtxPreview: (cb) => ipcRenderer.on("ctx-preview", (_, file, date) => cb(file, date)),

  onCtxCopyToToday: (cb) => ipcRenderer.on("ctx-copy-to-today", (_, file, date) => cb(file, date)),

  copyFileToToday: (date, file) =>
    ipcRenderer.invoke("copy-file-to-today", date, file),

  copyFileToFolder: (date, file, folderPath) =>
    ipcRenderer.invoke("copy-file-to-folder", date, file, folderPath),

  // ===== FOLDER WINDOW =====
  openFolderWindow: (forceNew) =>
    ipcRenderer.send("open-folder-window", forceNew || false),


  // ===== FOLDER PANEL CONTROL =====
  onOpenFolderPanel: (cb) =>
    ipcRenderer.on("open-folder-panel", () => cb()),



  // ===== FOLDER CONTENT =====
  listFolderContent: (p) =>
    ipcRenderer.invoke("list-folder-content", p),

  createFolder: (p, n) =>
    ipcRenderer.invoke("create-folder", p, n),

  commitPendingToFolder: (folderPath) =>
    ipcRenderer.invoke("commit-pending-to-folder", folderPath),

  copyPendingToFolder: (p) =>
    ipcRenderer.invoke("copy-pending-to-folder", p),

  closeFolderWindow: () =>
    ipcRenderer.send("close-folder-window"),

  // ===== MULTI DELETE =====
  deleteFolderItems: (p, arr) =>
    ipcRenderer.invoke("delete-folder-items", p, arr),

  // ===== FOLDER FILE OPERATIONS =====
  openFolderFile: (relPath) =>
    ipcRenderer.invoke("open-folder-file", relPath),

  showFolderContext: (item, selectedPaths) =>
    ipcRenderer.send("show-folder-context", item, selectedPaths || null),

  onFolderCtxOpen: (cb) =>
    ipcRenderer.on("folder-ctx-open", (_, item) => cb(item)),

  onFolderCtxDelete: (cb) =>
    ipcRenderer.on("folder-ctx-delete", (_, item) => cb(item)),

  onFolderCtxRename: (cb) =>
    ipcRenderer.on("folder-ctx-rename", (_, item) => cb(item)),

  onFolderCtxPreview: (cb) =>
    ipcRenderer.on("folder-ctx-preview", (_, item) => cb(item)),

  onFolderCtxTag: (cb) =>
    ipcRenderer.on("folder-ctx-tag", (_, item) => cb(item)),

  renameFolderItem: (oldPath, newName) =>
    ipcRenderer.invoke("rename-folder-item", oldPath, newName),

  showRenameDialog: (oldPath, oldName) =>
    ipcRenderer.invoke("show-rename-dialog", oldPath, oldName),

  saveFolderFileToPc: (relPath) =>
    ipcRenderer.invoke("save-folder-file-to-pc", relPath),

  saveFolderFileToDay: (relPath) =>
    ipcRenderer.invoke("save-folder-file-to-day", relPath),

  saveFolderFilesToDayMulti: (relPaths) =>
    ipcRenderer.invoke("save-folder-files-to-day-multi", relPaths),

  saveFolderFilesMultiPc: (relPaths) =>
    ipcRenderer.invoke("save-folder-files-multi-pc", relPaths),

  // ===== PEOPLE =====
  peopleList: () =>
    ipcRenderer.invoke("people-list"),

  peopleSave: (person) =>
    ipcRenderer.invoke("people-save", person),

  peopleDelete: (id) =>
    ipcRenderer.invoke("people-delete", id),

  // ===== AGENDA (AJANDA) =====
  agendaList: () =>
    ipcRenderer.invoke("agenda-list"),

  agendaSave: (item) =>
    ipcRenderer.invoke("agenda-save", item),

  agendaDelete: (id) =>
    ipcRenderer.invoke("agenda-delete", id),

  // ===== TAGS =====
  getDayMeta: (date) =>
    ipcRenderer.invoke("get-day-meta", date),

  setFileTags: (date, filename, tags) =>
    ipcRenderer.invoke("set-file-tags", date, filename, tags),

  getFolderMeta: (folderPath) =>
    ipcRenderer.invoke("get-folder-meta", folderPath),

  setFolderFileTags: (folderPath, filename, tags) =>
    ipcRenderer.invoke("set-folder-file-tags", folderPath, filename, tags),

  // ===== TÜM ETİKETLER =====
  getAllTags: () =>
    ipcRenderer.invoke("get-all-tags"),

  deleteTagGlobally: (tag) =>
    ipcRenderer.invoke("delete-tag-globally", tag),

  // ===== GLOBAL ARAMA =====
  searchFiles: (params) =>
    ipcRenderer.invoke("search-files", params),

  deleteFilesMulti: (items) =>
    ipcRenderer.invoke("delete-files-multi", items),

  // ===== YEDEKLEME =====
  backupGetSettings: () =>
    ipcRenderer.invoke("backup-get-settings"),

  backupSaveSettings: (settings) =>
    ipcRenderer.invoke("backup-save-settings", settings),

  backupNow: () =>
    ipcRenderer.invoke("backup-now"),

  backupChooseDir: () =>
    ipcRenderer.invoke("backup-choose-dir"),

  backupList: () =>
    ipcRenderer.invoke("backup-list"),

  backupRestore: (name) =>
    ipcRenderer.invoke("backup-restore", name),

  backupDelete: (name) =>
    ipcRenderer.invoke("backup-delete", name),

  backupOpenDir: () =>
    ipcRenderer.invoke("backup-open-dir"),

  backupDetectCloud: () =>
    ipcRenderer.invoke("backup-detect-cloud"),

  backupRelaunch: () =>
    ipcRenderer.invoke("backup-relaunch"),

  onBackupAutoDone: (cb) =>
    ipcRenderer.on("backup-auto-done", (_, result) => cb(result)),

  // ===== HATIRLATICILAR =====
  reminderList: () =>
    ipcRenderer.invoke("reminder-list"),

  reminderSave: (reminder) =>
    ipcRenderer.invoke("reminder-save", reminder),

  reminderDelete: (id) =>
    ipcRenderer.invoke("reminder-delete", id),

  reminderGetToday: () =>
    ipcRenderer.invoke("reminder-get-today"),

  reminderGetDays: () =>
    ipcRenderer.invoke("reminder-get-days"),

  reminderResetShown: (id) =>
    ipcRenderer.invoke("reminder-reset-shown", id),

  onRemindersFired: (cb) =>
    ipcRenderer.on("reminders-fired", (_, list) => cb(list)),

  // ===== KLASÖR PENCERE KONTROL (FRAMELESS) =====
  folderWinMinimize: () => ipcRenderer.send("folder-win-minimize"),
  folderWinMaximize: () => ipcRenderer.send("folder-win-maximize"),
  folderWinClose: () => ipcRenderer.send("folder-win-close"),

  // ===== KLASÖR PENDING READY =====
  onPendingReady: (cb) =>
    ipcRenderer.on("pending-ready", () => cb()),

  // ===== BREADCRUMB =====
  getFolderBreadcrumb: (p) =>
    ipcRenderer.invoke("get-folder-breadcrumb", p),

  // Sticky Notes
  stickyList: () => ipcRenderer.invoke("sticky-list"),
  stickySave: (note) => ipcRenderer.invoke("sticky-save", note),
  stickyDelete: (id) => ipcRenderer.invoke("sticky-delete", id),

  // ===== ÇOKLU TRANSFER =====
  setPendingTransfers: (transfers) =>
    ipcRenderer.send("set-pending-transfers", transfers),

  // ===== GÜN→GÜN ÇOKLU KOPYALA =====
  copyFilesToDate: (files, fromDate, toDate) =>
    ipcRenderer.invoke("copy-files-to-date", files, fromDate, toDate),

  // ===== KLASÖRE BİLGİSAYARDAN YÜKLE =====
  uploadToFolder: (folderRelPath) =>
    ipcRenderer.invoke("upload-to-folder", folderRelPath),

  // ===== YENİ KLASÖR CTX EVENTLER =====
  onFolderCtxSaveToDay: (cb) =>
    ipcRenderer.on("folder-ctx-save-to-day", (_, item) => cb(item)),

  onFolderCtxSaveToDayMulti: (cb) =>
    ipcRenderer.on("folder-ctx-save-to-day-multi", (_, paths) => cb(paths)),

  onFolderCtxSavePc: (cb) =>
    ipcRenderer.on("folder-ctx-save-pc", (_, item) => cb(item)),

  onFolderCtxSavePcMulti: (cb) =>
    ipcRenderer.on("folder-ctx-save-pc-multi", (_, paths) => cb(paths)),

  onFolderUploadDone: (cb) =>
    ipcRenderer.on("folder-upload-done", (_, result) => cb(result)),

  // ===== REFRESH DAY (gün→gün kopyalama sonrası) =====
  onRefreshDayFiles: (cb) =>
    ipcRenderer.on("refresh-day-files", (_, date) => cb(date)),

  // ===== FULL-TEXT SEARCH (İÇERİK ARAMA) =====
  fullTextSearch: (params) =>
    ipcRenderer.invoke("full-text-search", params),

  // ===== DOSYA ÖNİZLEME =====
  ftsPreviewFile: (params) =>
    ipcRenderer.invoke("fts-preview-file", params),

  openRichPreview: (params) =>
    ipcRenderer.invoke("open-rich-preview", params),

  // ===== FOLDER PANEL CONTROL =====
  onOpenFolderPanel: (cb) =>
    ipcRenderer.on("open-folder-panel", () => cb()),

});
// ============================================================
// KLASÖR PANELİ (TEK PENCERE) — renderer.js sonuna eklenecek
// ============================================================

// ██ initFolderPanel IIFE CALISIYOR — bu olmamalı! ██
console.log('%c[TANI] initFolderPanel() CALISTI! Bu preload.js icinden geliyor — HATALI', 'background:#ff6600;color:#fff;font-size:13px;padding:3px 6px;');
(function initFolderPanel() {
  const panel = document.getElementById("folderPanel");
  if (!panel) return;

  const btnOpen = document.getElementById("btnOpenFolders"); // Sidebar'daki klasörler butonu
  const btnClose = document.getElementById("btnCloseFolderPanel");
  const fileList = document.getElementById("folderFileList");
  const emptyState = document.getElementById("folderEmptyState");
  const breadcrumb = document.getElementById("folderBreadcrumb");
  const multiBar = document.getElementById("folderMultiBar");
  const multiCount = document.getElementById("folderMultiCount");

  // Butonlar
  const btnNewFolder = document.getElementById("btnFolderNewFolder");
  const btnUploadPC = document.getElementById("btnFolderUploadPC");
  const btnMultiSel = document.getElementById("btnFolderMultiSel");
  const btnMultiDelete = document.getElementById("btnFolderMultiDelete");
  const btnMultiCancel = document.getElementById("btnFolderMultiCancel");

  let currentPath = "";
  let multiSelectMode = false;
  let selectedItems = new Set();

  // ===== PANEL AÇ/KAPAT =====
  if (btnOpen) {
    btnOpen.addEventListener("click", () => {
      panel.style.display = "flex";
      document.body.classList.add("folder-panel-open");
      loadFolder("");
    });
  }

  if (btnClose) {
    btnClose.addEventListener("click", () => {
      panel.style.display = "none";
      document.body.classList.remove("folder-panel-open");
    });
  }

  // ===== KLASÖR YÜK =====
  async function loadFolder(path) {
    currentPath = path;
    selectedItems.clear();

    try {
      const items = await window.api.listFolderContent(path);
      renderBreadcrumb(path);
      renderFileList(items);
    } catch (err) {
      console.error("🔴 [FOLDER] Yükleme hatası:", err);
      showToast("✗ Klasör yüklenemedi", "error");
    }
  }

  // ===== BREADCRUMB =====
  function renderBreadcrumb(path) {
    breadcrumb.innerHTML = "";

    const home = document.createElement("span");
    home.className = "folder-crumb";
    home.textContent = "🏠 Ana Klasör";
    home.onclick = () => loadFolder("");
    breadcrumb.appendChild(home);

    if (path) {
      const parts = path.split(/[/\\]/).filter(Boolean);
      let accumulated = "";

      parts.forEach((part, i) => {
        const sep = document.createElement("span");
        sep.className = "folder-crumb-sep";
        sep.textContent = "›";
        breadcrumb.appendChild(sep);

        accumulated += (accumulated ? "/" : "") + part;
        const crumb = document.createElement("span");
        crumb.className = "folder-crumb";
        crumb.textContent = part;
        const pathCopy = accumulated;
        crumb.onclick = () => loadFolder(pathCopy);
        breadcrumb.appendChild(crumb);
      });
    }
  }

  // ===== DOSYA LİSTESİ =====
  function renderFileList(items) {
    fileList.innerHTML = "";

    if (!items || items.length === 0) {
      emptyState.style.display = "flex";
      return;
    }

    emptyState.style.display = "none";

    // Klasörler önce
    items.sort((a, b) => {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.localeCompare(b.name);
    });

    items.forEach(item => {
      const li = document.createElement("li");
      li.className = "folder-item" + (item.isFolder ? " folder" : "");

      if (multiSelectMode) {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.dataset.path = item.relativePath;
        cb.onchange = () => {
          if (cb.checked) selectedItems.add(item.relativePath);
          else selectedItems.delete(item.relativePath);
          multiCount.textContent = selectedItems.size + " seçili";
        };
        li.appendChild(cb);
      }

      const icon = document.createElement("span");
      icon.className = "folder-item-icon";
      icon.textContent = item.isFolder ? "📁" : getFileIcon(item.name);
      li.appendChild(icon);

      const name = document.createElement("span");
      name.className = "folder-item-name";
      name.textContent = item.name;
      li.appendChild(name);

      // Çift tık
      li.addEventListener("dblclick", () => {
        if (item.isFolder) {
          loadFolder(item.relativePath);
        } else {
          window.api.openFolderFile(item.relativePath);
        }
      });

      // Tek tık — seçim
      li.addEventListener("click", () => {
        if (!multiSelectMode) {
          fileList.querySelectorAll("li").forEach(x => x.classList.remove("folder-sel"));
          li.classList.add("folder-sel");
        }
      });

      fileList.appendChild(li);
    });
  }

  function getFileIcon(name) {
    const ext = name.split(".").pop().toLowerCase();
    if (ext === "pdf") return "📕";
    if (["doc", "docx"].includes(ext)) return "📘";
    if (["xls", "xlsx"].includes(ext)) return "📗";
    if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) return "🖼️";
    if (ext === "txt") return "📄";
    return "📄";
  }

  // ===== YENİ KLASÖR =====
  if (btnNewFolder) {
    btnNewFolder.addEventListener("click", async () => {
      const name = prompt("Yeni klasör adı:");
      if (!name || !name.trim()) return;

      try {
        await window.api.createFolder(currentPath, name.trim());
        showToast("✓ Klasör oluşturuldu", "success");
        loadFolder(currentPath);
      } catch (err) {
        console.error("🔴 [FOLDER] Klasör oluşturma hatası:", err);
        showToast("✗ Klasör oluşturulamadı", "error");
      }
    });
  }

  // ===== BİLGİSAYARDAN YÜKLE =====
  if (btnUploadPC) {
    btnUploadPC.addEventListener("click", async () => {
      try {
        const result = await window.api.uploadToFolder(currentPath);
        if (result && result.success) {
          showToast(`✓ ${result.count || 0} dosya yüklendi`, "success");
          loadFolder(currentPath);
        }
      } catch (err) {
        console.error("🔴 [FOLDER] Yükleme hatası:", err);
        showToast("✗ Dosya yüklenemedi", "error");
      }
    });
  }

  // ===== ÇOKLU SEÇİM =====
  if (btnMultiSel) {
    btnMultiSel.addEventListener("click", () => {
      multiSelectMode = true;
      multiBar.style.display = "flex";
      selectedItems.clear();
      loadFolder(currentPath);
    });
  }

  if (btnMultiCancel) {
    btnMultiCancel.addEventListener("click", () => {
      multiSelectMode = false;
      multiBar.style.display = "none";
      selectedItems.clear();
      loadFolder(currentPath);
    });
  }

  if (btnMultiDelete) {
    btnMultiDelete.addEventListener("click", async () => {
      if (selectedItems.size === 0) {
        showToast("⚠️ Seçili dosya yok", "warning");
        return;
      }

      if (!confirm(`${selectedItems.size} öğe silinsin mi?`)) return;

      try {
        await window.api.deleteFolderItems(currentPath, Array.from(selectedItems));
        showToast("✓ Dosyalar silindi", "success");
        multiSelectMode = false;
        multiBar.style.display = "none";
        selectedItems.clear();
        loadFolder(currentPath);
      } catch (err) {
        console.error("🔴 [FOLDER] Silme hatası:", err);
        showToast("✗ Silme başarısız", "error");
      }
    });
  }

})();
