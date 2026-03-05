"use strict";

// ─────────────────────────────────────────────────────────
//  KLASÖr PENCERESİ  –  folder.js
//  Özellikler:
//   • Sürüklenebilir başlık barı (-webkit-app-region: drag)
//   • Bilgisayardan Al (toolbar + sağ tık)
//   • Çoklu seçim (toolbar + Ctrl+Click)
//   • Sağ tık context menu (klasör / dosya)
//   • Breadcrumb navigasyon
// ─────────────────────────────────────────────────────────

// ── Pencere kontrolleri ───────────────────────────────────
document.getElementById("btnWinMin").onclick = () => window.api.folderWinMinimize();
document.getElementById("btnWinClose").onclick = () => window.api.folderWinClose();

// ── State ─────────────────────────────────────────────────
let currentPath = "";          // Şu anki relatif yol
let multiMode = false;       // Çoklu seçim modu
let ctrlSelected = new Set();   // Ctrl+click seçililer
let items = [];          // Son yüklenen öğe listesi

// ── DOM referansları ──────────────────────────────────────
const fileList = document.getElementById("fileList");
const emptyState = document.getElementById("emptyState");
const breadcrumb = document.getElementById("breadcrumb");
const multiBar = document.getElementById("multiBar");
const multiCount = document.getElementById("multiCount");
const btnNewFolder = document.getElementById("btnNewFolder");
const btnUploadPC = document.getElementById("btnUploadPC");
const btnMultiSel = document.getElementById("btnMultiSel");
const btnMultiDownload = document.getElementById("btnMultiDownload");
const btnMultiDel = document.getElementById("btnMultiDelete");
const btnMultiCancel = document.getElementById("btnMultiCancel");
const titleText = document.getElementById("titleText");

// ── Toast ─────────────────────────────────────────────────
function toast(msg, type = "info", dur = 2500) {
  // Basit float toast
  const t = document.createElement("div");
  const colors = { info: "#1565c0", success: "#2e7d32", error: "#c62828", warning: "#e65100" };
  t.style.cssText = [
    "position:fixed", "bottom:14px", "right:14px", "z-index:99999",
    "background:" + (colors[type] || "#333"),
    "color:white", "padding:9px 16px", "border-radius:8px",
    "font-size:12px", "font-weight:600",
    "box-shadow:0 4px 14px rgba(0,0,0,0.25)",
    "max-width:280px", "opacity:0", "transition:opacity 0.2s"
  ].join(";");
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => { t.style.opacity = "1"; });
  setTimeout(() => {
    t.style.opacity = "0";
    setTimeout(() => t.remove(), 220);
  }, dur);
}

// ── Inline Onay ───────────────────────────────────────────
function confirm(msg) {
  return new Promise(resolve => {
    const ov = document.getElementById("deleteOverlay");
    document.getElementById("deleteMsg").textContent = msg;
    ov.classList.add("active");
    const ok = () => { ov.classList.remove("active"); cleanup(); resolve(true); };
    const no = () => { ov.classList.remove("active"); cleanup(); resolve(false); };
    const ok_ = document.getElementById("btnDeleteOk");
    const no_ = document.getElementById("btnDeleteCancel");
    function cleanup() {
      ok_.onclick = null; no_.onclick = null;
      ov.onclick = null;
    }
    ok_.onclick = ok; no_.onclick = no;
    ov.onclick = (e) => { if (e.target === ov) no(); };
  });
}

// ── Yeniden Adlandır Dialog ───────────────────────────────
function promptRename(title, current) {
  return new Promise(resolve => {
    const ov = document.getElementById("renameOverlay");
    const inp = document.getElementById("renameInput");
    const ok = document.getElementById("btnRenameOk");
    const no = document.getElementById("btnRenameCancel");
    document.getElementById("renameDlgTitle").textContent = "✏️ " + title;
    inp.value = current;
    ov.classList.add("active");
    setTimeout(() => { inp.select(); inp.focus(); }, 80);

    function done(v) {
      ov.classList.remove("active");
      ok.onclick = null; no.onclick = null; ov.onclick = null;
      inp.onkeydown = null;
      resolve(v);
    }
    ok.onclick = () => done(inp.value.trim() || null);
    no.onclick = () => done(null);
    ov.onclick = (e) => { if (e.target === ov) done(null); };
    inp.onkeydown = (e) => {
      if (e.key === "Enter") done(inp.value.trim() || null);
      if (e.key === "Escape") done(null);
    };
  });
}

// ── Yeni Klasör Dialog ────────────────────────────────────
function promptNewFolder() {
  return new Promise(resolve => {
    const ov = document.getElementById("newFolderOverlay");
    const inp = document.getElementById("newFolderInput");
    const ok = document.getElementById("btnNFOk");
    const no = document.getElementById("btnNFCancel");
    inp.value = "";
    ov.classList.add("active");
    setTimeout(() => inp.focus(), 80);

    function done(v) {
      ov.classList.remove("active");
      ok.onclick = null; no.onclick = null;
      inp.onkeydown = null;
      resolve(v);
    }
    ok.onclick = () => done(inp.value.trim() || null);
    no.onclick = () => done(null);
    ov.onclick = (e) => { if (e.target === ov) done(null); };
    inp.onkeydown = (e) => {
      if (e.key === "Enter") done(inp.value.trim() || null);
      if (e.key === "Escape") done(null);
    };
  });
}

// ── Context Menu ──────────────────────────────────────────
let _activeCtx = null;

function closeCtx() {
  if (_activeCtx) { _activeCtx.remove(); _activeCtx = null; }
}

function buildCtxMenu(e, menuItems) {
  closeCtx();
  const menu = document.createElement("div");
  menu.className = "ctx-menu";

  menuItems.forEach(item => {
    if (item === "sep") {
      const d = document.createElement("div");
      d.className = "ctx-sep";
      menu.appendChild(d);
      return;
    }
    if (item.header) {
      const h = document.createElement("div");
      h.className = "ctx-header";
      h.textContent = item.header;
      menu.appendChild(h);
      return;
    }
    const row = document.createElement("div");
    row.className = "ctx-item" + (item.danger ? " danger" : "");
    row.textContent = item.label;
    row.onclick = () => { closeCtx(); item.fn && item.fn(); };
    menu.appendChild(row);
  });

  document.body.appendChild(menu);
  _activeCtx = menu;

  // Konumlandır
  const mw = menu.offsetWidth || 200;
  const mh = menu.offsetHeight || 10;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = e.clientX, top = e.clientY;
  if (left + mw > vw - 6) left = vw - mw - 6;
  if (top + mh > vh - 6) top = vh - mh - 6;
  if (left < 6) left = 6;
  if (top < 6) top = 6;
  menu.style.left = left + "px";
  menu.style.top = top + "px";
  menu.classList.add("visible");

  const close = (ev) => {
    if (!menu.contains(ev.target)) {
      closeCtx();
      document.removeEventListener("mousedown", close);
    }
  };
  setTimeout(() => document.addEventListener("mousedown", close), 10);
}

// ── Klasör içeriğini yükle ────────────────────────────────
async function loadContent(path_) {
  currentPath = path_ !== undefined ? path_ : currentPath;
  ctrlSelected.clear();
  updateMultiBar();

  try {
    items = await window.api.listFolderContent(currentPath);
    renderBreadcrumb();
    renderList();
    // Başlık güncelle
    if (currentPath) {
      const parts = currentPath.replace(/\\/g, "/").split("/");
      titleText.textContent = "📁 " + parts[parts.length - 1];
    } else {
      titleText.textContent = "Klasörler";
    }
  } catch (err) {
    console.error("Klasör yüklenemedi:", err);
    toast("✗ Klasör yüklenemedi", "error");
  }
}

// ── Breadcrumb ────────────────────────────────────────────
async function renderBreadcrumb() {
  try {
    const crumbs = await window.api.getFolderBreadcrumb(currentPath);
    breadcrumb.innerHTML = "";
    crumbs.forEach((c, i) => {
      const el = document.createElement("span");
      el.className = "crumb";
      el.textContent = c.icon + " " + c.label;
      el.onclick = () => loadContent(c.path);
      breadcrumb.appendChild(el);
      if (i < crumbs.length - 1) {
        const sep = document.createElement("span");
        sep.className = "crumb-sep";
        sep.textContent = "›";
        breadcrumb.appendChild(sep);
      }
    });
  } catch (e) { }
}

// ── Liste render ──────────────────────────────────────────
function fileIcon(name, type) {
  if (type === "folder") return "📁";
  const ext = name.split(".").pop().toLowerCase();
  if (["pdf"].includes(ext)) return "📕";
  if (["docx", "doc"].includes(ext)) return "📘";
  if (["xlsx", "xls"].includes(ext)) return "📗";
  if (["txt", "md"].includes(ext)) return "📄";
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(ext)) return "🖼️";
  if (["mp4", "avi", "mov", "mkv"].includes(ext)) return "🎬";
  if (["mp3", "wav", "ogg", "flac"].includes(ext)) return "🎵";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "🗜️";
  return "📎";
}

function renderList() {
  fileList.innerHTML = "";

  if (items.length === 0) {
    emptyState.classList.add("active");
    return;
  }
  emptyState.classList.remove("active");

  // Önce klasörler, sonra dosyalar
  const sorted = [...items].sort((a, b) => {
    if (a.type === "folder" && b.type !== "folder") return -1;
    if (a.type !== "folder" && b.type === "folder") return 1;
    return a.name.localeCompare(b.name, "tr");
  });

  sorted.forEach(item => {
    const li = document.createElement("li");
    if (item.type === "folder") li.classList.add("folder-item");

    // Çoklu seçim checkbox
    if (multiMode) {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = ctrlSelected.has(item.path);
      cb.onchange = () => {
        if (cb.checked) ctrlSelected.add(item.path);
        else ctrlSelected.delete(item.path);
        updateMultiBar();
      };
      li.appendChild(cb);
    }

    const icon = document.createElement("span");
    icon.className = "item-icon";
    icon.textContent = fileIcon(item.name, item.type);

    const name = document.createElement("span");
    name.className = "item-name";
    name.textContent = item.name;
    name.title = item.name;

    li.appendChild(icon);
    li.appendChild(name);

    // Ctrl+click çoklu seçim (multiMode olmadan da çalışır)
    li.addEventListener("mousedown", (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        if (ctrlSelected.has(item.path)) {
          ctrlSelected.delete(item.path);
          li.classList.remove("ctrl-sel");
        } else {
          ctrlSelected.add(item.path);
          li.classList.add("ctrl-sel");
        }
        updateMultiBar();
        return;
      }
    });

    // Ctrl seçimi görsel yansıma
    if (ctrlSelected.has(item.path)) li.classList.add("ctrl-sel");

    if (!multiMode) {
      li.addEventListener("click", (e) => {
        if (e.ctrlKey) return;
        if (item.type === "folder") {
          loadContent(item.path);
        } else {
          window.api.openFolderFile(item.path);
        }
      });
      li.addEventListener("dblclick", () => {
        if (item.type === "folder") loadContent(item.path);
        else window.api.openFolderFile(item.path);
      });
    }

    // Sağ tık menüsü
    li.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showItemCtxMenu(e, item);
    });

    fileList.appendChild(li);
  });
}

// ── Öğe için sağ tık menüsü ──────────────────────────────
function showItemCtxMenu(e, item) {
  // Ctrl-seçili varsa veya tıklanan ctrl-seçili ise → çoklu menü
  if (ctrlSelected.size > 0) {
    ctrlSelected.add(item.path); // tıklananı da ekle
    updateMultiBar();
    const cnt = ctrlSelected.size;

    // Yalnızca dosyalar seçiliyse PC'ye kaydet butonu ekle
    const selectedPathsArray = Array.from(ctrlSelected);
    const selectedItems = selectedPathsArray.map(p => items.find(i => i.path === p)).filter(Boolean);
    const allFiles = selectedItems.every(it => it.type !== "folder");

    const menuItems = [
      { header: "📦 " + cnt + " öğe seçili" },
    ];

    if (allFiles) {
      menuItems.push(
        { label: "💾 Hepsini PC'ye Kaydet", fn: () => multiSaveToPcFromSelection() },
        "sep"
      );
    }

    menuItems.push({ label: "🗑️ Seçilenleri Sil", danger: true, fn: () => deleteSelected() });

    buildCtxMenu(e, menuItems);
    return;
  }

  const menuItems = [];

  if (item.type === "folder") {
    menuItems.push({ label: "📂 Aç", fn: () => loadContent(item.path) });
    menuItems.push("sep");
    menuItems.push({ label: "💻 Bilgisayardan Al", fn: () => uploadToItem(item) });
    menuItems.push({ label: "📅 Güne Kaydet", fn: () => saveFolderToDay(item) });
  } else {
    menuItems.push({ label: "📂 Aç", fn: () => window.api.openFolderFile(item.path) });
    menuItems.push("sep");
    // ── Dosyalar için de Bilgisayardan Al (üst klasöre ekler) ──
    menuItems.push({ label: "💻 Bilgisayardan Al", fn: () => uploadToCurrent() });
    menuItems.push({ label: "📅 Güne Kaydet", fn: () => saveFolderFileToDay(item) });
    menuItems.push({ label: "💾 Bilgisayara Kaydet", fn: () => window.api.saveFolderFileToPc(item.path) });
  }

  menuItems.push("sep");
  menuItems.push({ label: "✏️ Yeniden Adlandır", fn: () => renameItem(item) });
  menuItems.push({ label: "🗑️ Sil", danger: true, fn: () => deleteSingle(item) });

  buildCtxMenu(e, menuItems);
}

// Klasör arka planına sağ tık → Bilgisayardan Al + Yeni Klasör
document.getElementById("contentArea").addEventListener("contextmenu", (e) => {
  if (e.target.closest("li")) return; // öğe üzerindeyse öğe menüsü
  e.preventDefault();
  buildCtxMenu(e, [
    { label: "📁 Yeni Klasör", fn: createFolder },
    { label: "💻 Bilgisayardan Al", fn: () => uploadToCurrent() },
  ]);
});

// ── Bilgisayardan Al (mevcut klasöre) ────────────────────
async function uploadToCurrent() {
  try {
    const res = await window.api.uploadToFolder(currentPath);
    if (res && res.success) {
      toast("✓ " + res.count + " dosya eklendi", "success");
      loadContent();
    } else if (res && res.count === 0) {
      toast("⚠️ Dosya seçilmedi", "warning");
    }
  } catch (err) {
    toast("✗ Yükleme başarısız", "error");
  }
}

// Belirli bir klasör öğesine Bilgisayardan Al
async function uploadToItem(item) {
  try {
    const res = await window.api.uploadToFolder(item.path);
    if (res && res.success) {
      toast("✓ " + res.count + " dosya eklendi", "success");
      loadContent();
    }
  } catch (err) {
    toast("✗ Yükleme başarısız", "error");
  }
}

// ── Yeni Klasör ───────────────────────────────────────────
async function createFolder() {
  const name = await promptNewFolder();
  if (!name) return;
  try {
    await window.api.createFolder(currentPath, name);
    toast("✓ Klasör oluşturuldu", "success");
    loadContent();
  } catch (err) {
    toast("✗ Oluşturulamadı", "error");
  }
}

// ── Yeniden Adlandır ──────────────────────────────────────
async function renameItem(item) {
  const newName = await promptRename("Yeniden Adlandır", item.name);
  if (!newName || newName === item.name) return;
  try {
    const res = await window.api.showRenameDialog(item.path, item.name);
    if (res && res.success) {
      toast("✓ Yeniden adlandırıldı", "success");
      loadContent();
    } else if (res && res.message && res.message !== "İptal edildi") {
      toast("⚠️ " + res.message, "warning");
    }
  } catch (err) {
    toast("✗ Hata: " + err.message, "error");
  }
}

// ── Tek öğe sil ───────────────────────────────────────────
async function deleteSingle(item) {
  const ok = await confirm('"' + item.name + '" silinsin mi?');
  if (!ok) return;
  try {
    await window.api.deleteFolderItems(currentPath, [item.path]);
    toast("✓ Silindi", "success");
    loadContent();
  } catch (err) {
    toast("✗ Silinemedi", "error");
  }
}

// ── Seçili öğeleri sil ───────────────────────────────────
async function deleteSelected() {
  const paths = Array.from(ctrlSelected);
  if (!paths.length) return;
  const ok = await confirm(paths.length + " öğe silinsin mi?");
  if (!ok) return;
  try {
    await window.api.deleteFolderItems(currentPath, paths);
    toast("✓ " + paths.length + " öğe silindi", "success");
    ctrlSelected.clear();
    exitMultiMode();
    loadContent();
  } catch (err) {
    toast("✗ Silinemedi", "error");
  }
}

// ── Çoklu İndirme ────────────────────────────────────────
async function multiSaveToPcFromSelection() {
  const paths = Array.from(ctrlSelected);
  if (!paths.length) return;

  // Klasörleri filtrele ve sadece dosyaları bul
  const filePaths = paths.filter(p => !p.endsWith("/")); // Basit bir klasör tespiti (veya items[] üzerinden yapıcaksak) ama folder.js'de item arrayimiz var

  const selectedItems = paths.map(p => items.find(i => i.path === p)).filter(Boolean);
  const filesArray = selectedItems.filter(it => it.type !== "folder");

  if (!filesArray.length) {
    toast("⚠️ Sadece dosyalar indirilebilir", "warning");
    return;
  }

  try {
    if (btnMultiDownload) {
      btnMultiDownload.disabled = true;
      btnMultiDownload.textContent = "İndiriliyor...";
    }

    const res = await window.api.saveFolderFilesMultiPc(filesArray.map(it => it.path));

    if (res && res.success) {
      toast(`✓ ${res.count} dosya indirildi`, "success");
      ctrlSelected.clear();
      exitMultiMode();
      loadContent();
    } else if (res && !res.canceled) {
      toast("✗ İndirme başarısız", "error");
    }
  } catch (err) {
    toast("✗ İndirme işlemi başarısız", "error");
  } finally {
    if (btnMultiDownload) {
      btnMultiDownload.disabled = false;
      btnMultiDownload.textContent = "⬇️ Seçilenleri İndir";
    }
  }
}

// ── Çoklu seçim modu ─────────────────────────────────────
function enterMultiMode() {
  multiMode = true;
  multiBar.classList.add("active");
  btnMultiSel.textContent = "☑️ Çıkış";
  ctrlSelected.clear();
  updateMultiBar();
  renderList();
}

function exitMultiMode() {
  multiMode = false;
  multiBar.classList.remove("active");
  btnMultiSel.textContent = "☑️ Çoklu Seç";
  ctrlSelected.clear();
  renderList();
}

function updateMultiBar() {
  const cnt = ctrlSelected.size;
  multiCount.textContent = cnt + " seçili";
  // Ctrl seçimleri varsa ama multiMode değilse bar'ı yine de göster
  if (cnt > 0 && !multiMode) {
    multiBar.classList.add("active");
  } else if (cnt === 0 && !multiMode) {
    multiBar.classList.remove("active");
  }
  // Tüm checkbox'ları güncelle
  fileList.querySelectorAll("input[type=checkbox]").forEach(cb => {
    const li = cb.closest("li");
    if (!li) return;
    // data-path'dan eşleştir
    const item_ = items.find(it => it.name === li.querySelector(".item-name").textContent);
    if (item_) cb.checked = ctrlSelected.has(item_.path);
  });
}

// ── Klasörden güne kaydet ─────────────────────────────────
async function saveFolderToDay(item) {
  // Klasörün içindeki dosyaları listele ve gün'e aktar
  try {
    const children = await window.api.listFolderContent(item.path);
    const files = children.filter(c => c.type === "file");
    if (files.length === 0) { toast("⚠️ Klasör boş", "warning"); return; }
    for (const f of files) {
      await window.api.saveFolderFileToDay(f.path);
    }
    toast("✓ " + files.length + " dosya güne kaydedildi", "success");
  } catch (err) {
    toast("✗ Hata: " + err.message, "error");
  }
}

async function saveFolderFileToDay(item) {
  try {
    await window.api.saveFolderFileToDay(item.path);
    toast("✓ Dosya güne kaydedildi", "success");
  } catch (err) {
    toast("✗ Hata", "error");
  }
}

// ── Toolbar butonları ─────────────────────────────────────
btnNewFolder.onclick = createFolder;
btnUploadPC.onclick = uploadToCurrent;
btnMultiSel.onclick = () => { if (multiMode) exitMultiMode(); else enterMultiMode(); };
btnMultiDownload.onclick = multiSaveToPcFromSelection;
btnMultiDel.onclick = deleteSelected;
btnMultiCancel.onclick = () => {
  ctrlSelected.clear();
  exitMultiMode();
};

// Yeni pencere aç (forceNew=true)
const btnNewWindow = document.getElementById("btnNewWindow");
if (btnNewWindow) btnNewWindow.onclick = () => window.api.openFolderWindow(true);

// ── Context menu event'leri (main.js'den gelen) ───────────
window.api.onFolderCtxDelete && window.api.onFolderCtxDelete(async (item) => {
  await deleteSingle(item);
});

window.api.onFolderCtxRename && window.api.onFolderCtxRename(async (item) => {
  await renameItem(item);
});

window.api.onFolderCtxSaveToDay && window.api.onFolderCtxSaveToDay(async (item) => {
  await saveFolderFileToDay(item);
});

window.api.onFolderCtxSavePc && window.api.onFolderCtxSavePc(async (item) => {
  try {
    await window.api.saveFolderFileToPc(item.path);
    toast("✓ Bilgisayara kaydedildi", "success");
  } catch (err) {
    toast("✗ Kaydetme başarısız", "error");
  }
});

window.api.onFolderUploadDone && window.api.onFolderUploadDone((result) => {
  if (result && result.count > 0) {
    toast("✓ " + result.count + " dosya eklendi", "success");
    loadContent();
  }
});

// ── Pending transfer (gün→klasör) ────────────────────────
window.api.onPendingReady && window.api.onPendingReady(async () => {
  // Dosyayı nereye aktaracağız? Mevcut klasöre aktar.
  try {
    const res = await window.api.commitPendingToFolder(currentPath);
    if (res && res.success) {
      toast("✓ " + res.count + " dosya klasöre eklendi", "success");
      loadContent();
    }
  } catch (err) {
    console.error("Pending transfer hatası:", err);
  }
});

// ── Klasördeki öğeye tıklandığında klasöre aktar ─────────
// (Dosya listesinde sağ tık → "Klasöre Kaydet" → bu pencere açılıyor)
// Folder'a tıkladığında o klasöre aktar
fileList.addEventListener("click", async (e) => {
  const li = e.target.closest("li");
  if (!li || e.ctrlKey) return;
  const nameTxt = li.querySelector(".item-name");
  if (!nameTxt) return;
  const item = items.find(i => i.name === nameTxt.textContent);
  if (!item || item.type !== "folder") return;
  // Klasör üzerine tıklandı – aktar
  // (navigasyon onclick zaten işliyor, sadece pending varsa aktar)
});

// ── Başlangıç yükleme ─────────────────────────────────────
loadContent("");
