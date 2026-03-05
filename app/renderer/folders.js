// ============================================================
// ELECTRON CONFIRM() FOCUS FIX — global override
// ============================================================
(function () {
  var _orig = window.confirm.bind(window);
  window.confirm = function (msg) {
    var result = _orig(msg);
    setTimeout(function () { try { window.focus(); } catch (e) { } }, 80);
    return result;
  };
})();

const list = document.getElementById("list");

const btnBack = document.getElementById("btnBack");
const btnNew = document.getElementById("btnNew");
const btnSave = document.getElementById("btnSave");
const btnClose = document.getElementById("btnClose");

const btnMulti = document.getElementById("btnMulti");
const multiBar = document.getElementById("multiBar");
const btnSelectAll = document.getElementById("btnSelectAll");
const btnMultiDownload = document.getElementById("btnMultiDownload");
const btnDeleteSelected = document.getElementById("btnDeleteSelected");
const btnCancelMulti = document.getElementById("btnCancelMulti");

const modal = document.getElementById("modalOverlay");
const input = document.getElementById("folderNameInput");
const modalSave = document.getElementById("modalSave");
const modalCancel = document.getElementById("modalCancel");

const contextMenu = document.getElementById("contextMenu");
let contextItem = null; // Sağ tık yapılan öğe

let currentPath = "";
let historyStack = [];

let selectedFolder = null;
let multiMode = false;
let selectedMulti = new Set();

// ── Sağ-tık çoklu seçim state'i ─────────────────────────────────────────────
// multiMode'dan bağımsız; sağ tık ile öğe seçmeyi sağlar.
let ctxSelected = new Set();   // seçili öğelerin path'leri
let ctxSelItems = new Map();   // path → {li, item} haritası

// ================= TOAST NOTIFICATION =================
function showToast(message, type = "info", duration = 2500) {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  // Trigger animation
  setTimeout(() => toast.classList.add("show"), 10);

  // Remove after duration
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ================= LOAD =================
async function load(p = "") {

  currentPath = p;
  selectedFolder = null;
  selectedMulti.clear();
  ctxSelected.clear();
  ctxSelItems.clear();

  window.renderBreadcrumb && window.renderBreadcrumb(p);

  const items = await window.api.listFolderContent(p);
  const meta = await window.api.getFolderMeta(p);
  const tags = meta?.tags || {};

  list.innerHTML = "";

  // ── Seçim yardımcıları ────────────────────────────────────────────────────
  function selectOne(path) {
    ctxSelected.clear();
    ctxSelItems.forEach(({ li: el }) => _unselectLi(el));
    ctxSelected.add(path);
    const entry = ctxSelItems.get(path);
    if (entry) _selectLi(entry.li);
  }
  function toggleOne(path) {
    const entry = ctxSelItems.get(path);
    if (!entry) return;
    if (ctxSelected.has(path)) {
      ctxSelected.delete(path);
      _unselectLi(entry.li);
    } else {
      ctxSelected.add(path);
      _selectLi(entry.li);
    }
  }
  function clearSelection() {
    ctxSelected.clear();
    ctxSelItems.forEach(({ li: el }) => _unselectLi(el));
  }

  items.forEach(i => {
    const li = document.createElement("li");
    li.style.cssText = "display:flex;align-items:center;gap:8px;transition:background 0.12s,border-color 0.12s;";
    li.dataset.path = i.path;

    // Çoklu seçim modu: checkbox
    if (multiMode) {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.dataset.path = i.path;
      cb.onchange = () => {
        if (cb.checked) { selectedMulti.add(i.path); ctxSelected.add(i.path); _selectLi(li); }
        else { selectedMulti.delete(i.path); ctxSelected.delete(i.path); _unselectLi(li); }
      };
      li.appendChild(cb);
    }

    const text = document.createElement("span");
    text.textContent = (i.type === "folder" ? "📁 " : "📄 ") + i.name;
    text.style.flex = "1";
    li.appendChild(text);

    // Etiketler
    if (i.type !== "folder" && tags[i.name]?.length > 0) {
      const tc = document.createElement("span");
      tc.style.cssText = "display:flex;gap:4px;margin-left:8px;";
      tags[i.name].forEach(tag => {
        const s = document.createElement("span");
        s.textContent = tag;
        s.style.cssText = "background:#e3f2fd;color:#1976d2;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;";
        tc.appendChild(s);
      });
      li.appendChild(tc);
    }

    ctxSelItems.set(i.path, { li, item: i });

    // ── Sol tık ─────────────────────────────────────────────────────────────
    li.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (multiMode) return; // multiMode'da checkbox yönetiyor

      if (e.ctrlKey || e.metaKey) {
        // Ctrl/Cmd + tık → çoklu seçime ekle / çıkar
        e.preventDefault();
        toggleOne(i.path);
        selectedFolder = null;
      } else {
        // Normal tık → sadece bunu seç
        selectOne(i.path);
        selectedFolder = i.type === "folder" ? i.path : null;
      }
    });

    // Çift tık → aç
    li.addEventListener("dblclick", () => {
      if (i.type === "folder") { historyStack.push(currentPath); load(i.path); }
      else window.api.openFolderFile(i.path);
    });

    // ── Sağ tık ─────────────────────────────────────────────────────────────
    li.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (multiMode) {
        // multiMode'da seçili olanları kullan; tıklanan seçili değilse onu da ekle
        if (!ctxSelected.has(i.path)) {
          ctxSelected.add(i.path);
          selectedMulti.add(i.path);
          _selectLi(li);
          const cb = li.querySelector("input[type=checkbox]");
          if (cb) cb.checked = true;
        }
      } else {
        // Normal modda: tıklanan seçili değilse sadece onu seç; seçiliyse grubu koru
        if (!ctxSelected.has(i.path)) selectOne(i.path);
      }

      showFolderContextMenu(e, i);
    });

    list.appendChild(li);
  });

  // ── Liste boş alanına sağ tık ────────────────────────────────────────────
  list.oncontextmenu = (e) => {
    if (e.target !== list) return; // öğe üzerindeyse li handler devreye girer
    e.preventDefault();
    clearSelection();
    showEmptyAreaContextMenu(e);
  };
}

// Seçim görsel yardımcıları
function _selectLi(el) { el.style.background = "#e3f2fd"; el.style.border = "1.5px solid #7fb3ff"; el.style.color = "#1a237e"; el.style.fontWeight = "600"; }
function _unselectLi(el) { el.style.background = ""; el.style.border = "1px solid transparent"; el.style.color = ""; el.style.fontWeight = ""; }


// ================= BACK =================
btnBack.onclick = () => {
  if (historyStack.length) {
    load(historyStack.pop());
  }
};

// ===== BREADCRUMB NAVIGASYON HOOK =====
// folders.html'deki breadcrumb scripti bu fonksiyonu çağırır
window._bcNavigateTo = function (path) {
  // Geri geçmişini breadcrumb navigasyonuna göre ayarla
  if (path === "") {
    historyStack = [];
  } else {
    // Hedef path'e kadar olan geçmişi yeniden oluştur
    const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
    historyStack = [];
    let cum = "";
    for (let i = 0; i < parts.length - 1; i++) {
      cum = cum ? cum + "/" + parts[i] : parts[i];
      historyStack.push(cum);
    }
    historyStack.unshift(""); // kök her zaman başta
  }
  load(path);
};

// ================= NEW FOLDER =================
btnNew.onclick = () => {
  modal.classList.add("active");
  input.value = "";
  setTimeout(() => input.focus(), 50);
};

modalSave.onclick = async () => {
  const name = input.value.trim();
  if (!name) {
    showToast("⚠️ Klasör adı boş olamaz", "warning");
    return;
  }

  try {
    modalSave.disabled = true;
    modalSave.textContent = "Oluşturuluyor...";

    await window.api.createFolder(currentPath, name);

    modal.classList.remove("active");
    showToast("✓ Klasör oluşturuldu", "success");
    load(currentPath);
  } catch (err) {
    showToast("✗ Klasör oluşturulamadı", "error");
  } finally {
    modalSave.disabled = false;
    modalSave.textContent = "Oluştur";
  }
};

modalCancel.onclick = () => {
  modal.classList.remove("active");
};

// ================= SAVE =================
btnSave.onclick = async () => {

  if (!selectedFolder && !currentPath) {
    showToast("⚠️ Önce klasör seçin", "warning");
    return;
  }

  const target = selectedFolder || currentPath;

  console.log("🔵 [FOLDERS] Kaydet butonuna tıklandı");
  console.log("🔵 [FOLDERS] Target:", target);

  // Loading state
  btnSave.disabled = true;
  const originalText = btnSave.textContent;
  btnSave.textContent = "⏳ Kaydediliyor...";

  try {
    const ok = await window.api.commitPendingToFolder(target);

    console.log("🔵 [FOLDERS] API yanıtı:", ok);

    if (ok) {
      showToast("✓ Dosya klasöre kopyalandı", "success");
      load(currentPath);
    } else {
      showToast("✗ Kopyalama başarısız", "error");
    }
  } catch (err) {
    showToast("✗ Bir hata oluştu: " + err.message, "error");
  } finally {
    // Reset button
    btnSave.disabled = false;
    btnSave.textContent = originalText;
  }
};

// ================= CLOSE BUTTON =================
btnClose.onclick = () => {
  window.api.closeFolderWindow();
};

// ================= CONTEXT MENU =================
// Boş alana sağ tık (hiçbir öğe seçili değil)
function showEmptyAreaContextMenu(e) {
  buildContextMenu(e, [
    { icon: "📥", text: "Bilgisayardan Al", action: () => uploadFromPC(currentPath) },
    { divider: true },
    {
      icon: "📁", text: "Yeni Klasör", action: () => {
        modal.classList.add("active");
        input.value = "";
        setTimeout(() => input.focus(), 50);
      }
    }
  ]);
}

// Öğeye sağ tık
function showFolderContextMenu(e, item) {
  // Aktif seçim: ctxSelected (normal mod) veya selectedMulti (multiMode) — ikisini birleştir
  const selPaths = new Set([...ctxSelected, ...selectedMulti]);
  const isMulti = selPaths.size > 1;
  const selItems = Array.from(selPaths)
    .map(p => ctxSelItems.get(p)?.item).filter(Boolean);
  const allFiles = selItems.every(it => it.type !== "folder");

  // ── Çoklu seçim menüsü ──────────────────────────────────────────────────
  if (isMulti) {
    const label = `${selPaths.size} öğe seçili`;
    const menuItems = [
      { icon: "☑️", text: label, disabled: true },
      { divider: true }
    ];

    if (allFiles) {
      menuItems.push(
        { icon: "📅", text: "Hepsini Güne Kaydet", action: () => multiSaveToDay(selItems) },
        { icon: "💾", text: "Hepsini PC'ye Kaydet", action: () => multiSaveToPc(selItems) },
        { divider: true }
      );
    }

    menuItems.push(
      { icon: "📥", text: "Bilgisayardan Al", action: () => uploadFromPC(currentPath) },
      { divider: true },
      { icon: "🗑️", text: `Seçilenleri Sil (${selPaths.size})`, danger: true, action: () => multiDelete(selItems) }
    );

    buildContextMenu(e, menuItems);
    return;
  }

  // ── Tekli seçim menüsü ──────────────────────────────────────────────────
  const menuItems = [
    {
      icon: "📂", text: "Aç", action: () => {
        if (item.type === "folder") {
          historyStack.push(currentPath);
          load(item.path);
        } else {
          window.api.openFolderFile(item.path);
        }
      }
    },
    { divider: true }
  ];

  // Önizle — sadece dosyalar için
  if (item.type !== "folder") {
    menuItems.push(
      { icon: "👁️", text: "Önizle", action: () => openFolderFilePreview(item) },
      { divider: true }
    );
  }

  // Etiket seçeneği sadece dosyalar için
  if (item.type !== "folder") {
    menuItems.push(
      { icon: "🏷️", text: "Etiket Ekle/Düzenle", action: () => showFolderTagDialog(item.name) },
      { divider: true }
    );
  }

  // Bilgisayardan Al — klasöre tıklandıysa o klasöre, dosyaya tıklandıysa mevcut klasöre
  const uploadTarget = item.type === "folder" ? item.path : currentPath;
  menuItems.push(
    { icon: "📅", text: "Güne Kaydet", action: () => saveToDayAction(item) },
    { icon: "💾", text: "Bilgisayara Kaydet", action: () => saveToPcAction(item) },
    { icon: "📥", text: "Bilgisayardan Al", action: () => uploadFromPC(uploadTarget) },
    { divider: true },
    { icon: "✏️", text: "Yeniden Adlandır", action: () => renameItem(item) },
    { icon: "🗑️", text: "Sil", danger: true, action: () => deleteItem(item) }
  );

  buildContextMenu(e, menuItems);
}

// ── Menüyü DOM'a yaz ──────────────────────────────────────────────────────────
function buildContextMenu(e, menuItems) {
  // Varsa eski menüyü kapat
  document.querySelectorAll(".__folderCtxMenu").forEach(m => m.remove());

  const menu = document.createElement("div");
  menu.className = "__folderCtxMenu";
  menu.style.cssText = [
    "position:fixed", "background:white", "border:1px solid #c5cae9",
    "border-radius:8px", "box-shadow:0 4px 18px rgba(26,35,126,0.18)",
    "z-index:9999", "min-width:190px", "overflow:hidden", "padding:4px 0"
  ].join(";");

  menuItems.forEach(mi => {
    if (mi.divider) {
      const d = document.createElement("div");
      d.style.cssText = "height:1px;background:#e8eaf6;margin:4px 0;";
      menu.appendChild(d);
      return;
    }
    const div = document.createElement("div");
    div.style.cssText = [
      "padding:8px 14px", "cursor:pointer", "font-size:13px",
      "display:flex", "align-items:center", "gap:7px",
      "color:" + (mi.danger ? "#c62828" : (mi.disabled ? "#aaa" : "#333")),
      "pointer-events:" + (mi.disabled ? "none" : "auto")
    ].join(";");
    div.innerHTML = `<span style="width:18px;text-align:center;">${mi.icon}</span><span>${mi.text}</span>`;
    if (!mi.disabled) {
      div.onmouseenter = () => div.style.background = mi.danger ? "#ffebee" : "#e8eaf6";
      div.onmouseleave = () => div.style.background = "white";
      div.onclick = () => { mi.action(); menu.remove(); };
    }
    menu.appendChild(div);
  });

  document.body.appendChild(menu);

  // Pozisyon
  requestAnimationFrame(() => {
    const rect = menu.getBoundingClientRect();
    let left = e.clientX, top = e.clientY;
    if (left + rect.width > window.innerWidth) left = window.innerWidth - rect.width - 8;
    if (top + rect.height > window.innerHeight) top = window.innerHeight - rect.height - 8;
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top = Math.max(8, top) + "px";
  });

  // Dışarı tıklayınca kapat + seçimi temizle
  setTimeout(() => {
    const close = (ev) => {
      if (!menu.contains(ev.target)) {
        menu.remove();
        ctxSelected.clear();
        ctxSelItems.forEach(({ li: el }) => {
          el.style.background = "";
          el.style.border = "1px solid transparent";
        });
        document.removeEventListener("mousedown", close);
      }
    };
    document.addEventListener("mousedown", close);
  }, 10);
}

// Klasör dosyası için etiket dialogu
async function showFolderTagDialog(filename) {
  const meta = await window.api.getFolderMeta(currentPath);
  const currentTags = (meta?.tags && meta.tags[filename]) || [];

  // Tüm kullanılmış etiketleri topla
  const allUsedTags = new Set();
  if (meta?.tags) {
    Object.values(meta.tags).forEach(tagArray => {
      tagArray.forEach(tag => allUsedTags.add(tag));
    });
  }

  const dialog = document.createElement("div");
  dialog.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
  `;

  const box = document.createElement("div");
  box.style.cssText = `
    background: white;
    padding: 20px;
    border-radius: 8px;
    width: 500px;
    max-width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  `;

  const title = document.createElement("h3");
  title.textContent = `🏷️ ${filename} - Etiketler`;
  title.style.marginTop = "0";
  box.appendChild(title);

  const input = document.createElement("input");
  input.placeholder = "Etiket eklemek için yazın (# otomatik eklenir)...";
  input.style.cssText = "width: 100%; padding: 10px; margin-bottom: 10px; border: 1px solid #ddd; border-radius: 4px;";
  box.appendChild(input);

  // Mevcut etiketler
  const currentTagsLabel = document.createElement("div");
  currentTagsLabel.textContent = "Seçili Etiketler:";
  currentTagsLabel.style.cssText = "font-weight: 600; margin-bottom: 8px; color: #333;";
  box.appendChild(currentTagsLabel);

  const tagsContainer = document.createElement("div");
  tagsContainer.style.cssText = "display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 15px; min-height: 40px; padding: 10px; background: #f5f5f5; border-radius: 4px;";

  const updateTagsDisplay = () => {
    tagsContainer.innerHTML = "";
    if (currentTags.length === 0) {
      const empty = document.createElement("span");
      empty.textContent = "Henüz etiket eklenmemiş";
      empty.style.cssText = "color: #999; font-style: italic;";
      tagsContainer.appendChild(empty);
    } else {
      currentTags.forEach((tag, idx) => {
        const tagEl = document.createElement("div");
        tagEl.style.cssText = `
          background: #e3f2fd;
          color: #1976d2;
          padding: 6px 12px;
          border-radius: 16px;
          font-size: 13px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
        `;

        const text = document.createElement("span");
        text.textContent = tag;
        tagEl.appendChild(text);

        const removeBtn = document.createElement("span");
        removeBtn.textContent = "✕";
        removeBtn.style.cssText = "cursor: pointer; opacity: 0.7;";
        removeBtn.onclick = () => {
          currentTags.splice(idx, 1);
          updateTagsDisplay();
        };
        tagEl.appendChild(removeBtn);

        tagsContainer.appendChild(tagEl);
      });
    }
  };

  updateTagsDisplay();
  box.appendChild(tagsContainer);

  // Tüm kullanılmış etiketler (seçilebilir)
  if (allUsedTags.size > 0) {
    const suggestionsLabel = document.createElement("div");
    suggestionsLabel.textContent = "Mevcut Etiketler (tıklayarak ekle):";
    suggestionsLabel.style.cssText = "font-weight: 600; margin-top: 15px; margin-bottom: 8px; color: #333;";
    box.appendChild(suggestionsLabel);

    const suggestionsContainer = document.createElement("div");
    suggestionsContainer.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 15px;";

    Array.from(allUsedTags).sort().forEach(tag => {
      const tagBtn = document.createElement("button");
      tagBtn.textContent = tag;
      tagBtn.style.cssText = `
        background: ${currentTags.includes(tag) ? '#c8e6c9' : '#fff'};
        color: ${currentTags.includes(tag) ? '#2e7d32' : '#666'};
        border: 1px solid ${currentTags.includes(tag) ? '#4caf50' : '#ddd'};
        padding: 5px 10px;
        border-radius: 12px;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
      `;

      tagBtn.onclick = () => {
        if (currentTags.includes(tag)) {
          // Kaldır
          const idx = currentTags.indexOf(tag);
          currentTags.splice(idx, 1);
        } else {
          // Ekle
          currentTags.push(tag);
        }
        updateTagsDisplay();
        // Dialogu yeniden aç
        showFolderTagDialog(filename);
        dialog.remove();
      };

      suggestionsContainer.appendChild(tagBtn);
    });

    box.appendChild(suggestionsContainer);
  }

  input.onkeydown = (e) => {
    if (e.key === "Enter" && input.value.trim()) {
      let newTag = input.value.trim();

      // # ile başlamıyorsa ekle
      if (!newTag.startsWith('#')) {
        newTag = '#' + newTag;
      }

      if (!currentTags.includes(newTag)) {
        currentTags.push(newTag);
        updateTagsDisplay();
      }
      input.value = "";
    }
  };

  const btnContainer = document.createElement("div");
  btnContainer.style.cssText = "display: flex; gap: 10px; margin-top: 15px;";

  const btnSave = document.createElement("button");
  btnSave.textContent = "✓ Kaydet";
  btnSave.style.cssText = "flex: 1; padding: 10px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: 600;";
  btnSave.onclick = async () => {
    await window.api.setFolderFileTags(currentPath, filename, currentTags);
    showToast("✓ Etiketler kaydedildi", "success");
    dialog.remove();
    await load(currentPath); // Listeyi yeniden yükle
  };

  const btnCancel = document.createElement("button");
  btnCancel.textContent = "✕ İptal";
  btnCancel.style.cssText = "flex: 1; padding: 10px; background: #666; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: 600;";
  btnCancel.onclick = () => dialog.remove();

  btnContainer.appendChild(btnSave);
  btnContainer.appendChild(btnCancel);
  box.appendChild(btnContainer);

  dialog.appendChild(box);

  // Dialog dışına tıklayınca kapat
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      dialog.remove();
    }
  };

  document.body.appendChild(dialog);

  setTimeout(() => input.focus(), 100);
}

// Eski contextMenu event'leri buildContextMenu ile değiştirildi

// ── Bilgisayardan dosya al ────────────────────────────────────────────────────
async function uploadFromPC(targetFolderPath) {
  try {
    const result = await window.api.uploadToFolder(targetFolderPath);
    if (result && result.count > 0) {
      showToast(`✓ ${result.count} dosya klasöre aktarıldı`, "success");
      load(currentPath);
    } else if (result && result.count === 0) {
      showToast("⚠️ Dosya seçilmedi", "warning");
    }
  } catch (err) {
    showToast("✗ Dosya aktarımı başarısız: " + err.message, "error");
  }
}

// ── Çoklu: Hepsini Güne Kaydet ───────────────────────────────────────────────
async function multiSaveToDay(items) {
  const files = items.filter(it => it.type !== "folder");
  if (!files.length) { showToast("⚠️ Seçili dosya yok", "warning"); return; }

  let ok = 0, fail = 0;
  for (const it of files) {
    try {
      const res = await window.api.saveFolderFileToDay(it.path);
      if (res) ok++; else fail++;
    } catch { fail++; }
  }
  if (ok > 0) showToast(`✓ ${ok} dosya güne kaydedildi${fail ? `, ${fail} başarısız` : ""}`, ok > 0 && !fail ? "success" : "warning");
  else showToast("✗ Güne kaydetme başarısız", "error");
}

// ── Çoklu: Hepsini PC'ye Kaydet ──────────────────────────────────────────────
async function multiSaveToPc(items) {
  const files = items.filter(it => it.type !== "folder");
  if (!files.length) { showToast("⚠️ Seçili dosya yok", "warning"); return; }

  try {
    const res = await window.api.saveFolderFilesMultiPc(files.map(it => it.path));
    if (res && res.success) {
      showToast(`✓ ${res.count} dosya indirildi`, "success");
      ctxSelected.clear();
      load(currentPath);
    } else if (res && !res.canceled) {
      showToast("✗ İndirme başarısız", "error");
    }
  } catch (err) {
    showToast("✗ İndirme işlemi başarısız", "error");
  }
}

// ── Çoklu: Seçilenleri Sil ───────────────────────────────────────────────────
async function multiDelete(items) {
  if (!items.length) return;
  const msg = `${items.length} öğe kalıcı olarak silinsin mi?`;
  if (!confirm(msg)) { setTimeout(() => { try { document.body.focus(); } catch (e) { } }, 80); return; }

  try {
    await window.api.deleteFolderItems(currentPath, items.map(it => it.path));
    showToast(`✓ ${items.length} öğe silindi`, "success");
    ctxSelected.clear();
    load(currentPath);
  } catch (err) {
    showToast("✗ Silme başarısız: " + err.message, "error");
  }
}

// Güne kaydet
async function saveToDayAction(item) {
  if (item.type === "folder") {
    showToast("⚠️ Sadece dosyalar güne kaydedilebilir", "warning");
    return;
  }

  try {
    const result = await window.api.saveFolderFileToDay(item.path);
    if (result) {
      showToast("✓ Dosya güne kaydedildi", "success");
    } else {
      showToast("⚠️ İşlem iptal edildi", "warning");
    }
  } catch (err) {
    showToast("✗ Güne kaydetme başarısız: " + err.message, "error");
  }
}

// PC'ye kaydet
async function saveToPcAction(item) {
  if (item.type === "folder") {
    showToast("⚠️ Sadece dosyalar PC'ye kaydedilebilir", "warning");
    return;
  }

  try {
    const result = await window.api.saveFolderFileToPc(item.path);
    if (result) {
      showToast("✓ Dosya bilgisayara kaydedildi", "success");
    } else {
      showToast("⚠️ İşlem iptal edildi", "warning");
    }
  } catch (err) {
    showToast("✗ Bilgisayara kaydetme başarısız: " + err.message, "error");
  }
}

// Yeniden adlandırma
async function renameItem(item) {
  console.log("🟢 [FOLDERS] renameItem çağrıldı:", item);

  try {
    // Özel dialog penceresi kullan
    const result = await window.api.showRenameDialog(item.path, item.name);

    console.log("🟢 [FOLDERS] Dialog sonucu:", result);

    if (!result.success) {
      if (result.message !== "İptal edildi") {
        showToast("⚠️ " + result.message, "warning");
      }
      return;
    }

    showToast("✓ Yeniden adlandırıldı", "success");
    load(currentPath);
  } catch (err) {
    console.error("🔴 [FOLDERS] Yeniden adlandırma hatası:", err);
    showToast("✗ Yeniden adlandırma başarısız: " + err.message, "error");
  }
}

// Silme
async function deleteItem(item) {
  const msg = item.type === "folder"
    ? `"${item.name}" klasörü ve içindekiler silinsin mi?`
    : `"${item.name}" silinsin mi?`;

  if (!confirm(msg)) {
    // confirm() native diyalog — kapandıktan sonra focus geri ver
    setTimeout(() => { try { document.body.focus(); } catch (e) { } }, 80);
    return;
  }

  try {
    await window.api.deleteFolderItems(currentPath, [item.path]);
    showToast("✓ Silindi", "success");
    load(currentPath);
  } catch (err) {
    showToast("✗ Silme başarısız", "error");
  }
}

// ================= EVENT LISTENERS FROM MAIN =================
window.api.onFolderCtxDelete((item) => {
  deleteItem(item);
});

window.api.onFolderCtxRename((item) => {
  renameItem(item);
});

window.api.onFolderCtxPreview((item) => {
  openFolderFilePreview(item);
});

// ================= DOSYA ÖNİZLEME =================
// Klasör penceresinde dosyalara sağ tık → Önizle için modal
function openFolderFilePreview(item) {
  const oldModal = document.getElementById("__folderPreviewModal");
  if (oldModal) oldModal.remove();

  // Dosya uzantısı
  const ext = (item.name || item.file || "").split(".").pop().toLowerCase();
  const icons = {
    txt: "📝", doc: "📄", docx: "📄", odt: "📄", dot: "📄",
    xls: "📊", xlsx: "📊", pdf: "📕", png: "🖼️", jpg: "🖼️",
    jpeg: "🖼️", gif: "🖼️", webp: "🖼️", bmp: "🖼️",
    md: "📝", csv: "📊", html: "🌐", json: "⚙️", udf: "📋"
  };
  const icon = icons[ext] || "📎";
  const fname = item.name || item.file || "";

  // Overlay
  const overlay = document.createElement("div");
  overlay.id = "__folderPreviewModal";
  overlay.style.cssText = [
    "position:fixed", "inset:0", "z-index:99999",
    "display:flex", "align-items:center", "justify-content:center",
    "background:rgba(0,0,0,0.55)", "padding:20px"
  ].join(";");

  // Modal kutusu
  const box = document.createElement("div");
  box.style.cssText = [
    "background:#fff", "border-radius:12px",
    "width:min(820px,95vw)", "max-height:85vh",
    "display:flex", "flex-direction:column",
    "box-shadow:0 20px 60px rgba(0,0,0,0.35)",
    "font-family:inherit", "overflow:hidden"
  ].join(";");

  // Başlık barı
  const titleBar = document.createElement("div");
  titleBar.style.cssText = [
    "display:flex", "align-items:center", "gap:10px",
    "padding:14px 18px", "background:#3949ab", "color:#fff",
    "border-radius:12px 12px 0 0", "flex-shrink:0", "cursor:move"
  ].join(";");
  titleBar.innerHTML = `
    <span style="font-size:20px;">${icon}</span>
    <span style="font-weight:700;font-size:14px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${fname}</span>
    <span style="font-size:11px;opacity:0.75;background:rgba(255,255,255,0.15);padding:2px 8px;border-radius:8px;">${ext.toUpperCase()}</span>
    <button id="__folderPreviewClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:2px 6px;line-height:1;margin-left:4px;">✕</button>
  `;

  // Bilgi şeridi (klasör yolu)
  const infoBar = document.createElement("div");
  infoBar.style.cssText = [
    "padding:8px 18px", "background:#e8eaf6", "border-bottom:1px solid #c5cae9",
    "font-size:11px", "color:#5c6bc0", "display:flex", "gap:16px", "flex-shrink:0"
  ].join(";");
  const folderLabel = currentPath ? `📁 ${currentPath}` : "📁 Ana Klasör";
  infoBar.innerHTML = `<span>${folderLabel}</span>`;

  // İçerik alanı
  const content = document.createElement("div");
  content.style.cssText = [
    "flex:1", "overflow:auto", "padding:18px", "font-size:13px",
    "line-height:1.7", "color:#333", "white-space:pre-wrap", "word-break:break-word",
    "background:#fafafa"
  ].join(";");
  content.textContent = "⏳ Yükleniyor...";

  // Alt bar
  const bottomBar = document.createElement("div");
  bottomBar.style.cssText = [
    "padding:10px 18px", "background:#f5f5f5", "border-top:1px solid #e0e0e0",
    "display:flex", "justify-content:flex-end", "gap:8px", "flex-shrink:0"
  ].join(";");

  const openBtn = document.createElement("button");
  openBtn.textContent = "📂 Dış Programla Aç";
  openBtn.style.cssText = "padding:7px 16px;background:#3949ab;color:#fff;border:none;border-radius:7px;cursor:pointer;font-size:13px;font-weight:600;";
  openBtn.addEventListener("click", () => window.api.openFolderFile(item.path));

  const closeBtn = document.createElement("button");
  closeBtn.textContent = "Kapat";
  closeBtn.style.cssText = "padding:7px 14px;background:#e0e0e0;color:#555;border:none;border-radius:7px;cursor:pointer;font-size:13px;";
  closeBtn.addEventListener("click", () => overlay.remove());

  bottomBar.appendChild(openBtn);
  bottomBar.appendChild(closeBtn);

  // Sürükle
  let _dx = 0, _dy = 0, _sx, _sy, _drag = false;
  titleBar.addEventListener("mousedown", (e) => {
    if (e.target.id === "__folderPreviewClose" || e.button !== 0) return;
    _drag = true; _sx = e.clientX - _dx; _sy = e.clientY - _dy;
    const mm = (ev) => { if (!_drag) return; _dx = ev.clientX - _sx; _dy = ev.clientY - _sy; box.style.transform = `translate(${_dx}px,${_dy}px)`; };
    const mu = () => { _drag = false; document.removeEventListener("mousemove", mm); document.removeEventListener("mouseup", mu); };
    document.addEventListener("mousemove", mm);
    document.addEventListener("mouseup", mu);
  });

  // Kapat
  titleBar.querySelector("#__folderPreviewClose").addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
  document.addEventListener("keydown", function escClose(e) {
    if (e.key === "Escape") { overlay.remove(); document.removeEventListener("keydown", escClose); }
  });

  box.appendChild(titleBar);
  box.appendChild(infoBar);
  box.appendChild(content);
  box.appendChild(bottomBar);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  // ── Önizleme verisini yükle ──────────────────────────────────────────────
  (async () => {
    try {
      // relPath: klasör içindeki göreceli yol (item.path zaten doğru)
      const relPath = item.path || item.relPath || "";
      const res = await window.api.ftsPreviewFile({
        type: "folder",
        date: "",
        relPath: relPath,
        file: fname
      });

      if (res.error) {
        content.innerHTML = `<span style="color:#e53935;">⚠️ ${res.error}</span>`;
        return;
      }
      if (res.type === "image") {
        content.innerHTML = "";
        content.style.textAlign = "center";
        const img = document.createElement("img");
        img.src = res.data;
        img.style.cssText = "max-width:100%;max-height:60vh;border-radius:6px;box-shadow:0 2px 12px rgba(0,0,0,0.15);";
        content.appendChild(img);
        return;
      }
      // PDF / DOCX / DOC / DOT → modal kapat, ayrı pencerede aç
      if (res.type === "rich") {
        overlay.remove();
        window.api.openRichPreview({ filePath: res.filePath, fileName: fname, ext: res.ext });
        return;
      }
      if (res.type === "binary") {
        content.innerHTML = `<span style="color:#9e9e9e;font-style:italic;">Bu dosya türü (${(res.ext || ext).toUpperCase()}) için önizleme desteklenmiyor.</span>`;
        return;
      }
      if (res.type === "empty" || !res.text) {
        content.innerHTML = `<span style="color:#9e9e9e;font-style:italic;">Bu dosyadan metin çıkarılamadı.</span>`;
        return;
      }
      content.textContent = res.text;
    } catch (err) {
      content.innerHTML = `<span style="color:#e53935;">⚠️ Önizleme yüklenemedi: ${err.message}</span>`;
    }
  })();
}


// ================= MULTI MODE (toolbar) =================
btnMulti.onclick = () => {
  multiMode = true;
  multiBar.style.display = "flex";
  load(currentPath);
};

btnCancelMulti.onclick = () => {
  multiMode = false;
  multiBar.style.display = "none";
  selectedMulti.clear();
  load(currentPath);
};

btnSelectAll.onclick = () => {
  document.querySelectorAll("#list input[type=checkbox]").forEach(cb => {
    cb.checked = true;
    const p = cb.dataset.path;
    selectedMulti.add(p);
    ctxSelected.add(p);
    const entry = ctxSelItems.get(p);
    if (entry) _selectLi(entry.li);
  });
  showToast(`✓ ${selectedMulti.size} öğe seçildi`, "info", 1500);
};

btnDeleteSelected.onclick = async () => {
  const paths = new Set([...selectedMulti, ...ctxSelected]);
  if (!paths.size) { showToast("⚠️ Seçili öğe yok", "warning"); return; }

  if (!confirm(`${paths.size} öğe silinsin mi?`)) {
    setTimeout(() => { try { document.body.focus(); } catch (e) { } }, 80);
    return;
  }

  try {
    btnDeleteSelected.disabled = true;
    btnDeleteSelected.textContent = "Siliniyor...";
    const items = Array.from(paths).map(p => ctxSelItems.get(p)?.item).filter(Boolean);
    await window.api.deleteFolderItems(currentPath, items.map(it => it.path));
    showToast(`✓ ${paths.size} öğe silindi`, "success");
    load(currentPath);
  } catch (err) {
    showToast("✗ Silme işlemi başarısız", "error");
  } finally {
    btnDeleteSelected.disabled = false;
    btnDeleteSelected.textContent = "Seçilenleri Sil";
  }
};

btnMultiDownload.onclick = async () => {
  const paths = new Set([...selectedMulti, ...ctxSelected]);
  if (!paths.size) { showToast("⚠️ Seçili öğe yok", "warning"); return; }

  const itemsArray = Array.from(paths).map(p => ctxSelItems.get(p)?.item).filter(Boolean);
  const filesArray = itemsArray.filter(it => it.type !== "folder");

  if (!filesArray.length) {
    showToast("⚠️ Sadece dosyalar indirilebilir", "warning");
    return;
  }

  try {
    btnMultiDownload.disabled = true;
    btnMultiDownload.textContent = "İndiriliyor...";

    // Yalnızca dosyaların path listesini gönder
    const res = await window.api.saveFolderFilesMultiPc(filesArray.map(it => it.path));

    if (res && res.success) {
      showToast(`✓ ${res.count} dosya indirildi`, "success");
      multiMode = false;
      multiBar.style.display = "none";
      selectedMulti.clear();
      ctxSelected.clear();
      load(currentPath);
    } else if (res && !res.canceled) {
      showToast("✗ İndirme başarısız", "error");
    }
  } catch (err) {
    showToast("✗ İndirme işlemi başarısız", "error");
  } finally {
    btnMultiDownload.disabled = false;
    btnMultiDownload.textContent = "⬇️ İndir";
  }
};

load();
