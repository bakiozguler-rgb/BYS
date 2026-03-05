// ============================================================
// GLOBAL YARDIMCI FONKSİYONLAR
// Tüm DOMContentLoaded listener'larından erişilebilir olması için
// global scope'ta tanımlandı.
// ============================================================

// ── Toast bildirimi ──────────────────────────────────────────
function showToast(message, type = "info", duration = 2500) {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  // Klasör paneli z-index:9500 → toast her zaman önde olsun
  toast.style.zIndex = "2147483647";
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("show"), 10);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Inline onay kutusu ───────────────────────────────────────
function showInlineConfirm(message) {
  return new Promise((resolve) => {
    const old = document.getElementById("__inlineConfirm");
    if (old) old.remove();

    const overlay = document.createElement("div");
    overlay.id = "__inlineConfirm";
    // Klasör paneli z-index:9500 → onay kutusu her zaman önde
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.35);";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:10px;padding:22px 24px;width:280px;box-shadow:0 8px 32px rgba(0,0,0,0.22);font-family:inherit;";

    const msg = document.createElement("div");
    msg.style.cssText = "font-size:13px;color:#333;margin-bottom:16px;line-height:1.5;";
    msg.innerHTML = "🗑️ " + message;

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

    const btnCancel = document.createElement("button");
    btnCancel.textContent = "İptal";
    btnCancel.style.cssText = "padding:7px 18px;border:1.5px solid #ddd;border-radius:6px;background:#f5f5f5;color:#555;cursor:pointer;font-size:13px;font-weight:600;";

    const btnOk = document.createElement("button");
    btnOk.textContent = "Sil";
    btnOk.style.cssText = "padding:7px 18px;border:none;border-radius:6px;background:#e53935;color:#fff;cursor:pointer;font-size:13px;font-weight:700;";

    const close = (result) => { overlay.remove(); resolve(result); };

    btnCancel.onclick = () => close(false);
    btnOk.onclick = () => close(true);
    overlay.onclick = (e) => { if (e.target === overlay) close(false); };

    const onKey = (e) => {
      if (e.key === "Enter") { document.removeEventListener("keydown", onKey); close(true); }
      if (e.key === "Escape") { document.removeEventListener("keydown", onKey); close(false); }
    };
    document.addEventListener("keydown", onKey);

    btnRow.appendChild(btnCancel);
    btnRow.appendChild(btnOk);
    box.appendChild(msg);
    box.appendChild(btnRow);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    setTimeout(() => btnOk.focus(), 30);
  });
}

window.addEventListener("DOMContentLoaded", () => {

  // ============================================================
  // SÜRÜKLE-BIRAK — Tüm modal/panel pencereler
  // Her modalın başlık barından tutarak program içinde sürüklenebilir
  // ============================================================
  function makeDraggable(boxEl, handleEl) {
    if (!boxEl || !handleEl) return;
    let dx = 0, dy = 0, startX, startY, active = false;

    handleEl.style.cursor = "move";

    handleEl.addEventListener("mousedown", function (e) {
      // Sadece sol tık ve buton olmayan hedefler
      if (e.button !== 0) return;
      if (e.target.tagName === "BUTTON" || e.target.tagName === "INPUT" ||
        e.target.tagName === "SELECT") return;
      e.preventDefault();
      active = true;
      startX = e.clientX - dx;
      startY = e.clientY - dy;

      function onMove(e) {
        if (!active) return;
        let newDx = e.clientX - startX;
        let newDy = e.clientY - startY;
        // Ekran dışına çıkmasını engelle (yaklaşık)
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const bw = boxEl.offsetWidth || 400;
        const bh = boxEl.offsetHeight || 300;
        // Merkez konumdan offset hesapla; yaklaşık sınır
        newDx = Math.max(-(vw / 2 - bw / 2 - 20), Math.min(vw / 2 - bw / 2 + 20, newDx));
        newDy = Math.max(-(vh / 2 - 20), Math.min(vh / 2 - bh / 2 + 20, newDy));
        dx = newDx; dy = newDy;
        boxEl.style.transform = "translate(" + dx + "px," + dy + "px)";
      }
      function onUp() {
        active = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });

    // Modal her açıldığında transform'u sıfırla (opsiyonel override)
    boxEl._resetDrag = function () { dx = 0; dy = 0; boxEl.style.transform = ""; };
  }

  // ── Hızlı Notlar paneli ────────────────────────────────────
  (function () {
    const panel = document.getElementById("stickyPanel");
    const header = document.getElementById("stickyHeader");
    if (!panel || !header) return;

    let px = 0, py = 0, startX, startY, active = false;
    header.style.cursor = "move";

    header.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      if (e.target.tagName === "BUTTON" || e.target.tagName === "SELECT") return;
      e.preventDefault();
      active = true;
      // Panelin mevcut fixed konumunu al
      const rect = panel.getBoundingClientRect();
      // bottom/right yerine top/left'e geç
      panel.style.bottom = "auto";
      panel.style.right = "auto";
      panel.style.left = rect.left + "px";
      panel.style.top = rect.top + "px";
      startX = e.clientX - rect.left;
      startY = e.clientY - rect.top;

      function onMove(e) {
        if (!active) return;
        let x = e.clientX - startX;
        let y = e.clientY - startY;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        x = Math.max(0, Math.min(vw - (panel.offsetWidth || 310), x));
        y = Math.max(0, Math.min(vh - (panel.offsetHeight || 350), y));
        panel.style.left = x + "px";
        panel.style.top = y + "px";
      }
      function onUp() {
        active = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  })();

  // ── Modal paneller (Kişiler, Arama, Hatırlatıcı, Yedek) ──
  (function () {
    // [modalId, boxSelector, handleSelector]
    const targets = [
      ["peopleModal", ".modalBox", ".modalBox > div:first-child"],
      ["personDetailModal", ".modalBox", ".modalBox > h3:first-child"],
      ["globalSearchModal", ".modalBox", ".modalBox > div:first-child"],
      ["reminderModal", ".modalBox", ".modalBox > div:first-child"],
      ["reminderListModal", ".modalBox", ".modalBox > div:first-child"],
      ["backupModal", ".modalBox", ".modalBox > div:first-child"],
    ];

    targets.forEach(function ([id, boxSel, hndSel]) {
      const modal = document.getElementById(id);
      if (!modal) return;
      const box = modal.querySelector(boxSel);
      const handle = modal.querySelector(hndSel);
      makeDraggable(box, handle);

      // Açılırken transform sıfırla
      const observer = new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          if (m.attributeName === "class") {
            const isVisible = !modal.classList.contains("hidden");
            if (isVisible && box && box._resetDrag) box._resetDrag();
          }
        });
      });
      observer.observe(modal, { attributes: true });
    });
  })();

  // ============================================================
  // FOCUS FIX — Context menü sonrası imleç kilitleme önlemi
  // menu.popup() kapandıktan sonra webContents focus kaybedebiliyor
  // ============================================================
  (function () {
    // 1) confirm() sonrası window focus
    const _origConfirm = window.confirm.bind(window);
    window.confirm = function (msg) {
      const result = _origConfirm(msg);
      setTimeout(() => {
        try { window.focus(); document.body.focus(); } catch (e) { }
      }, 80);
      return result;
    };

    // 2) Son odaklanan input/textarea'yı takip et
    let _lastFocusedInput = null;
    document.addEventListener("focusin", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
        _lastFocusedInput = e.target;
      }
    });

    // 3) Pencere focus kazandığında — son aktif input'a geri ver
    window.addEventListener("focus", () => {
      setTimeout(() => {
        try {
          if (_lastFocusedInput && document.contains(_lastFocusedInput) &&
            !_lastFocusedInput.disabled && _lastFocusedInput.offsetParent !== null) {
            _lastFocusedInput.focus();
          }
        } catch (e) { }
      }, 60);
    });

  })();


  const list = document.getElementById("dayList");
  const datePicker = document.getElementById("datePicker");
  const fileSearch = document.getElementById("fileSearch");
  const tagSearch = document.getElementById("tagSearch");
  const btnClearFileSearch = document.getElementById("btnClearFileSearch");
  const btnClearTagSearch = document.getElementById("btnClearTagSearch");

  // Çoklu seçim
  const btnMultiSelect = document.getElementById("btnMultiSelect");
  const multiSelectBar = document.getElementById("multiSelectBar");
  const btnSelectAllDay = document.getElementById("btnSelectAllDay");
  const btnDeleteSelectedDay = document.getElementById("btnDeleteSelectedDay");
  const btnDownloadSelectedDay = document.getElementById("btnDownloadSelectedDay");
  const btnCancelMultiDay = document.getElementById("btnCancelMultiDay");

  let multiSelectMode = false;
  let selectedFiles = new Set();
  let searchTerm = "";   // dosya adı filtresi
  let tagTerm = "";   // etiket filtresi

  // Dropdown elemanları
  const fileMenuBtn = document.getElementById("fileMenuBtn");
  const fileMenu = document.getElementById("fileMenu");
  const btnOpenFolders = document.getElementById("btnOpenFolders");

  const note = document.getElementById("note");
  const btnNoteSave = document.getElementById("btnNoteSave");
  const btnNoteDelete = document.getElementById("btnNoteDelete");
  const noteMenu = document.getElementById("noteMenu");

  let pendingFile = null;
  let currentDate = new Date().toISOString().split("T")[0];
  datePicker.value = currentDate;

  let autosaveTimer = null;

  // ================= AUTOSAVE LOAD =================
  async function loadAutosave() {
    try {
      console.log("🔵 [RENDERER] Loading autosave for:", currentDate);
      const text = await window.api.noteLoadAutosave(currentDate);
      note.value = text || "";
      console.log("✅ [RENDERER] Autosave loaded");
    } catch (err) {
      console.error("🔴 [RENDERER] Autosave load error:", err);
    }
  }

  // ================= AUTOSAVE ON INPUT =================
  note.addEventListener("input", () => {
    clearTimeout(autosaveTimer);

    autosaveTimer = setTimeout(async () => {
      try {
        await window.api.noteAutosave(currentDate, note.value);
        console.log("✅ [RENDERER] Autosave OK");
      } catch (err) {
        console.error("🔴 [RENDERER] Autosave error:", err);
      }
    }, 700);
  });

  // ================= NOTE CLICK FIX =================
  // Tıklandığında kesin focus alsın (freeze fix)
  note.addEventListener("click", () => {
    if (document.activeElement !== note) {
      try { note.focus(); } catch (e) { }
    }
  });
  note.addEventListener("mousedown", () => {
    setTimeout(() => {
      if (document.activeElement !== note) {
        try { note.focus(); } catch (e) { }
      }
    }, 10);
  });

  // ================= NOTE SAVE BUTTON =================
  btnNoteSave.onclick = async () => {
    try {
      const file = await window.api.noteSave(currentDate, note.value);
      showToast(`✓ ${file} kaydedildi`, "success");
      load(); // Listeyi yenile
    } catch (err) {
      console.error("🔴 [RENDERER] Note save error:", err);
      showToast("✗ Kaydetme başarısız", "error");
    }
  };

  // ================= NOTE DELETE BUTTON =================
  if (btnNoteDelete) {
    btnNoteDelete.onclick = async () => {
      if (!note.value.trim()) return;
      const confirmed = await showInlineConfirm("Not alanı temizlensin mi?");
      if (!confirmed) return;
      note.value = "";
      await window.api.noteAutosave(currentDate, "");
      showToast("✓ Not temizlendi", "success");
    };
  }

  // showToast → global scope'a taşındı (aşağıya bak)

  // ================= DROPDOWN MENU =================
  // Dropdown backdrop — menü açıkken altındaki butonların tetiklenmesini engeller
  let _dropdownBackdrop = null;

  function showDropdownBackdrop() {
    if (_dropdownBackdrop) return;
    _dropdownBackdrop = document.createElement("div");
    _dropdownBackdrop.style.cssText = "position:fixed;inset:0;z-index:9998;";
    _dropdownBackdrop.addEventListener("click", (e) => {
      e.stopPropagation();
      hideDropdown();
    });
    document.body.appendChild(_dropdownBackdrop);
  }

  function hideDropdown() {
    fileMenu.classList.remove("show");
    fileMenuBtn.classList.remove("active");
    if (_dropdownBackdrop) {
      _dropdownBackdrop.remove();
      _dropdownBackdrop = null;
    }
    // Dropdown kapanınca focus'u pencereye iade et
    setTimeout(() => { try { window.focus(); } catch (e) { } }, 60);
  }

  fileMenuBtn.onclick = (e) => {
    e.stopPropagation();
    const isOpen = fileMenu.classList.contains("show");
    if (isOpen) {
      hideDropdown();
    } else {
      fileMenu.classList.add("show");
      fileMenuBtn.classList.add("active");
      showDropdownBackdrop();
    }
  };

  // Dropdown item seçimi
  fileMenu.addEventListener("click", async (e) => {
    const item = e.target.closest(".dropdown-item");
    if (!item) return;

    e.stopPropagation();
    e.preventDefault();

    const action = item.dataset.action;

    // Menüyü kapat
    hideDropdown();

    console.log("🔵 [RENDERER] Dropdown action:", action);

    // Action'a göre işlem yap
    switch (action) {
      case "new-doc":
        await createEmptyFile("docx");
        break;
      case "new-xlsx":
        await createEmptyFile("xlsx");
        break;
      case "new-txt":
        await createEmptyFile("txt");
        break;
      case "upload-pc":
        await uploadFromComputer();
        break;
      case "load-history":
        await loadFromHistory();
        break;
    }
  });

  // ================= KLASÖRLER BUTONU =================
  // Toggle mantığı aşağıda fpBtnOpenFolders addEventListener ile yönetiliyor.

  // ================= FILE OPERATIONS =================

  async function createEmptyFile(type) {
    console.log("🔵 [RENDERER] createEmptyFile:", type);

    try {
      const fileName = await window.api.createEmptyFile(currentDate, type);
      showToast(`✓ ${fileName} oluşturuldu`, "success");
      load();
    } catch (err) {
      console.error("🔴 [RENDERER] Dosya oluşturma hatası:", err);
      showToast("✗ Dosya oluşturulamadı", "error");
    }
  }

  async function uploadFromComputer() {
    console.log("🔵 [RENDERER] uploadFromComputer");

    try {
      const result = await window.api.uploadFromComputer(currentDate);

      if (result.success && result.files.length > 0) {
        showToast(`✓ ${result.files.length} dosya yüklendi`, "success");
        load();
      } else {
        showToast("⚠️ Dosya seçilmedi", "warning");
      }
    } catch (err) {
      console.error("🔴 [RENDERER] Yükleme hatası:", err);
      showToast("✗ Dosya yüklenemedi", "error");
    }
  }

  async function loadFromHistory() {
    console.log("🔵 [RENDERER] loadFromHistory");

    try {
      showToast("📂 Geçmiş günler yükleniyor...", "info", 1500);

      const result = await window.api.loadFromHistory(currentDate);

      if (result.success && result.files.length > 0) {
        showToast(`✓ ${result.files.length} dosya getirildi`, "success");
        load();
      } else {
        showToast("⚠️ " + (result.message || "Dosya seçilmedi"), "warning");
      }
    } catch (err) {
      console.error("🔴 [RENDERER] Geçmiş yükleme hatası:", err);
      showToast("✗ Geçmişten yükleme başarısız", "error");
    }
  }

  // ================= LOAD =================
  async function load() {
    console.log("🔵 [RENDERER] Loading files for date:", currentDate);

    const files = await window.api.listDayFiles(currentDate);
    const meta = await window.api.getDayMeta(currentDate);

    console.log("🔵 [RENDERER] Files:", files);
    console.log("🔵 [RENDERER] Meta:", meta);
    console.log("🔵 [RENDERER] Tags:", meta?.tags);

    const tags = meta?.tags || {};

    list.innerHTML = "";

    if (files.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "📭 Bu gün için dosya yok";
      empty.style.opacity = "0.5";
      empty.style.fontStyle = "italic";
      list.appendChild(empty);
      return;
    }

    // Arama filtresi — dosya adı (fileTerm) ve etiket (tagTerm) ayrı ayrı
    const filteredFiles = files.filter(f => {
      // Dosya adı filtresi
      if (searchTerm) {
        if (!f.toLowerCase().includes(searchTerm.toLowerCase())) return false;
      }

      // Etiket filtresi — # işareti soyulmuş tagTerm ile karşılaştır
      if (tagTerm) {
        const cleanTag = tagTerm.replace(/^#+/, "").toLowerCase().trim();
        if (!cleanTag) return true;
        const fileTags = tags[f] || [];
        if (!fileTags.some(t => t.toLowerCase().includes(cleanTag))) return false;
      }

      return true;
    });

    const activeSearch = searchTerm || tagTerm;
    if (filteredFiles.length === 0 && activeSearch) {
      const empty = document.createElement("li");
      empty.textContent = `🔍 Eşleşen dosya bulunamadı`;
      empty.style.cssText = "opacity:0.5;font-style:italic;grid-column:1/-1;padding:12px 8px;";
      list.appendChild(empty);
      return;
    }

    filteredFiles.forEach(f => {
      const li = document.createElement("li");

      // Grid uyumlu temel stiller — CSS'teki #dayList li override'larla çalışır
      li.style.cssText = [
        "display:flex",
        "align-items:center",
        "gap:5px",
        "cursor:pointer",
        "border-radius:5px",
        "padding:5px 7px",
        "transition:background 0.15s",
        "font-size:12px",
        "min-width:0",
        "overflow:hidden",
        "border:1px solid transparent",
        "box-sizing:border-box"
      ].join(";");

      // Çoklu seçim modu için checkbox
      if (multiSelectMode) {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.dataset.filename = f;
        cb.style.cssText = "flex-shrink:0;width:14px;height:14px;";
        cb.onchange = () => {
          if (cb.checked) selectedFiles.add(f);
          else selectedFiles.delete(f);
        };
        li.appendChild(cb);
      }

      // Dosya adı — taşan kısım "..." ile kesilsin
      const nameSpan = document.createElement("span");
      nameSpan.textContent = f;
      nameSpan.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;";
      li.appendChild(nameSpan);

      // Etiketler — sadece ilk etiketi göster (alan dar), hover'da tam liste tooltip
      console.log(`🔵 [RENDERER] Checking tags for file "${f}":`, tags[f]);
      if (tags[f] && tags[f].length > 0) {
        const firstTag = document.createElement("span");
        firstTag.textContent = tags[f][0];
        firstTag.title = tags[f].join(", ");
        firstTag.style.cssText = [
          "flex-shrink:0",
          "background:#e3f2fd",
          "color:#1976d2",
          "padding:1px 5px",
          "border-radius:8px",
          "font-size:10px",
          "font-weight:600",
          "max-width:60px",
          "overflow:hidden",
          "text-overflow:ellipsis",
          "white-space:nowrap"
        ].join(";");
        li.appendChild(firstTag);

        if (tags[f].length > 1) {
          const more = document.createElement("span");
          more.textContent = "+" + (tags[f].length - 1);
          more.title = tags[f].slice(1).join(", ");
          more.style.cssText = "flex-shrink:0;font-size:10px;color:#90a4ae;font-weight:600;";
          li.appendChild(more);
        }
      }

      if (!multiSelectMode) {
        // Tek tık = seç, çift tık = aç
        // onclick + ondblclick aynı element'te çakışıyor; timer ile ayır
        let _clickTimer = null;
        li.addEventListener("click", function (e) {
          if (e.target && e.target.type === "checkbox") return;

          // ── Ctrl+Click → çoklu seçim (toolbar butonuna gerek kalmadan) ──
          if (e.ctrlKey) {
            e.preventDefault();
            if (selectedFiles.has(f)) {
              selectedFiles.delete(f);
              li.classList.remove("ctrl-sel");
              li.style.background = "";
              li.style.border = "1px solid transparent";
            } else {
              selectedFiles.add(f);
              li.classList.add("ctrl-sel");
              li.style.background = "#e8f5e9";
              li.style.border = "1px solid #66bb6a";
            }
            // Seçili sayısı 0'a düşerse barı gizle
            if (selectedFiles.size > 0 && !multiSelectMode) {
              multiSelectBar.style.display = "flex";
              multiSelectMode = true; // Otomatik mod
            } else if (selectedFiles.size === 0) {
              multiSelectBar.style.display = "none";
              multiSelectMode = false;
            }
            const cnt = document.getElementById("multiSelectCount");
            if (cnt) cnt.textContent = selectedFiles.size + " seçili";
            return;
          }

          if (_clickTimer) {
            clearTimeout(_clickTimer);
            _clickTimer = null;
            // Çift tık → dosyayı aç
            window.api.openFile(currentDate, f);
          } else {
            _clickTimer = setTimeout(function () {
              _clickTimer = null;
              // Tek tık → satırı seç (görsel + class)
              document.querySelectorAll("#dayList li").forEach(function (x) {
                x.classList.remove("sel");
                x.style.background = "";
                x.style.border = "";
              });
              li.classList.add("sel");
              li.style.background = "#e3f2fd";
              li.style.border = "1px solid #90caf9";
            }, 220);
          }
        });
      }

      li.addEventListener("contextmenu", function (e) {
        e.preventDefault();
        e.stopPropagation();
        // Sağ tık → seçili değilse satırı seç
        if (!selectedFiles.has(f) && !multiSelectMode) {
          document.querySelectorAll("#dayList li").forEach(function (x) {
            x.classList.remove("sel");
            x.style.background = "";
            x.style.border = "";
          });
          li.classList.add("sel");
          li.style.background = "#fff3e0";
          li.style.border = "1px solid #ffb74d";
        }
        // Ctrl-seçimler varsa dosyayı da dahil et
        if (selectedFiles.size > 0 && !selectedFiles.has(f)) {
          selectedFiles.add(f);
        }
        showDayFileContextMenu(e, f);
      });

      list.appendChild(li);
    });
  }

  // ---- Dosya arama — tüm günleri kapsar ----
  fileSearch.oninput = (e) => {
    searchTerm = e.target.value.trim();
    btnClearFileSearch.style.display = searchTerm ? "block" : "none";
    searchTerm ? doQuickSearch() : load();
  };
  btnClearFileSearch.addEventListener("click", () => {
    fileSearch.value = ""; searchTerm = "";
    btnClearFileSearch.style.display = "none";
    fileSearch.focus();
    tagTerm ? doQuickSearch() : load();
  });

  // ---- Etiket arama — # otomatik prefix, tüm günleri kapsar ----
  tagSearch.addEventListener("focus", function () {
    if (!this.value) { this.value = "#"; tagTerm = ""; }
  });
  tagSearch.addEventListener("blur", function () {
    if (this.value === "#") { this.value = ""; tagTerm = ""; }
  });
  tagSearch.oninput = (e) => {
    let v = e.target.value;
    if (v && !v.startsWith("#")) v = "#" + v;
    if (v !== e.target.value) e.target.value = v;
    tagTerm = v;
    btnClearTagSearch.style.display = (v && v !== "#") ? "block" : "none";
    (tagTerm && tagTerm !== "#") ? doQuickSearch() : (searchTerm ? doQuickSearch() : load());
  };
  btnClearTagSearch.addEventListener("click", () => {
    tagSearch.value = ""; tagTerm = "";
    btnClearTagSearch.style.display = "none";
    tagSearch.focus();
    searchTerm ? doQuickSearch() : load();
  });

  // ---- Tüm günlerde hızlı arama (dosya adı + etiket ayrı ayrı) ----
  async function doQuickSearch() {
    const nameQ = searchTerm || "";
    const tagQ = tagTerm ? tagTerm.replace(/^#+/, "").trim() : "";

    try {
      const res = await window.api.searchFiles({
        nameQuery: nameQ,
        tagQuery: tagQ,
        dateFrom: "", dateTo: "", page: 0, pageSize: 500
      });

      list.innerHTML = "";

      if (!res.results || res.results.length === 0) {
        const empty = document.createElement("li");
        empty.textContent = "🔍 Eşleşen dosya bulunamadı";
        empty.style.cssText = "opacity:.55;font-style:italic;grid-column:1/-1;padding:10px 6px;font-size:12px;";
        list.appendChild(empty);
        return;
      }

      // Özet satırı
      const daySet = new Set(res.results.map(r => r.date));
      const hdr = document.createElement("li");
      hdr.textContent = `🔍 ${res.results.length} dosya · ${daySet.size} gün`;
      hdr.style.cssText = "grid-column:1/-1;font-size:11px;color:#5c6bc0;font-weight:700;padding:3px 6px;background:#e8eaf6;border-radius:4px;pointer-events:none;margin-bottom:2px;";
      list.appendChild(hdr);

      res.results.forEach(r => {
        const ext = r.ext || "";
        const icon = ext === "pdf" ? "📕" : (ext === "docx" || ext === "doc") ? "📘"
          : (ext === "xlsx" || ext === "xls") ? "📗" : ext === "txt" ? "📄"
            : ext.match(/jpe?g|png|gif|webp/) ? "🖼️" : "📁";

        const li = document.createElement("li");
        li.style.cssText = "display:flex;align-items:center;gap:5px;cursor:pointer;border-radius:5px;padding:4px 6px;border:1px solid transparent;";
        li.innerHTML = `<span style="flex-shrink:0">${icon}</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;" title="${r.file}">${r.file}</span>
        <span style="font-size:10px;color:#888;flex-shrink:0;margin-left:3px;">${r.date}</span>`;
        li.addEventListener("mouseenter", () => { li.style.background = "#f0f4ff"; li.style.borderColor = "#c5cae9"; });
        li.addEventListener("mouseleave", () => { li.style.background = ""; li.style.borderColor = "transparent"; });
        li.addEventListener("dblclick", () => window.api.openFile(r.date, r.file));
        li.addEventListener("click", () => { currentDate = r.date; datePicker.value = r.date; });
        list.appendChild(li);
      });
    } catch (err) {
      console.error("🔴 [RENDERER] Hızlı arama hatası:", err);
    }
  }

  // Günlük dosyalar için context menu
  function showDayFileContextMenu(e, filename) {
    document.querySelectorAll(".day-ctx-menu").forEach(m => m.remove());

    // Çoklu seçim: tıklanan dahil seçili dosyaları hedef al
    let targets;
    if (multiSelectMode && selectedFiles.size > 0) {
      // Tıklanan seçili değilse onu da ekle
      selectedFiles.add(filename);
      targets = Array.from(selectedFiles);
    } else {
      targets = [filename];
    }
    const isMulti = targets.length > 1;
    const label = isMulti ? targets.length + " dosya" : '"' + filename + '"';
    const today = new Date().toISOString().split("T")[0];

    const menu = document.createElement("div");
    menu.className = "day-ctx-menu";
    menu.style.cssText = [
      "position:fixed", "background:white", "border:1px solid #ddd",
      "border-radius:8px", "box-shadow:0 4px 18px rgba(0,0,0,0.18)",
      "z-index:9999", "min-width:200px", "visibility:hidden", "top:0", "left:0", "padding:4px 0"
    ].join(";");

    // Çoklu başlık bandı
    if (isMulti) {
      const hdr = document.createElement("div");
      hdr.textContent = "📦 " + targets.length + " dosya seçili";
      hdr.style.cssText = "padding:6px 12px;font-size:11px;font-weight:700;color:#3949ab;background:#e8eaf6;border-bottom:1px solid #c5cae9;border-radius:8px 8px 0 0;";
      menu.appendChild(hdr);
    }

    const menuItems = [];

    if (!isMulti) {
      menuItems.push({ icon: "📂", text: "Aç", action: async () => window.api.openFile(currentDate, filename) });
      menuItems.push({
        icon: "👁️", text: "Önizle", action: () => {
          const ext = filename.split(".").pop().toLowerCase();
          openFilePreview({ type: "day", date: currentDate, file: filename, ext, relPath: "", location: currentDate });
        }
      });
      menuItems.push({ divider: true });
      menuItems.push({ icon: "🏷️", text: "Etiket Ekle/Düzenle", action: () => showTagDialog(filename) });
      menuItems.push({ divider: true });
    }

    // Bugüne Kopyala (sadece bugün değilse)
    if (currentDate !== today) {
      menuItems.push({
        icon: "📅", text: isMulti ? "Bugüne Kopyala (" + targets.length + ")" : "Bugüne Kopyala",
        action: async () => {
          if (isMulti) {
            const r = await window.api.copyFilesToDate(targets, currentDate, today);
            if (r && r.success) { showToast("✓ " + r.count + " dosya bugüne kopyalandı", "success"); load(); }
            else showToast("✗ Kopyalama başarısız", "error");
          } else {
            const r = await window.api.copyFileToToday(currentDate, filename);
            if (r.success) { showToast('✓ "' + r.newName + '" bugüne kopyalandı', "success"); load(); }
          }
        }
      });
    }

    // Başka Güne Kopyala
    menuItems.push({
      icon: "🗓️", text: isMulti ? "Başka Güne Kopyala (" + targets.length + ")" : "Başka Güne Kopyala",
      action: () => showCopyToDateDialog(targets, currentDate)
    });

    // Klasöre Kaydet
    menuItems.push({
      icon: "📁", text: isMulti ? "Klasöre Kaydet (" + targets.length + ")" : "Klasöre Kaydet",
      action: () => {
        if (isMulti) {
          window.api.setPendingTransfers(targets.map(f => ({ file: f, date: currentDate })));
        } else {
          window.api.setPendingTransfer(filename, currentDate);
        }
        window.api.openFolderWindow();
      }
    });

    if (!isMulti) {
      menuItems.push({
        icon: "💾", text: "Bilgisayara Kaydet",
        action: async () => { await window.api.saveToPc(currentDate, filename); showToast("✓ Dosya bilgisayara kaydedildi", "success"); }
      });
    } else {
      menuItems.push({
        icon: "💾", text: "Hepsini PC'ye Kaydet (" + targets.length + ")",
        action: async () => {
          const result = await window.api.saveDayFilesMultiPc(currentDate, targets);
          if (result && result.success) {
            showToast(`✓ ${result.count} dosya bilgisayara kaydedildi`, "success");
            multiSelectMode = false;
            if (multiSelectBar) multiSelectBar.style.display = "none";
            selectedFiles.clear();
            load();
          } else if (result && !result.canceled) {
            showToast("✗ Kaydetme başarısız", "error");
          }
        }
      });
    }

    menuItems.push({ divider: true });
    if (!isMulti) menuItems.push({ icon: "✏️", text: "Yeniden Adlandır", action: () => renameFile(filename) });
    menuItems.push({
      icon: "🗑️", text: isMulti ? "Sil (" + targets.length + ")" : "Sil",
      action: () => isMulti ? deleteMultipleFiles(targets) : deleteFile(filename)
    });

    menuItems.forEach(item => {
      if (item.divider) {
        const divider = document.createElement("div");
        divider.style.cssText = "height: 1px; background: #e0e0e0; margin: 4px 0;";
        menu.appendChild(divider);
      } else {
        const menuItem = document.createElement("div");
        menuItem.textContent = `${item.icon} ${item.text}`;
        menuItem.style.cssText = `
        padding: 8px 12px;
        cursor: pointer;
        font-size: 14px;
      `;
        menuItem.onmouseenter = () => menuItem.style.background = "#f0f0f0";
        menuItem.onmouseleave = () => menuItem.style.background = "white";
        menuItem.onclick = () => {
          item.action();
          menu.remove();
        };
        menu.appendChild(menuItem);
      }
    });

    document.body.appendChild(menu);

    // Menü boyutunu ölç, sonra ekran sınırı içine konumlandır
    const mw = menu.offsetWidth || 190;
    const mh = menu.offsetHeight || 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = e.clientX;
    let top = e.clientY;

    if (left + mw > vw - 8) left = vw - mw - 8;
    if (top + mh > vh - 8) top = vh - mh - 8;
    if (left < 8) left = 8;
    if (top < 8) top = 8;

    menu.style.left = left + "px";
    menu.style.top = top + "px";
    menu.style.visibility = "visible";

    const closeMenu = () => {
      if (menu.parentNode) {
        menu.remove();
      }
      document.removeEventListener("click", closeMenu);
      // Menü kapanınca focus'u pencereye iade et (donma önleme)
      setTimeout(() => { try { window.focus(); } catch (e) { } }, 60);
    };

    setTimeout(() => document.addEventListener("click", closeMenu), 10);
  }

  // Etiket ekleme/düzenleme dialogu
  async function showTagDialog(filename) {
    // Tarihi snapshot olarak al - closure'da kaybolmasın
    const saveDate = currentDate;

    const meta = await window.api.getDayMeta(saveDate);

    // ÖNEMLİ: contextBridge Proxy'sini gerçek native array'e çevir
    const rawTags = (meta && meta.tags && meta.tags[filename]);
    const tagList = rawTags ? JSON.parse(JSON.stringify(rawTags)) : [];

    // Tüm günlerdeki etiketleri topla (yeni IPC ile)
    const allUsedTags = new Set();
    try {
      const allTags = await window.api.getAllTags();
      if (Array.isArray(allTags)) allTags.forEach(t => allUsedTags.add(String(t)));
    } catch (e) {
      // Fallback: sadece o günün etiketleri
      if (meta && meta.tags) {
        Object.values(meta.tags).forEach(arr => {
          if (arr && typeof arr[Symbol.iterator] === "function") {
            Array.from(arr).forEach(t => allUsedTags.add(String(t)));
          }
        });
      }
    }

    // Overlay
    const tagOverlay = document.createElement("div");
    tagOverlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;";

    const tagBox = document.createElement("div");
    tagBox.style.cssText = "background:white;padding:20px;border-radius:8px;width:500px;max-width:90%;max-height:80vh;overflow-y:auto;";

    const tagTitle = document.createElement("h3");
    tagTitle.textContent = "🏷️ " + filename + " - Etiketler";
    tagTitle.style.marginTop = "0";
    tagBox.appendChild(tagTitle);

    const tagInput = document.createElement("input");
    tagInput.placeholder = "Etiket yaz + Enter (# otomatik eklenir)";
    tagInput.style.cssText = "width:100%;padding:10px;margin-bottom:10px;border:1px solid #ddd;border-radius:4px;box-sizing:border-box;";
    tagBox.appendChild(tagInput);

    const selLabel = document.createElement("div");
    selLabel.textContent = "Seçili Etiketler:";
    selLabel.style.cssText = "font-weight:600;margin-bottom:8px;color:#333;";
    tagBox.appendChild(selLabel);

    const selArea = document.createElement("div");
    selArea.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;min-height:40px;padding:10px;background:#f5f5f5;border-radius:4px;margin-bottom:15px;";
    tagBox.appendChild(selArea);

    function renderSelected() {
      selArea.innerHTML = "";
      if (tagList.length === 0) {
        const msg = document.createElement("span");
        msg.textContent = "Henüz etiket eklenmemiş";
        msg.style.cssText = "color:#999;font-style:italic;";
        selArea.appendChild(msg);
      } else {
        tagList.forEach(function (tag) {
          const chip = document.createElement("div");
          chip.style.cssText = "background:#e3f2fd;color:#1976d2;padding:5px 10px;border-radius:14px;font-size:13px;font-weight:600;display:flex;align-items:center;gap:5px;cursor:context-menu;user-select:none;";
          const lbl = document.createElement("span");
          lbl.textContent = tag;
          const x = document.createElement("span");
          x.textContent = "✕";
          x.style.cssText = "cursor:pointer;opacity:0.7;font-size:11px;";
          x.onclick = function () {
            var i = tagList.indexOf(tag);
            if (i > -1) tagList.splice(i, 1);
            renderSelected();
            renderSuggestions();
          };
          // Sağ tık → silme menüsü
          chip.addEventListener("contextmenu", function (e) {
            e.preventDefault(); e.stopPropagation();
            const old = document.getElementById("__tagChipCtx");
            if (old) old.remove();
            const menu = document.createElement("div");
            menu.id = "__tagChipCtx";
            menu.style.cssText = "position:fixed;background:#fff;border:1px solid #ccc;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.18);z-index:99999;min-width:140px;padding:4px 0;";
            const delItem = document.createElement("div");
            delItem.style.cssText = "padding:8px 14px;cursor:pointer;font-size:13px;color:#c62828;display:flex;align-items:center;gap:8px;";
            delItem.innerHTML = "<span>🗑️</span><span>Etiketi Sil</span>";
            delItem.onmouseenter = function () { delItem.style.background = "#ffebee"; };
            delItem.onmouseleave = function () { delItem.style.background = ""; };
            delItem.onclick = function () {
              var i = tagList.indexOf(tag);
              if (i > -1) tagList.splice(i, 1);
              renderSelected(); renderSuggestions(); menu.remove();
            };
            menu.appendChild(delItem);
            menu.style.left = e.clientX + "px";
            menu.style.top = e.clientY + "px";
            document.body.appendChild(menu);
            setTimeout(function () {
              const r = menu.getBoundingClientRect();
              if (r.right > window.innerWidth) menu.style.left = (e.clientX - r.width) + "px";
              if (r.bottom > window.innerHeight) menu.style.top = (e.clientY - r.height) + "px";
            }, 0);
            const close = function () { menu.remove(); document.removeEventListener("click", close); };
            setTimeout(function () { document.addEventListener("click", close); }, 10);
          });
          chip.appendChild(lbl);
          chip.appendChild(x);
          selArea.appendChild(chip);
        });
      }
    }

    let suggBox = null;
    function renderSuggestions() {
      if (!suggBox) return;
      suggBox.querySelectorAll("button").forEach(function (btn) {
        var t = btn.getAttribute("data-tag");
        var on = tagList.indexOf(t) > -1;
        btn.style.background = on ? "#c8e6c9" : "#fff";
        btn.style.color = on ? "#2e7d32" : "#666";
        btn.style.borderColor = on ? "#4caf50" : "#ddd";
      });
    }

    if (allUsedTags.size > 0) {
      const suggLabelRow = document.createElement("div");
      suggLabelRow.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;";

      const suggLabel = document.createElement("div");
      suggLabel.textContent = "Mevcut Etiketler (tıkla ekle/çıkar):";
      suggLabel.style.cssText = "font-weight:600;color:#333;";

      const suggHint = document.createElement("div");
      suggHint.textContent = "Sağ tık → kalıcı sil";
      suggHint.style.cssText = "font-size:11px;color:#999;font-style:italic;";

      suggLabelRow.appendChild(suggLabel);
      suggLabelRow.appendChild(suggHint);
      tagBox.appendChild(suggLabelRow);

      suggBox = document.createElement("div");
      suggBox.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:15px;";
      Array.from(allUsedTags).sort().forEach(function (tag) {
        const btn = document.createElement("button");
        btn.textContent = tag;
        btn.setAttribute("data-tag", tag);
        var on = tagList.indexOf(tag) > -1;
        btn.style.cssText = "background:" + (on ? "#c8e6c9" : "#fff") + ";color:" + (on ? "#2e7d32" : "#666") + ";border:1px solid " + (on ? "#4caf50" : "#ddd") + ";padding:5px 10px;border-radius:12px;font-size:12px;cursor:pointer;";

        // Sol tık — dosyaya ekle/çıkar
        btn.onclick = function () {
          var i = tagList.indexOf(tag);
          if (i > -1) tagList.splice(i, 1); else tagList.push(tag);
          renderSelected();
          renderSuggestions();
        };

        // Sağ tık — kalıcı sil
        btn.oncontextmenu = async function (e) {
          e.preventDefault();
          e.stopPropagation();

          const confirmDel = await showInlineConfirm(`"${tag}" etiketi TÜM dosyalardan silinsin mi? Bu işlem geri alınamaz!`);
          if (!confirmDel) return;

          try {
            const result = await window.api.deleteTagGlobally(tag);
            if (result && result.success) {
              const idx = tagList.indexOf(tag);
              if (idx > -1) tagList.splice(idx, 1);
              allUsedTags.delete(tag);
              btn.remove();
              renderSelected();
              showToast(`✓ "${tag}" silindi (${result.count} dosyadan)`, "success", 3000);
              setTimeout(() => load(), 500);
            } else {
              showToast("✗ Silme başarısız", "error");
            }
          } catch (err) {
            console.error("🔴 [TAG] Silme hatası:", err);
            showToast("✗ Hata: " + err.message, "error");
          }
        };

        suggBox.appendChild(btn);
      });
      tagBox.appendChild(suggBox);
    }

    tagInput.onkeydown = function (e) {
      if (e.key === "Enter" && tagInput.value.trim()) {
        var t = tagInput.value.trim();
        if (!t.startsWith("#")) t = "#" + t;
        if (tagList.indexOf(t) === -1) { tagList.push(t); renderSelected(); renderSuggestions(); }
        tagInput.value = "";
      }
    };

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:10px;margin-top:15px;";

    const saveBtn = document.createElement("button");
    saveBtn.textContent = "✓ Kaydet";
    saveBtn.style.cssText = "flex:1;padding:10px;background:#4CAF50;color:white;border:none;border-radius:4px;cursor:pointer;font-weight:600;";
    saveBtn.onclick = async function () {
      saveBtn.disabled = true;
      saveBtn.textContent = "Kaydediliyor...";
      // JSON deep-copy: Proxy/contextBridge serialize sorununu kesin olarak çözer
      var sendTags = JSON.parse(JSON.stringify(tagList));
      console.log("🔵 [TAG] Kaydediliyor:", saveDate, filename, sendTags);
      try {
        var ok = await window.api.setFileTags(saveDate, filename, sendTags);
        console.log("🔵 [TAG] Sonuç:", ok);
        if (ok) {
          showToast("✓ Etiketler kaydedildi", "success");
          tagOverlay.remove();
          load();
        } else {
          showToast("✗ Kaydetme başarısız", "error");
          saveBtn.disabled = false;
          saveBtn.textContent = "✓ Kaydet";
        }
      } catch (err) {
        console.error("🔴 [TAG] Hata:", err);
        showToast("✗ Hata: " + err.message, "error");
        saveBtn.disabled = false;
        saveBtn.textContent = "✓ Kaydet";
      }
    };

    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "✕ İptal";
    cancelBtn.style.cssText = "flex:1;padding:10px;background:#666;color:white;border:none;border-radius:4px;cursor:pointer;";
    cancelBtn.onclick = function () { tagOverlay.remove(); };

    btnRow.appendChild(saveBtn);
    btnRow.appendChild(cancelBtn);
    tagBox.appendChild(btnRow);

    tagOverlay.appendChild(tagBox);
    tagOverlay.onclick = function (e) { if (e.target === tagOverlay) tagOverlay.remove(); };
    document.body.appendChild(tagOverlay);

    renderSelected();
    setTimeout(function () { tagInput.focus(); }, 100);
  }

  async function renameFile(filename) {
    const result = await window.api.showRenameDayFileDialog(currentDate, filename);
    if (result.success) {
      showToast("✓ Dosya yeniden adlandırıldı", "success");
      load();
    }
  }

  async function deleteFile(filename) {
    if (!(await showInlineConfirm(`"${filename}" silinsin mi?`))) return;
    await window.api.deleteDayFile(currentDate, filename);
    showToast("✓ Dosya silindi", "success");
    load();
  }

  async function deleteMultipleFiles(files) {
    if (!(await showInlineConfirm(files.length + " dosya silinsin mi?"))) return;
    try {
      for (const f of files) await window.api.deleteDayFile(currentDate, f);
      showToast("✓ " + files.length + " dosya silindi", "success");
      selectedFiles.clear();
      load();
    } catch (err) { showToast("✗ Silme başarısız", "error"); }
  }

  function showCopyToDateDialog(files, fromDate) {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;z-index:10001;";

    const box = document.createElement("div");
    box.style.cssText = "background:white;border-radius:12px;width:320px;padding:24px;box-shadow:0 8px 32px rgba(0,0,0,0.25);font-family:inherit;";

    const title = document.createElement("div");
    title.textContent = files.length > 1 ? "🗓️ " + files.length + " Dosyayı Kopyala" : "🗓️ Dosyayı Kopyala";
    title.style.cssText = "font-size:15px;font-weight:700;color:#1a237e;margin-bottom:16px;";

    const lbl = document.createElement("div");
    lbl.textContent = "Hedef gün:";
    lbl.style.cssText = "font-size:13px;color:#555;margin-bottom:8px;font-weight:600;";

    const di = document.createElement("input");
    di.type = "date";
    di.value = new Date().toISOString().split("T")[0];
    di.style.cssText = "width:100%;padding:10px;border:1.5px solid #c5cae9;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:16px;";

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

    const btnC = document.createElement("button");
    btnC.textContent = "İptal";
    btnC.style.cssText = "padding:8px 18px;border:1.5px solid #ddd;border-radius:7px;background:#f5f5f5;color:#555;cursor:pointer;font-size:13px;font-weight:600;";

    const btnOk = document.createElement("button");
    btnOk.textContent = "Kopyala";
    btnOk.style.cssText = "padding:8px 18px;border:none;border-radius:7px;background:#3949ab;color:white;cursor:pointer;font-size:13px;font-weight:700;";

    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
    btnC.onclick = close;
    overlay.onclick = (ev) => { if (ev.target === overlay) close(); };

    btnOk.onclick = async () => {
      const toDate = di.value;
      if (!toDate || toDate === fromDate) { showToast("⚠️ Farklı bir gün seçin", "warning"); return; }
      close();
      const res = await window.api.copyFilesToDate(files, fromDate, toDate);
      if (res && res.success) showToast("✓ " + res.count + " dosya " + toDate + " gününe kopyalandı", "success");
      else showToast("✗ Kopyalama başarısız", "error");
    };

    const onKey = (ev) => {
      if (ev.key === "Enter") { close(); btnOk.click(); }
      if (ev.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);

    row.appendChild(btnC); row.appendChild(btnOk);
    box.appendChild(title); box.appendChild(lbl); box.appendChild(di); box.appendChild(row);
    overlay.appendChild(box); document.body.appendChild(overlay);
    setTimeout(() => di.focus(), 30);
  }

  // ================= DATE PICKER CHANGE =================
  datePicker.onchange = () => {
    currentDate = datePicker.value;
    console.log("🔵 [RENDERER] Date changed to:", currentDate);

    // Çoklu seçim modunu kapat
    if (multiSelectMode) {
      multiSelectMode = false;
      multiSelectBar.style.display = "none";
      selectedFiles.clear();
    }

    // Arama kutularını temizle
    fileSearch.value = ""; searchTerm = ""; btnClearFileSearch.style.display = "none";
    tagSearch.value = ""; tagTerm = ""; btnClearTagSearch.style.display = "none";

    load();
    loadAutosave();
  };

  // ================= ÇOKLU SEÇİM MOD =================
  btnMultiSelect.onclick = () => {
    multiSelectMode = true;
    multiSelectBar.style.display = "flex";
    selectedFiles.clear();
    load();
  };

  btnCancelMultiDay.onclick = () => {
    multiSelectMode = false;
    multiSelectBar.style.display = "none";
    selectedFiles.clear();
    // Ctrl-sel stillerini temizle
    document.querySelectorAll("#dayList li.ctrl-sel").forEach(x => {
      x.classList.remove("ctrl-sel");
      x.style.background = "";
      x.style.border = "";
    });
    load();
  };

  btnSelectAllDay.onclick = () => {
    document.querySelectorAll("#dayList input[type=checkbox]").forEach(cb => {
      cb.checked = true;
      selectedFiles.add(cb.dataset.filename);
    });
    const cnt = document.getElementById("multiSelectCount");
    if (cnt) cnt.textContent = selectedFiles.size + " seçili";
    showToast(`✓ ${selectedFiles.size} dosya seçildi`, "info", 1500);
  };

  btnDeleteSelectedDay.onclick = async () => {
    if (selectedFiles.size === 0) {
      showToast("⚠️ Seçili dosya yok", "warning");
      return;
    }

    if (!(await showInlineConfirm(`${selectedFiles.size} dosya silinsin mi?`))) return;

    try {
      btnDeleteSelectedDay.disabled = true;
      btnDeleteSelectedDay.textContent = "Siliniyor...";

      for (const file of selectedFiles) {
        await window.api.deleteDayFile(currentDate, file);
      }

      showToast(`✓ ${selectedFiles.size} dosya silindi`, "success");

      // Çoklu seçim modundan çık
      multiSelectMode = false;
      multiSelectBar.style.display = "none";
      selectedFiles.clear();

      load();
    } catch (err) {
      showToast("✗ Silme işlemi başarısız", "error");
    } finally {
      btnDeleteSelectedDay.disabled = false;
      btnDeleteSelectedDay.textContent = "🗑️ Seçilenleri Sil";
    }
  };

  btnDownloadSelectedDay.onclick = async () => {
    if (selectedFiles.size === 0) {
      showToast("⚠️ Seçili dosya yok", "warning");
      return;
    }

    try {
      btnDownloadSelectedDay.disabled = true;
      btnDownloadSelectedDay.textContent = "İndiriliyor...";

      const filesArray = Array.from(selectedFiles);
      const result = await window.api.saveDayFilesMultiPc(currentDate, filesArray);

      if (result && result.success) {
        showToast(`✓ ${result.count} dosya indirildi`, "success");
        // Çoklu seçim modundan çık
        multiSelectMode = false;
        multiSelectBar.style.display = "none";
        selectedFiles.clear();
        // Ctrl-sel stillerini temizle
        document.querySelectorAll("#dayList li.ctrl-sel").forEach(x => {
          x.classList.remove("ctrl-sel");
          x.style.background = "";
          x.style.border = "";
        });
        load();
      } else if (result && !result.canceled) {
        showToast("✗ İndirme başarısız", "error");
      }
    } catch (err) {
      showToast("✗ İndirme işlemi başarısız", "error");
    } finally {
      btnDownloadSelectedDay.disabled = false;
      btnDownloadSelectedDay.textContent = "⬇️ İndir";
    }
  };

  // ================= CONTEXT MENU EVENTS =================

  window.api.onCtxDelete(async (file) => {
    if (!(await showInlineConfirm(`"${file}" silinsin mi?`))) return;

    try {
      await window.api.deleteDayFile(currentDate, file);
      showToast("✓ Dosya silindi", "success");
      load();
    } catch (err) {
      showToast("✗ Silme başarısız", "error");
    }
  });

  window.api.onCtxRename(async (file) => {
    try {
      // Özel dialog penceresi kullan
      const result = await window.api.showRenameDayFileDialog(currentDate, file);

      if (!result.success) {
        if (result.message !== "İptal edildi") {
          showToast("⚠️ " + result.message, "warning");
        }
        return;
      }

      showToast("✓ Dosya yeniden adlandırıldı", "success");
      load();
    } catch (err) {
      console.error("🔴 [RENDERER] Yeniden adlandırma hatası:", err);
      showToast("✗ Yeniden adlandırma başarısız", "error");
    }
  });

  window.api.onCtxSavePc(async (file) => {
    try {
      await window.api.saveToPc(currentDate, file);
      showToast("✓ Dosya bilgisayara kaydedildi", "success");
    } catch (err) {
      showToast("✗ Kaydetme başarısız", "error");
    }
  });

  // onCtxSaveFolder — klasör paneli DOMContentLoaded içinde yönetiliyor

  window.api.onCtxCopyToToday(async (file, date) => {
    try {
      const result = await window.api.copyFileToToday(date, file);

      if (result.success) {
        showToast(`✓ "${result.newName}" bugüne kopyalandı`, "success");

        // Eğer bugündeyse listeyi yenile
        const today = new Date().toISOString().split('T')[0];
        if (currentDate === today) {
          load();
        }
      } else {
        showToast("⚠️ " + result.message, "warning");
      }
    } catch (err) {
      console.error("🔴 [RENDERER] Bugüne kopyalama hatası:", err);
      showToast("✗ Kopyalama başarısız", "error");
    }
  });

  // ================= NOTE CONTEXT MENU =================
  document.addEventListener("contextmenu", function (e) {
    const isTextInput = e.target.tagName === "TEXTAREA" || (e.target.tagName === "INPUT" && ["text", "search", "password", "email", "number"].includes(e.target.type));
    if (!isTextInput) return;

    e.preventDefault();
    var old = document.getElementById("__globalInputCtxMenu");
    if (old) old.remove();

    var menu = document.createElement("div");
    menu.id = "__globalInputCtxMenu";
    menu.style.cssText = "position:fixed;background:#fff;border:1px solid #ccc;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.18);z-index:9999;min-width:170px;padding:4px 0;";

    const targetInput = e.target;

    [
      { icon: "✂️", text: "Kes", act: "cut" },
      { icon: "📋", text: "Kopyala", act: "copy" },
      { icon: "📌", text: "Yapıştır", act: "paste" },
      null,
      { icon: "☑️", text: "Tümünü Seç", act: "select" },
      { icon: "🗑️", text: "Sil", act: "delete" }
    ].forEach(function (item) {
      if (!item) {
        var sep = document.createElement("div");
        sep.style.cssText = "height:1px;background:#e0e0e0;margin:4px 0;";
        menu.appendChild(sep);
        return;
      }
      var row = document.createElement("div");
      row.style.cssText = "padding:8px 14px;cursor:pointer;font-size:13px;display:flex;align-items:center;gap:8px;color:#333;";
      row.innerHTML = "<span style='font-size:14px'>" + item.icon + "</span><span>" + item.text + "</span>";
      row.onmouseenter = function () { row.style.background = "#f0f4ff"; };
      row.onmouseleave = function () { row.style.background = ""; };
      row.onclick = function () {
        targetInput.focus();
        if (item.act === "cut") document.execCommand("cut");
        if (item.act === "copy") document.execCommand("copy");
        if (item.act === "paste") document.execCommand("paste");
        if (item.act === "select") targetInput.select();
        if (item.act === "delete") {
          var s = targetInput.selectionStart, e = targetInput.selectionEnd;
          if (s !== e) {
            targetInput.value = targetInput.value.substring(0, s) + targetInput.value.substring(e);
            targetInput.selectionStart = targetInput.selectionEnd = s;
          } else if (s > 0) {
            targetInput.value = targetInput.value.substring(0, s - 1) + targetInput.value.substring(s);
            targetInput.selectionStart = targetInput.selectionEnd = s - 1;
          }
          targetInput.dispatchEvent(new Event("input"));
        }
        menu.remove();
      };
      menu.appendChild(row);
    });

    document.body.appendChild(menu);
    var left = e.clientX, top = e.clientY;
    setTimeout(function () {
      var r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth) left = window.innerWidth - r.width - 6;
      if (r.bottom > window.innerHeight) top = window.innerHeight - r.height - 6;
      menu.style.left = Math.max(4, left) + "px";
      menu.style.top = Math.max(4, top) + "px";
    }, 0);

    function closeNote() { if (menu.parentNode) menu.remove(); document.removeEventListener("click", closeNote); }
    setTimeout(function () { document.addEventListener("click", closeNote); }, 10);
  });

  // ================= INITIALIZE =================
  load();
  loadAutosave();

  // ===== HEADER: SAAT VE TARİH =====
  (function startClock() {
    var DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
    var clockEl = document.getElementById("headerClock");
    var dateEl = document.getElementById("headerDate");
    function tick() {
      var n = new Date();
      if (clockEl) clockEl.textContent =
        String(n.getHours()).padStart(2, "0") + ":" +
        String(n.getMinutes()).padStart(2, "0") + ":" +
        String(n.getSeconds()).padStart(2, "0");
      if (dateEl) dateEl.textContent =
        String(n.getDate()).padStart(2, "0") + "." +
        String(n.getMonth() + 1).padStart(2, "0") + "." +
        n.getFullYear() + "  " + DAYS[n.getDay()];
    }
    tick();
    setInterval(tick, 1000);
  })();


  // ==========================
  // PEOPLE MANAGEMENT - YENİ SİSTEM
  // ==========================
  const peopleModal = document.getElementById("peopleModal");
  const personDetailModal = document.getElementById("personDetailModal");
  const btnClosePeopleList = document.getElementById("btnClosePeopleList");
  const btnNewPerson = document.getElementById("btnNewPerson");
  const peopleList = document.getElementById("peopleList");
  const peopleSearch = document.getElementById("peopleSearch");

  const personDetailTitle = document.getElementById("personDetailTitle");
  const personId = document.getElementById("personId");
  const personName = document.getElementById("personName");
  const personPhone = document.getElementById("personPhone");
  const personEmail = document.getElementById("personEmail");
  const personNotes = document.getElementById("personNotes");
  const btnSavePerson = document.getElementById("btnSavePerson");
  const btnCancelPerson = document.getElementById("btnCancelPerson");

  let currentPersonId = null;
  let notesAutosaveTimer = null;

  // Kişi butonunu bul
  const sidebarButtons = document.querySelectorAll('.sidebar button, aside button');
  let btnKisi = null;

  sidebarButtons.forEach(btn => {
    if (btn.textContent.includes('Kişi') || btn.id === 'btnKisi') {
      btnKisi = btn;
    }
  });

  if (!btnKisi) {
    btnKisi = document.getElementById('btnKisi');
  }

  // Telefon numarasını formatla: 0 555 111 11 11 (11 hane) veya 555 111 11 11 (10 hane)
  function formatPhoneNumber(value) {
    const digits = value.replace(/\D/g, '');

    // 0 ile başlıyorsa → 11 haneli format: 0 AAA BBB CC DD
    if (digits.startsWith('0')) {
      const limited = digits.slice(0, 11);
      if (limited.length === 0) return '';
      if (limited.length <= 1) return limited;
      if (limited.length <= 4) return limited[0] + ' ' + limited.slice(1);
      if (limited.length <= 7) return limited[0] + ' ' + limited.slice(1, 4) + ' ' + limited.slice(4);
      if (limited.length <= 9) return limited[0] + ' ' + limited.slice(1, 4) + ' ' + limited.slice(4, 7) + ' ' + limited.slice(7);
      return limited[0] + ' ' + limited.slice(1, 4) + ' ' + limited.slice(4, 7) + ' ' + limited.slice(7, 9) + ' ' + limited.slice(9);
    }

    // 0 olmadan başlıyorsa → 10 haneli format: AAA BBB CC DD
    const limited = digits.slice(0, 10);
    if (limited.length === 0) return '';
    if (limited.length <= 3) return limited;
    if (limited.length <= 6) return limited.slice(0, 3) + ' ' + limited.slice(3);
    if (limited.length <= 8) return limited.slice(0, 3) + ' ' + limited.slice(3, 6) + ' ' + limited.slice(6);
    return limited.slice(0, 3) + ' ' + limited.slice(3, 6) + ' ' + limited.slice(6, 8) + ' ' + limited.slice(8);
  }

  // Telefon input otomatik format
  personPhone.oninput = (e) => {
    const el = e.target;
    const oldValue = el.value;
    const cursorPos = el.selectionStart;

    // Cursor öncesindeki rakam sayısını say
    const digitsBeforeCursor = oldValue.slice(0, cursorPos).replace(/\D/g, '').length;

    const newValue = formatPhoneNumber(oldValue);

    if (newValue !== oldValue) {
      el.value = newValue;
      // Yeni değerde aynı kaçıncı rakamın ardına git
      let digitCount = 0;
      let newPos = 0;
      for (let i = 0; i < newValue.length; i++) {
        if (/\d/.test(newValue[i])) {
          digitCount++;
          if (digitCount === digitsBeforeCursor) {
            newPos = i + 1;
            break;
          }
        }
        newPos = i + 1;
      }
      // Hiç rakam yoksa başa git
      if (digitsBeforeCursor === 0) newPos = 0;
      el.setSelectionRange(newPos, newPos);
    }
  };

  // Ana liste modalını aç
  if (btnKisi) {
    console.log("✅ [RENDERER] Kişi butonu bulundu");
    btnKisi.onclick = () => {
      console.log("🔵 [RENDERER] Kişi butonu tıklandı");
      peopleModal.classList.remove("hidden");
      loadPeopleList();
    };
  } else {
    console.warn("⚠️ [RENDERER] Kişi butonu bulunamadı!");
  }

  // Ana listeyi kapat
  btnClosePeopleList.onclick = () => {
    peopleModal.classList.add("hidden");
    peopleSearch.value = "";
    // Modal kapanınca focus'u ana note alanına iade et
    setTimeout(() => { try { document.getElementById("note").focus(); } catch (e) { } }, 60);
  };

  // Yeni kişi ekle
  btnNewPerson.onclick = () => {
    openPersonDetail(null);
  };

  // Kişileri alfabetik listele
  async function loadPeopleList(searchTerm = "") {
    try {
      let people = await window.api.peopleList();
      console.log("🔵 [RENDERER] Kişiler yüklendi:", people.length);

      // Alfabetik sırala
      people.sort((a, b) => a.name.localeCompare(b.name, 'tr'));

      // Arama filtresi
      const filtered = searchTerm
        ? people.filter(p =>
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (p.phone && p.phone.includes(searchTerm)) ||
          (p.email && p.email.toLowerCase().includes(searchTerm.toLowerCase()))
        )
        : people;

      peopleList.innerHTML = "";

      if (filtered.length === 0) {
        peopleList.innerHTML = `
        <div style="text-align: center; padding: 40px; color: #999; font-style: italic;">
          ${searchTerm ? "🔍 Kişi bulunamadı" : "👥 Henüz kişi eklenmemiş"}
        </div>
      `;
        return;
      }

      filtered.forEach(person => {
        const div = document.createElement("div");
        div.style.cssText = `
        background: white;
        padding: 15px;
        margin-bottom: 10px;
        border-radius: 8px;
        border: 1px solid #e0e0e0;
        display: flex;
        justify-content: space-between;
        align-items: center;
        cursor: pointer;
        transition: all 0.2s;
      `;

        div.onmouseenter = () => {
          div.style.background = "#f0f7ff";
          div.style.borderColor = "#2196f3";
          div.style.transform = "translateX(5px)";
        };

        div.onmouseleave = () => {
          div.style.background = "white";
          div.style.borderColor = "#e0e0e0";
          div.style.transform = "translateX(0)";
        };

        const info = document.createElement("div");
        info.style.flex = "1";

        const name = document.createElement("div");
        name.style.cssText = "font-weight: 600; font-size: 16px; color: #333; margin-bottom: 4px;";
        name.textContent = person.name;

        const details = document.createElement("div");
        details.style.cssText = "font-size: 13px; color: #666;";
        const parts = [];
        if (person.phone) parts.push("📞 " + person.phone);
        if (person.email) parts.push("📧 " + person.email);
        details.textContent = parts.join(" • ") || "Detay yok";

        info.appendChild(name);
        info.appendChild(details);

        const actions = document.createElement("div");
        actions.style.cssText = "display: flex; gap: 8px;";

        const btnOpen = document.createElement("button");
        btnOpen.style.cssText = `
        padding: 8px 16px;
        background: #2196f3;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
      `;
        btnOpen.textContent = "📂 Aç";
        btnOpen.onclick = (e) => {
          e.stopPropagation();
          openPersonDetail(person);
        };

        const btnDelete = document.createElement("button");
        btnDelete.style.cssText = `
        padding: 8px 16px;
        background: #f44336;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
      `;
        btnDelete.textContent = "🗑️ Sil";
        btnDelete.onclick = (e) => {
          e.stopPropagation();
          deletePerson(person);
        };

        actions.appendChild(btnOpen);
        actions.appendChild(btnDelete);

        div.appendChild(info);
        div.appendChild(actions);

        // Tıklayınca da aç
        div.onclick = () => openPersonDetail(person);

        peopleList.appendChild(div);
      });
    } catch (err) {
      console.error("🔴 [RENDERER] Kişi yükleme hatası:", err);
      showToast("✗ Kişiler yüklenemedi", "error");
    }
  }

  // Arama
  peopleSearch.oninput = (e) => {
    loadPeopleList(e.target.value);
  };

  // Kişi detay modalını aç
  function openPersonDetail(person) {
    peopleModal.classList.add("hidden");
    personDetailModal.classList.remove("hidden");

    if (person) {
      currentPersonId = person.id;
      personDetailTitle.textContent = "✏️ Kişi Düzenle";
      personId.value = person.id;
      personName.value = person.name;
      personPhone.value = person.phone || "";
      personEmail.value = person.email || "";
      personNotes.value = person.notes || "";
    } else {
      currentPersonId = null;
      personDetailTitle.textContent = "➕ Yeni Kişi";
      personId.value = "";
      personName.value = "";
      personPhone.value = "";
      personEmail.value = "";
      personNotes.value = "";
    }
  }

  // ---- Metin alanları için sağ tık (genel) ----
  function attachTextContextMenu(el) {
    el.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      e.stopPropagation();

      // Eski metin menüsünü kaldır
      const old = document.getElementById("textCtxMenu");
      if (old) old.remove();

      const isReadOnly = el.readOnly || el.disabled;
      const hasSelection = el.selectionStart !== el.selectionEnd;

      const ctx = document.createElement("div");
      ctx.id = "textCtxMenu";
      ctx.style.cssText = [
        "position:fixed",
        "background:white",
        "border:1px solid #ccc",
        "border-radius:6px",
        "box-shadow:0 3px 10px rgba(0,0,0,0.18)",
        "z-index:99999",
        "min-width:160px",
        "overflow:hidden",
        "visibility:hidden",
        "top:0",
        "left:0"
      ].join(";");

      const actions = [
        { label: "✂️ Kes", disabled: isReadOnly || !hasSelection, fn: () => { document.execCommand("cut"); } },
        { label: "📋 Kopyala", disabled: !hasSelection, fn: () => { document.execCommand("copy"); } },
        {
          label: "📌 Yapıştır", disabled: isReadOnly, fn: async () => {
            try {
              const txt = await navigator.clipboard.readText();
              const s = el.selectionStart, end = el.selectionEnd;
              el.value = el.value.slice(0, s) + txt + el.value.slice(end);
              el.selectionStart = el.selectionEnd = s + txt.length;
              el.dispatchEvent(new Event("input"));
            } catch { document.execCommand("paste"); }
          }
        },
        { sep: true },
        { label: "🔠 Tümünü Seç", disabled: false, fn: () => { el.select(); } },
        { sep: true },
        { label: "🗑️ Sil", disabled: isReadOnly || !hasSelection, fn: () => { document.execCommand("delete"); } },
      ];

      actions.forEach(function (a) {
        if (a.sep) {
          const d = document.createElement("div");
          d.style.cssText = "height:1px;background:#e0e0e0;margin:3px 0;";
          ctx.appendChild(d);
          return;
        }
        const item = document.createElement("div");
        item.textContent = a.label;
        item.style.cssText = [
          "padding:8px 14px",
          "font-size:13px",
          "cursor:" + (a.disabled ? "default" : "pointer"),
          "color:" + (a.disabled ? "#bbb" : "#222"),
          "user-select:none"
        ].join(";");
        if (!a.disabled) {
          item.onmouseenter = () => { item.style.background = "#f0f0f0"; };
          item.onmouseleave = () => { item.style.background = ""; };
          item.onmousedown = (ev) => { ev.preventDefault(); a.fn(); ctx.remove(); };
        }
        ctx.appendChild(item);
      });

      document.body.appendChild(ctx);

      // Ölç, konumlandır
      const mw = ctx.offsetWidth || 165;
      const mh = ctx.offsetHeight || 10;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = e.clientX, top = e.clientY;
      if (left + mw > vw - 8) left = vw - mw - 8;
      if (top + mh > vh - 8) top = vh - mh - 8;
      if (left < 8) left = 8;
      if (top < 8) top = 8;
      ctx.style.left = left + "px";
      ctx.style.top = top + "px";
      ctx.style.visibility = "visible";

      const close = (ev) => {
        if (!ctx.contains(ev.target)) { ctx.remove(); document.removeEventListener("mousedown", close); }
      };
      setTimeout(() => document.addEventListener("mousedown", close), 10);
    });
  }

  // Kişiler formunun tüm metin alanlarına uygula
  attachTextContextMenu(personName);
  attachTextContextMenu(personPhone);
  attachTextContextMenu(personEmail);
  attachTextContextMenu(personNotes);

  // Kişi kaydet
  btnSavePerson.onclick = async () => {
    const name = personName.value.trim();

    if (!name) {
      showToast("⚠️ İsim boş olamaz", "warning");
      return;
    }

    const person = {
      id: currentPersonId || undefined,
      name,
      phone: personPhone.value.trim(),
      email: personEmail.value.trim(),
      notes: personNotes.value.trim()
    };

    try {
      const result = await window.api.peopleSave(person);

      if (result) {
        showToast(
          currentPersonId ? "✓ Kişi güncellendi" : "✓ Kişi eklendi",
          "success"
        );

        personDetailModal.classList.add("hidden");
        peopleModal.classList.remove("hidden");
        loadPeopleList();
        setTimeout(() => { try { peopleSearch.focus(); } catch (e) { } }, 60);
      } else {
        showToast("✗ Kaydetme başarısız", "error");
      }
    } catch (err) {
      console.error("🔴 [RENDERER] Kişi kaydetme hatası:", err);
      showToast("✗ Bir hata oluştu", "error");
    }
  };

  // Detay modalını kapat
  btnCancelPerson.onclick = () => {
    personDetailModal.classList.add("hidden");
    peopleModal.classList.remove("hidden");
    // Listeye dönünce search'e focus ver
    setTimeout(() => { try { peopleSearch.focus(); } catch (e) { } }, 60);
  };

  // Kişi sil — native confirm() kullanmıyoruz, Electron'da imleç kilitliyor
  async function deletePerson(person) {
    const ok = await showInlineConfirm(`"${person.name}" silinsin mi?`);
    if (!ok) return;

    try {
      const result = await window.api.peopleDelete(person.id);

      if (result) {
        showToast("✓ Kişi silindi", "success");
        loadPeopleList();
      } else {
        showToast("✗ Silme başarısız", "error");
      }
    } catch (err) {
      console.error("🔴 [RENDERER] Kişi silme hatası:", err);
      showToast("✗ Bir hata oluştu", "error");
    }
  }

  // Inline onay kutusu — native confirm() yerine, focus sorununu önler
  // showInlineConfirm → global scope'a taşındı (aşağıya bak)

  // ================= REFRESH DAY FILES EVENT =================
  window.api.onRefreshDayFiles((date) => {
    console.log("🔵 [RENDERER] Gün dosyaları yenileniyor:", date);

    // Eğer şu anki tarih aynıysa listeyi yenile
    if (date === currentDate) {
      load();
      showToast("✓ Dosya listeye eklendi", "success", 2000);
    }
  });

  // ==========================
  // SIDEBAR CALENDAR
  // ==========================
  let calendarMonth = new Date();
  let daysWithFilesData = {};
  let daysWithRemindersData = new Set();

  // Takvimi render et
  async function renderCalendar() {
    try {
      const allDays = await window.api.listAllDays();

      // Dosya olan günleri say
      daysWithFilesData = {};
      for (const day of allDays) {
        const files = await window.api.listDayFiles(day);
        if (files.length > 0) {
          daysWithFilesData[day] = files.length;
        }
      }

      // Hatırlatıcı olan günleri al
      try {
        const rDays = await window.api.reminderGetDays();
        daysWithRemindersData = new Set(rDays);
      } catch (e) {
        daysWithRemindersData = new Set();
      }

      const year = calendarMonth.getFullYear();
      const month = calendarMonth.getMonth();

      const monthNames = [
        'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
      ];

      document.getElementById('calTitle').textContent = monthNames[month] + ' ' + year;

      const grid = document.getElementById('calDays');
      grid.innerHTML = '';

      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);
      const daysInMonth = lastDay.getDate();

      let startDay = firstDay.getDay() - 1;
      if (startDay === -1) startDay = 6;

      // Boş hücreler
      for (let i = 0; i < startDay; i++) {
        const empty = document.createElement('div');
        empty.className = 'cal-day empty';
        grid.appendChild(empty);
      }

      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];

      // Günler
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const hasFiles = daysWithFilesData[dateStr];

        const dayDiv = document.createElement('div');
        dayDiv.className = 'cal-day';
        dayDiv.textContent = day;
        dayDiv.dataset.date = dateStr;

        // Bugün mü?
        if (dateStr === todayStr) {
          dayDiv.classList.add('today');
        }

        // Seçili gün mü?
        if (dateStr === currentDate) {
          dayDiv.classList.add('selected');
        }

        // Dosya var mı?
        if (hasFiles) {
          dayDiv.classList.add('has-files');
        }

        // Hatırlatıcı var mı?
        if (daysWithRemindersData.has(dateStr)) {
          dayDiv.classList.add('has-reminder');
          dayDiv.title = '🔔 Bu günde hatırlatıcı var';
        }

        // Tıklama
        dayDiv.onclick = () => selectCalendarDay(dateStr);

        grid.appendChild(dayDiv);
      }
    } catch (err) {
      console.error('🔴 [RENDERER] Takvim render hatası:', err);
    }
  }

  // Takvimden gün seç
  function selectCalendarDay(dateStr) {
    currentDate = dateStr;
    datePicker.value = dateStr;
    load();
    loadAutosave();
    renderCalendar(); // Seçimi güncelle
  }

  // Takvim navigation
  document.getElementById('calPrev').onclick = () => {
    calendarMonth.setMonth(calendarMonth.getMonth() - 1);
    renderCalendar();
  };

  document.getElementById('calNext').onclick = () => {
    calendarMonth.setMonth(calendarMonth.getMonth() + 1);
    renderCalendar();
  };

  document.getElementById('calToday').onclick = () => {
    const today = new Date();
    currentDate = today.toISOString().split('T')[0];
    datePicker.value = currentDate;
    calendarMonth = new Date();
    load();
    loadAutosave();
    renderCalendar();
  };

  // Takvimi başlat
  renderCalendar();

  // Dosya eklendiğinde/silindiğinde takvimi güncelle
  const originalLoadFunc = load;
  async function loadWithCalendar() {
    await originalLoadFunc();
    await renderCalendar();
  }
  load = loadWithCalendar;

  // ==========================
  // HATIRLATICI MODÜLÜ
  // ==========================
  (function () {
    const addModal = document.getElementById("reminderModal");
    const listModal = document.getElementById("reminderListModal");
    const btnRemind = document.getElementById("btnRemind");
    const btnRlOpen = document.getElementById("btnReminderList");
    const btnCloseAdd = document.getElementById("btnCloseReminder");
    const btnCloseList = document.getElementById("btnCloseReminderList");
    const btnSave = document.getElementById("btnSaveReminder");
    const btnCancel = document.getElementById("btnCancelReminder");
    const titleInput = document.getElementById("reminderTitle");
    const noteInput = document.getElementById("reminderNote");
    const datePicker2 = document.getElementById("reminderDatePicker");
    const listContent = document.getElementById("reminderListContent");

    const TR_DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
    const TR_MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

    function formatDate(dateStr) {
      const d = new Date(dateStr + "T00:00:00");
      return TR_DAYS[d.getDay()] + ", " + d.getDate() + " " + TR_MONTHS[d.getMonth()] + " " + d.getFullYear();
    }

    // -------- Ekle modal --------
    function openAddModal() {
      titleInput.value = "";
      noteInput.value = "";
      datePicker2.value = currentDate;   // Takvimde seçili günü varsayılan yap
      datePicker2.min = "";            // Geçmiş tarihe de eklenebilsin
      if (document.getElementById("reminderTimePicker")) document.getElementById("reminderTimePicker").value = "";
      addModal.classList.remove("hidden");
      setTimeout(() => titleInput.focus(), 100);
    }
    function closeAddModal() { addModal.classList.add("hidden"); }

    btnRemind.addEventListener("click", openAddModal);
    btnCloseAdd.addEventListener("click", closeAddModal);
    btnCancel.addEventListener("click", closeAddModal);
    addModal.addEventListener("click", e => { if (e.target === addModal) closeAddModal(); });

    // Enter ile kaydet (textarea hariç)
    titleInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); saveReminder(); } });

    // -------- Kaydet --------
    async function saveReminder() {
      const title = titleInput.value.trim();
      const saveDate = datePicker2.value;
      const timeValue = document.getElementById("reminderTimePicker") ? document.getElementById("reminderTimePicker").value : "";

      if (!title) {
        showToast("⚠️ Başlık boş olamaz", "warning");
        titleInput.focus();
        return;
      }
      if (!saveDate) {
        showToast("⚠️ Lütfen bir tarih seçin", "warning");
        datePicker2.focus();
        return;
      }

      btnSave.disabled = true;
      btnSave.textContent = "Kaydediliyor...";
      try {
        await window.api.reminderSave({
          date: saveDate,
          time: timeValue,
          title: title,
          note: noteInput.value.trim()
        });
        showToast("🔔 Hatırlatıcı eklendi: " + formatDate(saveDate) + (timeValue ? ` ${timeValue}` : ""), "success");
        closeAddModal();
        renderCalendar();
      } catch (err) {
        console.error("🔴 Hatırlatıcı kaydetme hatası:", err);
        showToast("✗ Kaydedilemedi", "error");
      } finally {
        btnSave.disabled = false;
        btnSave.textContent = "🔔 Kaydet";
      }
    }
    btnSave.addEventListener("click", saveReminder);

    // -------- Liste modal --------
    let rlFilter = "all";

    async function openListModal() {
      listModal.classList.remove("hidden");
      await loadReminderList();
    }
    function closeListModal() { listModal.classList.add("hidden"); }

    btnRlOpen.addEventListener("click", openListModal);
    btnCloseList.addEventListener("click", closeListModal);
    listModal.addEventListener("click", e => { if (e.target === listModal) closeListModal(); });

    // Filtre butonları
    document.querySelectorAll(".rl-filter").forEach(btn => {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".rl-filter").forEach(b => b.classList.remove("active"));
        this.classList.add("active");
        rlFilter = this.dataset.f;
        loadReminderList();
      });
    });

    async function loadReminderList() {
      listContent.innerHTML = "<div style='text-align:center;padding:30px;color:#aaa;'>Yükleniyor...</div>";
      try {
        let all = await window.api.reminderList();
        const today = new Date().toISOString().split("T")[0];

        // Sırala: önce yakın tarihli
        all.sort((a, b) => a.date.localeCompare(b.date));

        // Filtrele
        if (rlFilter === "pending")
          all = all.filter(r => r.date >= today);
        else if (rlFilter === "today")
          all = all.filter(r => r.date === today);
        else if (rlFilter === "done")
          all = all.filter(r => r.date < today);

        if (all.length === 0) {
          listContent.innerHTML = "<div style='display:flex;flex-direction:column;align-items:center;justify-content:center;height:180px;color:#bbb;'><div style='font-size:40px;margin-bottom:10px;'>🔔</div><div>Hatırlatıcı yok</div></div>";
          return;
        }

        listContent.innerHTML = "";
        all.forEach(r => {
          const isPast = r.date < today;
          const isToday = r.date === today;
          const card = document.createElement("div");

          card.style.cssText = [
            "display:flex",
            "align-items:flex-start",
            "gap:12px",
            "padding:13px 18px",
            "border-bottom:1px solid #f0e8ff",
            "transition:background 0.15s"
          ].join(";");

          // Sol renk şerit
          const strip = document.createElement("div");
          strip.style.cssText = "width:4px;border-radius:4px;align-self:stretch;background:" +
            (isToday ? "#7c4dff" : isPast ? "#bdbdbd" : "#ce93d8") + ";flex-shrink:0;";

          // İçerik
          const body = document.createElement("div");
          body.style.cssText = "flex:1;overflow:hidden;";

          const dateBadge = document.createElement("div");
          dateBadge.style.cssText = "font-size:11px;font-weight:700;margin-bottom:4px;color:" +
            (isToday ? "#7c4dff" : isPast ? "#999" : "#555") + ";";
          dateBadge.textContent = (isToday ? "📅 BUGÜN — " : isPast ? "✓ " : "⏳ ") + formatDate(r.date);

          const titleEl = document.createElement("div");
          titleEl.style.cssText = "font-weight:700;font-size:14px;color:" + (isPast ? "#999" : "#2d1b69") + ";margin-bottom:" + (r.note ? "4px" : "0") + ";";
          titleEl.textContent = "📌 " + r.title + (r.time ? ` (${r.time})` : "");

          body.appendChild(dateBadge);
          body.appendChild(titleEl);

          if (r.note) {
            const noteEl = document.createElement("div");
            noteEl.style.cssText = "font-size:12px;color:#777;white-space:pre-wrap;";
            noteEl.textContent = r.note;
            body.appendChild(noteEl);
          }

          // Sil butonu
          const delBtn = document.createElement("button");
          delBtn.textContent = "🗑️";
          delBtn.title = "Sil";
          delBtn.style.cssText = "background:none;border:none;cursor:pointer;font-size:16px;color:#e57373;padding:4px;border-radius:4px;flex-shrink:0;";
          delBtn.onmouseenter = () => { delBtn.style.background = "#ffebee"; };
          delBtn.onmouseleave = () => { delBtn.style.background = "none"; };
          delBtn.addEventListener("click", async () => {
            if (!(await showInlineConfirm('"' + r.title + '" hatırlatıcısı silinsin mi?'))) return;
            await window.api.reminderDelete(r.id);
            showToast("✓ Hatırlatıcı silindi", "success");
            renderCalendar();
            loadReminderList();
          });

          card.appendChild(strip);
          card.appendChild(body);
          card.appendChild(delBtn);
          card.onmouseenter = () => { card.style.background = "#f8f4ff"; };
          card.onmouseleave = () => { card.style.background = ""; };
          listContent.appendChild(card);
        });
      } catch (err) {
        console.error("🔴 Hatırlatıcı liste hatası:", err);
        listContent.innerHTML = "<div style='text-align:center;padding:30px;color:#e57373;'>Yüklenemedi</div>";
      }
    }

    // -------- Main'den gelen uyarı (fired) --------
    try {
      window.api.onRemindersFired((list) => {
        if (list && list.length > 0) {
          showToast("🔔 " + list.length + " hatırlatıcı tetiklendi!", "info", 4000);
        }
      });
    } catch (e) { }

  })(); // Hatırlatıcı modülü sonu

  // ==========================
  // YEDEKLEME MODÜLÜ
  // ==========================
  (function () {
    const modal = document.getElementById("backupModal");
    const btnOpen = document.getElementById("btnBackup");
    const btnClose = document.getElementById("btnCloseBackup");
    const btnNow = document.getElementById("btnBackupNow");
    const btnOpenDir = document.getElementById("btnBackupOpenDir");
    const bkList = document.getElementById("bkList");
    const bkLastInfo = document.getElementById("bkLastInfo");

    // Ayarlar elemanları
    const bkDir = document.getElementById("bkDir");
    const btnChooseDir = document.getElementById("btnBkChooseDir");
    const btnDetectCloud = document.getElementById("btnBkDetectCloud");
    const bkCloudList = document.getElementById("bkCloudList");
    const bkKeepCount = document.getElementById("bkKeepCount");
    const bkPeriodic = document.getElementById("bkPeriodic");
    const bkAutoClose = document.getElementById("bkAutoOnClose");
    const btnSaveSet = document.getElementById("btnBkSaveSettings");

    const tabBtns = document.querySelectorAll(".bk-tab");
    const tabList = document.getElementById("bkTabList");
    const tabSettings = document.getElementById("bkTabSettings");

    // -------- Sekme geçişi --------
    tabBtns.forEach(btn => {
      btn.addEventListener("click", function () {
        tabBtns.forEach(b => {
          b.classList.remove("active");
          b.style.color = "#777";
          b.style.borderBottomColor = "transparent";
          b.style.background = "none";
        });
        this.classList.add("active");
        this.style.color = "#2e7d32";
        this.style.borderBottomColor = "#2e7d32";
        this.style.background = "white";

        const t = this.dataset.tab;
        tabList.style.display = t === "list" ? "flex" : "none";
        tabSettings.style.display = t === "settings" ? "block" : "none";

        if (t === "list") loadBackupList();
        if (t === "settings") loadSettings();
      });
    });

    // -------- Modal aç/kapat --------
    function openModal() {
      modal.classList.remove("hidden");
      loadBackupList();
    }
    function closeModal() { modal.classList.add("hidden"); }

    btnOpen.addEventListener("click", openModal);
    btnClose.addEventListener("click", closeModal);
    modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });

    // -------- Şimdi Yedekle --------
    btnNow.addEventListener("click", async function () {
      btnNow.disabled = true;
      btnNow.textContent = "⏳ Yedekleniyor...";
      try {
        const res = await window.api.backupNow();
        if (res && res.success) {
          showToast(`✓ Yedek alındı: ${res.name} (${res.size})`, "success", 3500);
          loadBackupList();
        } else {
          showToast("✗ Yedekleme başarısız: " + (res && res.error || "Bilinmeyen hata"), "error");
        }
      } catch (err) {
        showToast("✗ Yedekleme hatası", "error");
      } finally {
        btnNow.disabled = false;
        btnNow.innerHTML = "💾 Şimdi Yedekle";
      }
    });

    // -------- Klasörü Aç --------
    btnOpenDir.addEventListener("click", () => window.api.backupOpenDir());

    // -------- Yedek Listesi --------
    async function loadBackupList() {
      bkList.innerHTML = "<div style='text-align:center;padding:30px;color:#aaa;'>Yükleniyor...</div>";
      try {
        const list = await window.api.backupList();

        // Son yedek bilgisi
        if (list.length > 0) {
          bkLastInfo.textContent = "Son yedek: " + list[0].date;
        } else {
          bkLastInfo.textContent = "Henüz yedek yok";
        }

        if (list.length === 0) {
          bkList.innerHTML = `
          <div style='display:flex;flex-direction:column;align-items:center;justify-content:center;height:180px;color:#bbb;'>
            <div style='font-size:42px;margin-bottom:10px;'>💾</div>
            <div style='font-size:14px;'>Henüz yedek bulunmuyor</div>
            <div style='font-size:12px;margin-top:6px;color:#ccc;'>İlk yedeği almak için "Şimdi Yedekle" butonuna tıklayın</div>
          </div>`;
          return;
        }

        bkList.innerHTML = "";

        // Tablo başlığı
        const header = document.createElement("div");
        header.style.cssText = "display:grid;grid-template-columns:1fr 110px 80px 100px;gap:0;padding:7px 16px;background:#e8f5e9;font-size:11px;font-weight:700;color:#2e7d32;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #c8e6c9;position:sticky;top:0;";
        header.innerHTML = "<div>Yedek Adı / Tarih</div><div style='text-align:center'>Boyut</div><div></div><div></div>";
        bkList.appendChild(header);

        list.forEach(item => {
          const row = document.createElement("div");
          row.style.cssText = "display:grid;grid-template-columns:1fr 110px 80px 100px;align-items:center;gap:0;padding:10px 16px;border-bottom:1px solid #f1f8e9;transition:background 0.15s;";

          // Ad + tarih
          const nameCol = document.createElement("div");
          const displayName = item.name.replace("yedek_", "").replace(/_/g, " ");
          nameCol.innerHTML = `
          <div style='font-weight:700;font-size:13px;color:#1b5e20;'>💾 ${displayName}</div>
          <div style='font-size:11px;color:#888;margin-top:2px;'>🗓️ ${item.date}</div>`;

          // Boyut
          const sizeCol = document.createElement("div");
          sizeCol.style.cssText = "text-align:center;";
          sizeCol.innerHTML = `<span style='background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;'>${item.size}</span>`;

          // Geri Yükle
          const restoreBtn = document.createElement("button");
          restoreBtn.textContent = "↩ Yükle";
          restoreBtn.title = "Bu yedeği geri yükle";
          restoreBtn.style.cssText = "padding:5px 10px;background:#e3f2fd;color:#1565c0;border:1px solid #90caf9;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;white-space:nowrap;";
          restoreBtn.addEventListener("click", () => restoreBackup(item.name));

          // Sil
          const deleteBtn = document.createElement("button");
          deleteBtn.textContent = "🗑️ Sil";
          deleteBtn.style.cssText = "padding:5px 10px;background:#ffebee;color:#c62828;border:1px solid #ef9a9a;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;white-space:nowrap;margin-left:6px;";
          deleteBtn.addEventListener("click", () => deleteBackup(item.name));

          const actCol = document.createElement("div");
          actCol.style.cssText = "display:flex;gap:0;justify-content:flex-end;";
          actCol.appendChild(restoreBtn);
          actCol.appendChild(deleteBtn);

          row.appendChild(nameCol);
          row.appendChild(sizeCol);
          row.appendChild(document.createElement("div")); // boş hücre
          row.appendChild(actCol);

          row.addEventListener("mouseenter", () => { row.style.background = "#f1f8e9"; });
          row.addEventListener("mouseleave", () => { row.style.background = ""; });

          bkList.appendChild(row);
        });
      } catch (err) {
        console.error("🔴 [RENDERER] Yedek listesi hatası:", err);
        bkList.innerHTML = "<div style='text-align:center;padding:30px;color:#e57373;'>Yüklenemedi</div>";
      }
    }

    // -------- Geri Yükle --------
    async function restoreBackup(name) {
      const displayName = name.replace("yedek_", "").replace(/_/g, " ");

      // Özel onay penceresi — confirm yerine güzel bir modal
      const confirmed = await showRestoreConfirm(displayName);
      if (!confirmed) return;

      showToast("⏳ Geri yükleniyor, lütfen bekleyin...", "info", 4000);

      try {
        const res = await window.api.backupRestore(name);
        if (res && res.success) {
          // Yeniden başlatma onayı
          const doRelaunch = await showRelaunchConfirm();
          if (doRelaunch) {
            await window.api.backupRelaunch(); // app.relaunch() + app.quit()
          } else {
            showToast("✓ Geri yüklendi. Değişikliklerin geçerli olması için programı yeniden başlatın.", "success", 6000);
            loadBackupList();
          }
        } else {
          showToast("✗ Geri yükleme başarısız: " + (res && res.error || ""), "error");
        }
      } catch (err) {
        showToast("✗ Geri yükleme hatası", "error");
      }
    }

    // Geri yükleme onay dialog
    function showRestoreConfirm(displayName) {
      return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:99999;";

        const box = document.createElement("div");
        box.style.cssText = "background:white;border-radius:12px;width:400px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.25);";
        box.innerHTML = `
        <div style="background:linear-gradient(135deg,#e65100,#f57c00);color:white;padding:16px 20px;display:flex;align-items:center;gap:10px;">
          <span style="font-size:24px;">⚠️</span>
          <div>
            <div style="font-weight:700;font-size:15px;">Yedeği Geri Yükle</div>
            <div style="font-size:12px;opacity:0.9;margin-top:2px;">Bu işlem geri alınamaz</div>
          </div>
        </div>
        <div style="padding:18px 20px;">
          <div style="font-size:13px;color:#333;margin-bottom:8px;"><b>${displayName}</b> yedeği geri yüklensin mi?</div>
          <div style="font-size:12px;color:#888;background:#fff8e1;padding:10px 12px;border-radius:6px;border-left:3px solid #ffb300;">
            💡 Mevcut verileriniz otomatik olarak güvenlik yedeğine alınacak. Geri yükleme sonrası program yeniden başlatılacak.
          </div>
        </div>
        <div style="display:flex;gap:0;border-top:1px solid #eee;">
          <button id="rcCancel" style="flex:1;padding:12px;background:#f5f5f5;color:#555;border:none;cursor:pointer;font-size:14px;font-weight:600;">İptal</button>
          <button id="rcConfirm" style="flex:1;padding:12px;background:linear-gradient(135deg,#e65100,#f57c00);color:white;border:none;cursor:pointer;font-size:14px;font-weight:700;">↩ Geri Yükle</button>
        </div>`;

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        box.querySelector("#rcCancel").onclick = () => { overlay.remove(); resolve(false); };
        box.querySelector("#rcConfirm").onclick = () => { overlay.remove(); resolve(true); };
        overlay.onclick = e => { if (e.target === overlay) { overlay.remove(); resolve(false); } };
      });
    }

    // Yeniden başlatma onay dialog
    function showRelaunchConfirm() {
      return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;z-index:99999;";

        const box = document.createElement("div");
        box.style.cssText = "background:white;border-radius:12px;width:380px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.25);";
        box.innerHTML = `
        <div style="background:linear-gradient(135deg,#1b5e20,#2e7d32);color:white;padding:16px 20px;display:flex;align-items:center;gap:10px;">
          <span style="font-size:24px;">✅</span>
          <div style="font-weight:700;font-size:15px;">Geri Yükleme Tamamlandı!</div>
        </div>
        <div style="padding:18px 20px;font-size:13px;color:#333;">
          Değişikliklerin geçerli olması için program yeniden başlatılmalı.
          <br><br>
          <b>Şimdi yeniden başlatılsın mı?</b>
        </div>
        <div style="display:flex;gap:0;border-top:1px solid #eee;">
          <button id="rlLater" style="flex:1;padding:12px;background:#f5f5f5;color:#555;border:none;cursor:pointer;font-size:13px;font-weight:600;">Daha Sonra</button>
          <button id="rlNow" style="flex:1;padding:12px;background:linear-gradient(135deg,#1b5e20,#2e7d32);color:white;border:none;cursor:pointer;font-size:14px;font-weight:700;">🔄 Şimdi Başlat</button>
        </div>`;

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        box.querySelector("#rlLater").onclick = () => { overlay.remove(); resolve(false); };
        box.querySelector("#rlNow").onclick = () => { overlay.remove(); resolve(true); };
      });
    }

    // -------- Yedek Sil --------
    async function deleteBackup(name) {
      const displayName = name.replace("yedek_", "").replace(/_/g, " ");
      if (!(await showInlineConfirm(`"${displayName}" yedeği kalıcı olarak silinsin mi?`))) return;

      const ok = await window.api.backupDelete(name);
      if (ok) {
        showToast("✓ Yedek silindi", "success");
        loadBackupList();
      } else {
        showToast("✗ Silme başarısız", "error");
      }
    }

    // -------- Ayarları yükle --------
    async function loadSettings() {
      try {
        const s = await window.api.backupGetSettings();
        bkDir.value = s.backupDir || "";
        bkKeepCount.value = String(s.keepCount || 7);
        bkPeriodic.value = s.periodic || "weekly";
        bkAutoClose.checked = s.autoOnClose !== false;

        // Bulut listesini sıfırla (her açılışta temiz başlasın)
        bkCloudList.style.display = "none";
        bkCloudList.innerHTML = "";
      } catch (err) {
        console.error("🔴 [RENDERER] Ayar yükleme hatası:", err);
      }
    }

    // -------- Bulut klasörlerini tespit et --------
    btnDetectCloud.addEventListener("click", async function () {
      this.disabled = true;
      this.textContent = "⏳ Tespit ediliyor...";
      try {
        const clouds = await window.api.backupDetectCloud();
        bkCloudList.innerHTML = "";

        if (!clouds || clouds.length === 0) {
          bkCloudList.style.display = "block";
          bkCloudList.innerHTML = `
          <div style="padding:10px 12px;background:#fff8e1;border:1px solid #ffe082;border-radius:8px;font-size:12px;color:#795548;">
            ⚠️ Bilgisayarınızda OneDrive, Google Drive veya Dropbox tespit edilemedi.<br>
            <span style="color:#aaa;">Kurulu değilse veya farklı konumdaysa "📂 Seç" ile manuel belirleyebilirsiniz.</span>
          </div>`;
        } else {
          bkCloudList.style.display = "block";
          const label = document.createElement("div");
          label.style.cssText = "font-size:12px;font-weight:700;color:#1565c0;margin-bottom:6px;";
          label.textContent = "✓ " + clouds.length + " bulut klasörü bulundu — seçmek için tıklayın:";
          bkCloudList.appendChild(label);

          clouds.forEach(c => {
            const subDir = c.path + (c.path.endsWith("\\") || c.path.endsWith("/") ? "" :
              (process.platform === "win32" ? "\\" : "/")) + "BelgeYedekleri";

            const btn = document.createElement("button");
            btn.style.cssText = [
              "width:100%",
              "padding:9px 12px",
              "margin-bottom:5px",
              "background:white",
              "border:1.5px solid #90caf9",
              "border-radius:8px",
              "cursor:pointer",
              "display:flex",
              "align-items:center",
              "gap:10px",
              "font-size:13px",
              "text-align:left",
              "transition:background 0.15s"
            ].join(";");

            btn.innerHTML = `
            <span style="font-size:20px;">${c.icon}</span>
            <div style="flex:1;overflow:hidden;">
              <div style="font-weight:700;color:#1565c0;">${c.name}</div>
              <div style="font-size:11px;color:#888;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${subDir}</div>
            </div>
            <span style="font-size:11px;font-weight:700;color:#2e7d32;background:#e8f5e9;padding:2px 8px;border-radius:8px;white-space:nowrap;">Seç ▶</span>`;

            btn.onmouseenter = () => { btn.style.background = "#e3f2fd"; btn.style.borderColor = "#1565c0"; };
            btn.onmouseleave = () => { btn.style.background = "white"; btn.style.borderColor = "#90caf9"; };

            btn.addEventListener("click", () => {
              bkDir.value = subDir;
              // Aktif seçimi vurgula
              bkCloudList.querySelectorAll("button").forEach(b => {
                b.style.background = "white";
                b.style.borderColor = "#90caf9";
                b.querySelector("span:last-child").textContent = "Seç ▶";
                b.querySelector("span:last-child").style.color = "#2e7d32";
                b.querySelector("span:last-child").style.background = "#e8f5e9";
              });
              btn.style.background = "#e8f5e9";
              btn.style.borderColor = "#2e7d32";
              const badge = btn.querySelector("span:last-child");
              badge.textContent = "✓ Seçildi";
              badge.style.color = "white";
              badge.style.background = "#2e7d32";
              showToast("☁️ " + c.name + " seçildi — ayarları kaydetmeyi unutmayın", "info", 3000);
            });

            bkCloudList.appendChild(btn);
          });
        }
      } catch (err) {
        console.error("🔴 Bulut tespit hatası:", err);
        showToast("✗ Tespit başarısız", "error");
      } finally {
        this.disabled = false;
        this.innerHTML = "☁️ Bulut Klasörlerini Tespit Et";
      }
    });

    // -------- Klasör seç --------
    btnChooseDir.addEventListener("click", async () => {
      const chosen = await window.api.backupChooseDir();
      if (chosen) {
        bkDir.value = chosen;
        // Bulut seçimlerinin vurgusunu temizle
        if (bkCloudList) {
          bkCloudList.querySelectorAll("button").forEach(b => {
            b.style.background = "white";
            b.style.borderColor = "#90caf9";
            const badge = b.querySelector("span:last-child");
            if (badge) { badge.textContent = "Seç ▶"; badge.style.color = "#2e7d32"; badge.style.background = "#e8f5e9"; }
          });
        }
      }
    });

    // -------- Ayarları kaydet --------
    btnSaveSet.addEventListener("click", async function () {
      this.disabled = true;
      this.textContent = "Kaydediliyor...";
      try {
        const current = await window.api.backupGetSettings();
        await window.api.backupSaveSettings({
          ...current,
          backupDir: bkDir.value,
          keepCount: parseInt(bkKeepCount.value, 10),
          periodic: bkPeriodic.value,
          autoOnClose: bkAutoClose.checked
        });
        showToast("✓ Ayarlar kaydedildi", "success");
      } catch (err) {
        showToast("✗ Kaydetme başarısız", "error");
      } finally {
        this.disabled = false;
        this.textContent = "✓ Ayarları Kaydet";
      }
    });

    // -------- Otomatik yedek bildirimi (periyodik) --------
    try {
      window.api.onBackupAutoDone((result) => {
        if (result && result.success) {
          showToast(`💾 Periyodik yedek alındı (${result.size})`, "info", 3000);
        }
      });
    } catch (e) { }

  })(); // Yedekleme modülü sonu

  // ==========================
  // GLOBAL DOSYA ARAMA
  // ==========================
  (function () {
    const modal = document.getElementById("globalSearchModal");
    const btnOpen = document.getElementById("btnGlobalSearch");
    const btnClose = document.getElementById("btnCloseSearch");
    const qInput = document.getElementById("gsQuery");
    const gsTagInput = document.getElementById("gsTagQuery");
    const dateFrom = document.getElementById("gsDateFrom");
    const dateTo = document.getElementById("gsDateTo");
    const searchBtn = document.getElementById("gsSearchBtn");
    const clearBtn = document.getElementById("gsClearBtn");
    const resultList = document.getElementById("gsResultList");
    const emptyMsg = document.getElementById("gsEmpty");
    const resultInfo = document.getElementById("gsResultInfo");
    const actionBar = document.getElementById("gsActionBar");
    const selCount = document.getElementById("gsSelectedCount");
    const selectAllBtn = document.getElementById("gsSelectAll");
    const deselectBtn = document.getElementById("gsDeselectAll");
    const deleteBtn = document.getElementById("gsDeleteSelected");
    const pager = document.getElementById("gsPager");
    const prevBtn = document.getElementById("gsPrevPage");
    const nextBtn = document.getElementById("gsNextPage");
    const pageInfo = document.getElementById("gsPageInfo");

    // ── SEKME YÖNETİMİ ──
    const tabName = document.getElementById("gsTabName");
    const tabContent = document.getElementById("gsTabContent");
    const panelName = document.getElementById("gsPanelName");
    const panelContent = document.getElementById("gsPanelContent");

    function switchTab(tab) {
      if (tab === "name") {
        tabName.classList.add("gs-tab-active");
        tabContent.classList.remove("gs-tab-active");
        tabName.style.background = "white";
        tabName.style.color = "#1a237e";
        tabName.style.borderBottom = "3px solid #3949ab";
        tabContent.style.background = "transparent";
        tabContent.style.color = "#555";
        tabContent.style.borderBottom = "3px solid transparent";
        panelName.style.display = "flex";
        panelContent.style.display = "none";
      } else {
        tabContent.classList.add("gs-tab-active");
        tabName.classList.remove("gs-tab-active");
        tabContent.style.background = "white";
        tabContent.style.color = "#1565c0";
        tabContent.style.borderBottom = "3px solid #1565c0";
        tabName.style.background = "transparent";
        tabName.style.color = "#555";
        tabName.style.borderBottom = "3px solid transparent";
        panelContent.style.display = "flex";
        panelName.style.display = "none";
        // İçerik arama açılınca input'a odaklan
        setTimeout(() => { const fi = document.getElementById("ftsQuery"); if (fi) fi.focus(); }, 80);
      }
    }

    tabName.addEventListener("click", () => switchTab("name"));
    tabContent.addEventListener("click", () => switchTab("content"));

    const PAGE_SIZE = 30;
    let gsPage = 0;
    let gsTotal = 0;
    let gsSelected = new Set(); // "date::file" anahtarı
    let lastResults = [];

    // -------- Modalı aç/kapat --------
    function openModal() {
      modal.classList.remove("hidden");
      qInput.focus();
    }
    function closeModal() {
      modal.classList.add("hidden");
      // Modal kapanınca focus'u pencereye iade et
      setTimeout(() => { try { window.focus(); } catch (e) { } }, 60);
    }
    btnOpen.addEventListener("click", openModal);
    btnClose.addEventListener("click", closeModal);
    modal.addEventListener("click", function (e) {
      if (e.target === modal) closeModal();
    });

    // -------- Temizle --------
    clearBtn.addEventListener("click", function () {
      qInput.value = "";
      if (gsTagInput) gsTagInput.value = "";
      dateFrom.value = "";
      dateTo.value = "";
      gsPage = 0;
      gsSelected.clear();
      renderEmpty();
    });

    // ---- Etiket inputu — otomatik # prefix + dropdown autocomplete ----
    if (gsTagInput) {
      // Dropdown container oluştur
      const tagDropdown = document.createElement("div");
      tagDropdown.style.cssText = [
        "position:absolute", "top:calc(100% + 4px)", "left:0", "right:0",
        "background:#fff", "border:1.5px solid #ce93d8", "border-radius:8px",
        "box-shadow:0 4px 16px rgba(0,0,0,0.12)", "z-index:9999",
        "max-height:200px", "overflow-y:auto", "display:none"
      ].join(";");
      gsTagInput.parentElement.style.position = "relative";
      gsTagInput.parentElement.appendChild(tagDropdown);

      let allTags = [];

      // Etiketleri yükle (modal açılınca)
      async function loadAllTags() {
        try { allTags = await window.api.getAllTags() || []; } catch (e) { allTags = []; }
      }
      loadAllTags();

      function renderTagDropdown(filterText) {
        const q = filterText.replace(/^#+/, "").toLowerCase().trim();
        const filtered = q
          ? allTags.filter(t => t.toLowerCase().includes(q))
          : allTags;

        tagDropdown.innerHTML = "";
        if (!filtered.length) { tagDropdown.style.display = "none"; return; }

        filtered.forEach(tag => {
          const item = document.createElement("div");
          item.style.cssText = "padding:8px 14px;cursor:pointer;font-size:13px;color:#6a1b9a;display:flex;align-items:center;gap:6px;";
          item.innerHTML = `<span style="color:#ce93d8;font-weight:700;">#</span><span>${tag}</span>`;
          item.addEventListener("mouseenter", () => item.style.background = "#f3e5f5");
          item.addEventListener("mouseleave", () => item.style.background = "");
          item.addEventListener("mousedown", (e) => {
            e.preventDefault(); // blur tetiklenmesin
            gsTagInput.value = "#" + tag;
            tagDropdown.style.display = "none";
            gsPage = 0; gsSelected.clear(); doSearch();
          });
          tagDropdown.appendChild(item);
        });
        tagDropdown.style.display = "block";
      }

      gsTagInput.addEventListener("focus", function () {
        if (!this.value) this.value = "#";
        loadAllTags().then(() => renderTagDropdown(this.value));
      });
      gsTagInput.addEventListener("blur", function () {
        setTimeout(() => { tagDropdown.style.display = "none"; }, 150);
        if (this.value === "#") this.value = "";
      });
      gsTagInput.addEventListener("input", function () {
        if (this.value && !this.value.startsWith("#")) this.value = "#" + this.value;
        renderTagDropdown(this.value);
      });
      gsTagInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { tagDropdown.style.display = "none"; gsPage = 0; gsSelected.clear(); doSearch(); }
        if (e.key === "Escape") { tagDropdown.style.display = "none"; }
      });
    }

    function renderEmpty() {
      resultList.innerHTML = "";
      resultList.appendChild(emptyMsg);
      emptyMsg.style.display = "flex";
      resultInfo.style.display = "none";
      actionBar.style.display = "none";
      pager.style.display = "none";
      lastResults = [];
    }

    // -------- Arama tetikle --------
    searchBtn.addEventListener("click", function () { gsPage = 0; gsSelected.clear(); doSearch(); });
    qInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { gsPage = 0; gsSelected.clear(); doSearch(); }
    });

    async function doSearch() {
      searchBtn.disabled = true;
      searchBtn.textContent = "⏳ Aranıyor...";
      resultList.innerHTML = "<div style='text-align:center;padding:40px;color:#888;'>Aranıyor...</div>";
      emptyMsg.style.display = "none";

      const nameVal = qInput.value.trim();
      const tagVal = gsTagInput ? gsTagInput.value.replace(/^#+/, "").trim() : "";

      try {
        const res = await window.api.searchFiles({
          nameQuery: nameVal,
          tagQuery: tagVal,
          dateFrom: dateFrom.value,
          dateTo: dateTo.value,
          page: gsPage,
          pageSize: PAGE_SIZE
        });

        gsTotal = res.total;
        lastResults = res.results;
        renderResults(res.results);
        renderPager();

        resultInfo.style.display = "block";
        if (gsTotal === 0) {
          resultInfo.textContent = "Sonuç bulunamadı.";
        } else {
          const start = gsPage * PAGE_SIZE + 1;
          const end = Math.min((gsPage + 1) * PAGE_SIZE, gsTotal);
          resultInfo.textContent = `Toplam ${gsTotal} dosya bulundu — ${start}–${end} arası gösteriliyor`;
        }
      } catch (err) {
        console.error("🔴 [RENDERER] Arama hatası:", err);
        showToast("✗ Arama başarısız", "error");
      } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = "Ara";
        // Arama tamamlanınca alanları temizle
        qInput.value = "";
        if (gsTagInput) gsTagInput.value = "";
      }
    }

    // -------- Sonuçları çiz --------
    function renderResults(results) {
      resultList.innerHTML = "";
      emptyMsg.style.display = "none";

      if (!results || results.length === 0) {
        const no = document.createElement("div");
        no.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;height:180px;color:#aaa;";
        no.innerHTML = "<div style='font-size:40px;margin-bottom:10px;'>🔍</div><div style='font-size:14px;'>Eşleşen dosya bulunamadı</div>";
        resultList.appendChild(no);
        actionBar.style.display = "none";
        return;
      }

      actionBar.style.display = "flex";
      updateSelCount();

      // Tablo başlığı
      const header = document.createElement("div");
      header.style.cssText = [
        "display:grid",
        "grid-template-columns:36px 1fr 70px 110px 70px",
        "gap:0",
        "padding:8px 16px",
        "background:#e8eaf6",
        "border-bottom:1px solid #c5cae9",
        "font-size:11px",
        "font-weight:700",
        "color:#3949ab",
        "text-transform:uppercase",
        "letter-spacing:0.5px",
        "position:sticky",
        "top:0",
        "z-index:10"
      ].join(";");
      header.innerHTML = [
        "<div></div>",
        "<div>Dosya Adı / Tarih</div>",
        "<div style='text-align:center'>Tür</div>",
        "<div style='text-align:center'>Etiketler</div>",
        "<div style='text-align:right'>İşlem</div>"
      ].join("");
      resultList.appendChild(header);

      const icons = { txt: "📝", doc: "📄", docx: "📄", xls: "📊", xlsx: "📊", pdf: "📕", png: "🖼️", jpg: "🖼️", jpeg: "🖼️" };

      results.forEach(function (item) {
        const key = item.date + "::" + item.file;
        const row = document.createElement("div");
        const isSel = gsSelected.has(key);
        const ext = item.ext || "—";
        const icon = icons[ext] || "📎";

        row.dataset.key = key;
        row.style.cssText = [
          "display:grid",
          "grid-template-columns:36px 1fr 70px 110px 70px",
          "align-items:center",
          "gap:0",
          "padding:9px 16px",
          "border-bottom:1px solid #f0f0f0",
          "cursor:pointer",
          "transition:background 0.15s",
          "background:" + (isSel ? "#e3f2fd" : "white")
        ].join(";");

        // Checkbox
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = isSel;
        cb.style.cssText = "width:16px;height:16px;cursor:pointer;accent-color:#3949ab;";
        cb.addEventListener("change", function () {
          if (cb.checked) gsSelected.add(key);
          else gsSelected.delete(key);
          row.style.background = cb.checked ? "#e3f2fd" : "white";
          updateSelCount();
        });

        // Dosya adı + tarih
        const nameCol = document.createElement("div");
        nameCol.style.cssText = "overflow:hidden;";
        nameCol.innerHTML = [
          "<div style='font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' title='" + item.file + "'>" + icon + " " + item.file + "</div>",
          "<div style='font-size:11px;color:#888;margin-top:2px;'>" + (item.source === "folder" || item.folder ? ("📁 " + (item.folder || "Ana Klasör")) : ("📅 " + item.date)) + "</div>"
        ].join("");

        // Tür
        const extCol = document.createElement("div");
        extCol.style.cssText = "text-align:center;";
        extCol.innerHTML = "<span style='background:#e8eaf6;color:#3949ab;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;'>" + ext.toUpperCase() + "</span>";

        // Etiketler
        const tagCol = document.createElement("div");
        tagCol.style.cssText = "text-align:center;display:flex;flex-wrap:wrap;gap:3px;justify-content:center;";
        if (item.tags && item.tags.length > 0) {
          item.tags.slice(0, 2).forEach(function (t) {
            const s = document.createElement("span");
            s.textContent = t;
            s.style.cssText = "background:#e3f2fd;color:#1976d2;padding:1px 6px;border-radius:8px;font-size:10px;font-weight:600;white-space:nowrap;";
            tagCol.appendChild(s);
          });
          if (item.tags.length > 2) {
            const more = document.createElement("span");
            more.textContent = "+" + (item.tags.length - 2);
            more.style.cssText = "color:#999;font-size:10px;";
            tagCol.appendChild(more);
          }
        } else {
          tagCol.innerHTML = "<span style='color:#ccc;font-size:11px;'>—</span>";
        }

        // Aç butonu
        const actCol = document.createElement("div");
        actCol.style.cssText = "text-align:right;";
        const openBtn = document.createElement("button");
        openBtn.textContent = "📂 Aç";
        openBtn.style.cssText = "padding:5px 10px;background:#e8f5e9;color:#2e7d32;border:1px solid #a5d6a7;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;";
        openBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          if (item.source === "folder" || item.folder) {
            // item.folder = "Yeni/dosya.pdf" (tam göreli yol), item.file sadece dosya adı
            // Eğer folder zaten file ile bitiyorsa direkt kullan, bitirmiyorsa birleştir
            const relPath = item.folder
              ? (item.folder.endsWith(item.file) ? item.folder : item.folder + "/" + item.file)
              : item.file;
            window.api.openFolderFile(relPath);
          } else {
            window.api.openFile(item.date, item.file);
          }
        });
        actCol.appendChild(openBtn);

        // Satıra tıklama = checkbox toggle
        row.addEventListener("click", function (e) {
          if (e.target === cb || e.target === openBtn) return;
          cb.checked = !cb.checked;
          cb.dispatchEvent(new Event("change"));
        });
        row.addEventListener("mouseenter", function () {
          if (!gsSelected.has(key)) row.style.background = "#f5f5f5";
        });
        row.addEventListener("mouseleave", function () {
          row.style.background = gsSelected.has(key) ? "#e3f2fd" : "white";
        });

        row.appendChild(cb);
        row.appendChild(nameCol);
        row.appendChild(extCol);
        row.appendChild(tagCol);
        row.appendChild(actCol);
        resultList.appendChild(row);
      });
    }

    // -------- Seçim sayacı --------
    function updateSelCount() {
      const n = gsSelected.size;
      selCount.textContent = n === 0 ? "0 dosya seçili" : n + " dosya seçili";
      deleteBtn.style.opacity = n > 0 ? "1" : "0.4";
    }

    // -------- Hepsini seç / temizle --------
    selectAllBtn.addEventListener("click", function () {
      lastResults.forEach(function (item) { gsSelected.add(item.date + "::" + item.file); });
      resultList.querySelectorAll("input[type=checkbox]").forEach(function (cb) {
        cb.checked = true;
        const row = cb.closest("div[data-key]");
        if (row) row.style.background = "#e3f2fd";
      });
      updateSelCount();
    });

    deselectBtn.addEventListener("click", function () {
      gsSelected.clear();
      resultList.querySelectorAll("input[type=checkbox]").forEach(function (cb) {
        cb.checked = false;
        const row = cb.closest("div[data-key]");
        if (row) row.style.background = "white";
      });
      updateSelCount();
    });

    // -------- Seçilenleri sil --------
    deleteBtn.addEventListener("click", async function () {
      if (gsSelected.size === 0) { showToast("⚠️ Seçili dosya yok", "warning"); return; }
      if (!(await showInlineConfirm(gsSelected.size + " dosya kalıcı olarak silinsin mi?"))) return;

      deleteBtn.disabled = true;
      deleteBtn.textContent = "Siliniyor...";

      const items = Array.from(gsSelected).map(function (key) {
        const parts = key.split("::");
        return { date: parts[0], file: parts[1] };
      });

      try {
        const res = await window.api.deleteFilesMulti(items);
        showToast("✓ " + res.deleted + " dosya silindi", "success");
        gsSelected.clear();
        gsPage = 0;
        doSearch();
        load(); // Ana listeyi de yenile
      } catch (err) {
        console.error("🔴 [RENDERER] Silme hatası:", err);
        showToast("✗ Silme işlemi başarısız", "error");
      } finally {
        deleteBtn.disabled = false;
        deleteBtn.textContent = "🗑️ Seçilenleri Sil";
      }
    });

    // -------- Sayfalama --------
    function renderPager() {
      const totalPages = Math.ceil(gsTotal / PAGE_SIZE);
      if (totalPages <= 1) { pager.style.display = "none"; return; }
      pager.style.display = "flex";
      pageInfo.textContent = "Sayfa " + (gsPage + 1) + " / " + totalPages;
      prevBtn.disabled = gsPage === 0;
      nextBtn.disabled = gsPage >= totalPages - 1;
      prevBtn.style.opacity = prevBtn.disabled ? "0.4" : "1";
      nextBtn.style.opacity = nextBtn.disabled ? "0.4" : "1";
    }

    prevBtn.addEventListener("click", function () { if (gsPage > 0) { gsPage--; doSearch(); } });
    nextBtn.addEventListener("click", function () { if ((gsPage + 1) * PAGE_SIZE < gsTotal) { gsPage++; doSearch(); } });

    // =====================================================================
    // FULL-TEXT SEARCH (İÇERİK ARAMA) — Sekme 2
    // =====================================================================
    (function initFTS() {
      const ftsQueryEl = document.getElementById("ftsQuery");
      const ftsSearchBtn = document.getElementById("ftsSearchBtn");
      const ftsClearBtn = document.getElementById("ftsClearBtn");
      const ftsScopeEl = document.getElementById("ftsScope");
      const ftsDateFrom = document.getElementById("ftsDateFrom");
      const ftsDateTo = document.getElementById("ftsDateTo");
      const ftsResultInfo = document.getElementById("ftsResultInfo");
      const ftsResultList = document.getElementById("ftsResultList");
      const ftsEmpty = document.getElementById("ftsEmpty");
      const ftsPager = document.getElementById("ftsPager");
      const ftsPrevBtn = document.getElementById("ftsPrevPage");
      const ftsNextBtn = document.getElementById("ftsNextPage");
      const ftsPageInfo = document.getElementById("ftsPageInfo");

      const FTS_PAGE_SIZE = 20;
      let ftsPage = 0;
      let ftsTotal = 0;

      function ftsRenderEmpty(msg) {
        ftsResultList.innerHTML = "";
        ftsEmpty.style.display = "flex";
        ftsEmpty.querySelector("div:last-child").textContent = msg || "Belge içeriğinde arama yapmak için yukarıya yazın";
        ftsResultList.appendChild(ftsEmpty);
        ftsResultInfo.style.display = "none";
        ftsPager.style.display = "none";
      }

      async function doFTS() {
        const q = ftsQueryEl.value.trim();
        if (q.length < 2) { ftsRenderEmpty("En az 2 karakter giriniz"); return; }

        ftsSearchBtn.disabled = true;
        ftsSearchBtn.textContent = "⏳ Aranıyor...";
        ftsResultList.innerHTML = "<div style='display:flex;flex-direction:column;align-items:center;justify-content:center;height:180px;color:#888;gap:12px;'><div style='font-size:32px;'>⏳</div><div style='font-size:14px;'>Belgeler taranıyor, lütfen bekleyin...</div></div>";
        ftsResultInfo.style.display = "none";
        ftsPager.style.display = "none";

        try {
          const res = await window.api.fullTextSearch({
            query: q,
            dateFrom: ftsDateFrom ? ftsDateFrom.value : "",
            dateTo: ftsDateTo ? ftsDateTo.value : "",
            scope: ftsScopeEl ? ftsScopeEl.value : "both",
            page: ftsPage,
            pageSize: FTS_PAGE_SIZE
          });

          ftsTotal = res.total;
          ftsRenderResults(res.results, q);
          ftsRenderPager();

          ftsResultInfo.style.display = "block";
          if (ftsTotal === 0) {
            ftsResultInfo.textContent = `"${q}" için hiçbir belgede eşleşme bulunamadı.`;
          } else {
            const start = ftsPage * FTS_PAGE_SIZE + 1;
            const end = Math.min((ftsPage + 1) * FTS_PAGE_SIZE, ftsTotal);
            ftsResultInfo.textContent = `Toplam ${ftsTotal} belgede eşleşme bulundu — ${start}–${end} arası gösteriliyor`;
          }
        } catch (err) {
          console.error("🔴 [FTS-RENDERER] Hata:", err);
          ftsRenderEmpty("Arama sırasında hata oluştu");
          showToast("✗ İçerik araması başarısız", "error");
        } finally {
          ftsSearchBtn.disabled = false;
          ftsSearchBtn.textContent = "🔍 Ara";
        }
      }

      // Snippet metninde ||MARK_START||...||MARK_END|| → <mark> dönüştür
      function renderSnippet(raw) {
        if (!raw) return '<span style="color:#bbb;font-style:italic;">Önizleme mevcut değil</span>';
        // XSS koruması: önce HTML escape et, sonra mark ekle
        const escaped = raw
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return escaped
          .replace(/\|\|MARK_START\|\|/g, '<mark class="fts-mark">')
          .replace(/\|\|MARK_END\|\|/g, '</mark>');
      }

      function ftsRenderResults(results, q) {
        ftsResultList.innerHTML = "";
        if (!results || results.length === 0) {
          ftsRenderEmpty(`"${q}" için hiçbir belgede eşleşme bulunamadı`);
          return;
        }

        const icons = { txt: "📝", doc: "📄", docx: "📄", odt: "📄", xls: "📊", xlsx: "📊", pdf: "📕", png: "🖼️", jpg: "🖼️", jpeg: "🖼️", md: "📝", csv: "📊", html: "🌐", json: "⚙️", xml: "⚙️" };

        results.forEach(function (item) {
          const ext = item.ext || "—";
          const icon = icons[ext] || "📎";

          const card = document.createElement("div");
          card.className = "fts-card";

          // Konum bilgisi
          let locationHtml = "";
          if (item.type === "day") {
            locationHtml = `<div class="fts-card-location">📅 Günlük Dosya &nbsp;›&nbsp; <b>${item.date}</b></div>`;
          } else {
            const loc = item.location || "Ana Klasör";
            locationHtml = `<div class="fts-card-location">📁 Klasör &nbsp;›&nbsp; <b>${loc}</b></div>`;
          }

          const matchLabel = item.matchCount > 1 ? `${item.matchCount} eşleşme` : "1 eşleşme";

          card.innerHTML = `
          <div class="fts-card-header">
            <span style="font-size:20px;">${icon}</span>
            <span class="fts-card-title" title="${item.file}">${item.file}</span>
            <span class="fts-card-badge">${ext.toUpperCase()}</span>
            <span class="fts-card-match">✓ ${matchLabel}</span>
          </div>
          ${locationHtml}
          <div class="fts-card-snippet">${renderSnippet(item.snippet)}</div>
          <div class="fts-card-actions"></div>
        `;

          // Butonlar
          const actionsEl = card.querySelector(".fts-card-actions");

          const openBtn = document.createElement("button");
          openBtn.className = "fts-btn-open";
          openBtn.textContent = "📂 Aç";
          openBtn.title = "Dosyayı uygulamayla aç";
          openBtn.addEventListener("click", function () {
            if (item.type === "day") {
              window.api.openFile(item.date, item.file);
            } else {
              window.api.openFolderFile(item.relPath || item.file);
            }
          });
          actionsEl.appendChild(openBtn);

          // Önizle butonu
          const prevBtn2 = document.createElement("button");
          prevBtn2.className = "fts-btn-preview";
          prevBtn2.textContent = "👁️ Önizle";
          prevBtn2.title = "Dosya içeriğini önizle";
          prevBtn2.addEventListener("click", function () {
            openFtsPreview(item, ftsQueryEl ? ftsQueryEl.value.trim() : "");
          });
          actionsEl.appendChild(prevBtn2);

          // Günlük dosya ise → ilgili güne git
          if (item.type === "day" && item.date) {
            const goBtn = document.createElement("button");
            goBtn.className = "fts-btn-preview";
            goBtn.textContent = "📅 Güne Git";
            goBtn.title = "Bu dosyanın bulunduğu günü aç";
            goBtn.addEventListener("click", function () {
              // Ana takvimde o günü seç (varsa)
              if (window._goToDate) {
                window._goToDate(item.date);
                closeModal();
              } else {
                // Fallback: openFile zaten işe yarar
                window.api.openFile(item.date, item.file);
              }
            });
            actionsEl.appendChild(goBtn);
          }

          ftsResultList.appendChild(card);
        });
      }

      function ftsRenderPager() {
        const totalPages = Math.ceil(ftsTotal / FTS_PAGE_SIZE);
        if (totalPages <= 1) { ftsPager.style.display = "none"; return; }
        ftsPager.style.display = "flex";
        ftsPageInfo.textContent = `Sayfa ${ftsPage + 1} / ${totalPages}`;
        ftsPrevBtn.disabled = ftsPage === 0;
        ftsNextBtn.disabled = ftsPage >= totalPages - 1;
        ftsPrevBtn.style.opacity = ftsPrevBtn.disabled ? "0.4" : "1";
        ftsNextBtn.style.opacity = ftsNextBtn.disabled ? "0.4" : "1";
      }

      // ── Dosya Önizleme ─────────────────────────────────────────────────────
      // openFtsPreview: Seçilen FTS sonuç kartı için önizleme modalı açar
      function openFtsPreview(item, searchQuery) {
        // Varsa eski modalı kaldır
        const oldModal = document.getElementById("__ftsPreviewModal");
        if (oldModal) oldModal.remove();

        // Overlay
        const overlay = document.createElement("div");
        overlay.id = "__ftsPreviewModal";
        overlay.style.cssText = [
          "position:fixed", "inset:0", "z-index:9999",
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
        const icons2 = { txt: "📝", doc: "📄", docx: "📄", odt: "📄", dot: "📄", xls: "📊", xlsx: "📊", pdf: "📕", png: "🖼️", jpg: "🖼️", jpeg: "🖼️", md: "📝", csv: "📊", html: "🌐", json: "⚙️" };
        const ext2 = item.ext || "";
        const icon2 = icons2[ext2] || "📎";
        titleBar.innerHTML = `
        <span style="font-size:20px;">${icon2}</span>
        <span style="font-weight:700;font-size:14px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.file}</span>
        <span style="font-size:11px;opacity:0.75;background:rgba(255,255,255,0.15);padding:2px 8px;border-radius:8px;">${ext2.toUpperCase()}</span>
        <button id="__ftsPreviewClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:2px 6px;line-height:1;margin-left:4px;">✕</button>
      `;

        // Bilgi şeridi
        const infoBar = document.createElement("div");
        infoBar.style.cssText = [
          "padding:8px 18px", "background:#e8eaf6", "border-bottom:1px solid #c5cae9",
          "font-size:11px", "color:#5c6bc0", "display:flex", "gap:16px", "flex-shrink:0"
        ].join(";");
        const locLabel = item.type === "day"
          ? `📅 Günlük › <b>${item.date}</b>`
          : `📁 Klasör › <b>${item.location || "Ana Klasör"}</b>`;
        infoBar.innerHTML = `<span>${locLabel}</span>`;
        if (item.matchCount) {
          infoBar.innerHTML += `<span>✓ ${item.matchCount} eşleşme</span>`;
        }

        // İçerik alanı
        const content = document.createElement("div");
        content.style.cssText = [
          "flex:1", "overflow:auto", "padding:18px", "font-size:13px",
          "line-height:1.7", "color:#333", "white-space:pre-wrap", "word-break:break-word",
          "background:#fafafa"
        ].join(";");
        content.textContent = "⏳ Yükleniyor...";

        // Alt bar — aç butonu
        const bottomBar = document.createElement("div");
        bottomBar.style.cssText = [
          "padding:10px 18px", "background:#f5f5f5", "border-top:1px solid #e0e0e0",
          "display:flex", "justify-content:flex-end", "gap:8px", "flex-shrink:0"
        ].join(";");
        const openBtnPrev = document.createElement("button");
        openBtnPrev.textContent = "📂 Dış Programla Aç";
        openBtnPrev.style.cssText = "padding:7px 16px;background:#3949ab;color:#fff;border:none;border-radius:7px;cursor:pointer;font-size:13px;font-weight:600;";
        openBtnPrev.addEventListener("click", function () {
          if (item.type === "day") window.api.openFile(item.date, item.file);
          else window.api.openFolderFile(item.relPath || item.file);
        });
        const closeBtnBottom = document.createElement("button");
        closeBtnBottom.textContent = "Kapat";
        closeBtnBottom.style.cssText = "padding:7px 14px;background:#e0e0e0;color:#555;border:none;border-radius:7px;cursor:pointer;font-size:13px;";
        closeBtnBottom.addEventListener("click", () => overlay.remove());
        bottomBar.appendChild(openBtnPrev);
        bottomBar.appendChild(closeBtnBottom);

        // Sürükle
        let _dx = 0, _dy = 0, _sx, _sy, _drag = false;
        titleBar.addEventListener("mousedown", function (e) {
          if (e.target.id === "__ftsPreviewClose" || e.button !== 0) return;
          _drag = true; _sx = e.clientX - _dx; _sy = e.clientY - _dy;
          const mm = (ev) => { if (!_drag) return; _dx = ev.clientX - _sx; _dy = ev.clientY - _sy; box.style.transform = `translate(${_dx}px,${_dy}px)`; };
          const mu = () => { _drag = false; document.removeEventListener("mousemove", mm); document.removeEventListener("mouseup", mu); };
          document.addEventListener("mousemove", mm);
          document.addEventListener("mouseup", mu);
        });

        // Kapalı buton
        titleBar.querySelector("#__ftsPreviewClose").addEventListener("click", () => overlay.remove());
        overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.remove(); });
        document.addEventListener("keydown", function escClose(e) {
          if (e.key === "Escape") { overlay.remove(); document.removeEventListener("keydown", escClose); }
        });

        box.appendChild(titleBar);
        box.appendChild(infoBar);
        box.appendChild(content);
        box.appendChild(bottomBar);
        overlay.appendChild(box);
        document.body.appendChild(overlay);

        // Önizleme verisini yükle
        (async function () {
          try {
            const res = await window.api.ftsPreviewFile({
              type: item.type,
              date: item.date || "",
              relPath: item.relPath || "",
              file: item.file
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

            // PDF / DOCX / DOC / DOT → FTS modal kapat, ayrı pencerede aç
            if (res.type === "rich") {
              overlay.remove();
              window.api.openRichPreview({ filePath: res.filePath, fileName: item.file, ext: res.ext });
              return;
            }

            if (res.type === "binary") {
              content.innerHTML = `<span style="color:#9e9e9e;font-style:italic;">${res.ext.toUpperCase()} önizleme desteklenmiyor.</span>`;
              return;
            }

            if (res.type === "empty" || !res.text) {
              content.innerHTML = `<span style="color:#9e9e9e;font-style:italic;">Bu dosyadan metin çıkarılamadı.</span>`;
              return;
            }

            content.innerHTML = "";
            content.style.whiteSpace = "pre-wrap";
            const rawText = res.text;

            if (searchQuery && searchQuery.length >= 2) {
              const escaped = rawText
                .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
              const re = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
              content.innerHTML = escaped.replace(re, m =>
                `<mark style="background:#fff176;color:#333;border-radius:2px;padding:0 1px;">${m}</mark>`
              );
              setTimeout(() => {
                const fm = content.querySelector("mark");
                if (fm) fm.scrollIntoView({ behavior: "smooth", block: "center" });
              }, 80);
            } else {
              content.textContent = rawText;
            }
          } catch (err) {
            content.innerHTML = `<span style="color:#e53935;">⚠️ Önizleme yüklenemedi: ${err.message}</span>`;
          }
        })();
      }

      // Event listeners
      ftsSearchBtn.addEventListener("click", function () { ftsPage = 0; doFTS(); });
      ftsQueryEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { ftsPage = 0; doFTS(); }
      });
      ftsClearBtn.addEventListener("click", function () {
        ftsQueryEl.value = "";
        if (ftsDateFrom) ftsDateFrom.value = "";
        if (ftsDateTo) ftsDateTo.value = "";
        ftsPage = 0;
        ftsRenderEmpty();
      });
      ftsPrevBtn.addEventListener("click", function () { if (ftsPage > 0) { ftsPage--; doFTS(); } });
      ftsNextBtn.addEventListener("click", function () { if ((ftsPage + 1) * FTS_PAGE_SIZE < ftsTotal) { ftsPage++; doFTS(); } });
    })(); // initFTS sonu

  })(); // Global Arama sonu

  // ==========================
  // STICKY NOTES — autosave
  // ==========================
  (function initStickyNotes() {
    const panel = document.getElementById("stickyPanel");
    const btnOpen = document.getElementById("btnStickyNotes");
    const btnClose = document.getElementById("stickyClose");
    const btnNew = document.getElementById("stickyNew");
    const btnDel = document.getElementById("stickyDelete");
    const btnPrev = document.getElementById("stickyPrev");
    const btnNext = document.getElementById("stickyNext");
    const sel = document.getElementById("stickySelect");
    const counter = document.getElementById("stickyCounter");
    const titleInp = document.getElementById("stickyNoteTitle");
    const bodyInp = document.getElementById("stickyNoteContent");
    const status = document.getElementById("stickyStatus");

    if (!panel || !btnOpen) return;

    let notes = [];
    let current = 0;
    let saveTimer = null;
    let saving = false;
    let savedId = null; // Mevcut notun kaydedilmiş ID'si

    // --- Panel aç/kapat ---
    btnOpen.addEventListener("click", async () => {
      if (panel.style.display !== "flex") {
        panel.style.display = "flex";
        await loadNotes();
      } else {
        await flush();
        panel.style.display = "none";
        // Sticky kapanınca note alanına focus ver
        setTimeout(() => {
          try {
            const note = document.getElementById("note");
            if (note) note.focus();
          } catch (e) { }
        }, 100);
      }
    });
    btnClose.addEventListener("click", async () => {
      await flush();
      panel.style.display = "none";
      // Sticky kapanınca note alanına focus ver
      setTimeout(() => {
        try {
          const note = document.getElementById("note");
          if (note) note.focus();
        } catch (e) { }
      }, 100);
    });

    // --- Yükleme ---
    async function loadNotes() {
      try { notes = await window.api.stickyList(); } catch { notes = []; }
      current = 0;
      render();
    }

    // --- Render ---
    function render() {
      sel.innerHTML = "";
      if (notes.length === 0) {
        sel.appendChild(Object.assign(document.createElement("option"), { textContent: "— not yok —" }));
        counter.textContent = "0/0";
        titleInp.value = "";
        bodyInp.value = "";
        btnDel.disabled = true;
      } else {
        notes.forEach((n, i) => {
          const opt = Object.assign(document.createElement("option"), {
            value: i, textContent: n.title || ("Not " + (i + 1))
          });
          if (i === current) opt.selected = true;
          sel.appendChild(opt);
        });
        counter.textContent = (current + 1) + "/" + notes.length;
        titleInp.value = notes[current].title || "";
        bodyInp.value = notes[current].content || "";
        savedId = notes[current].id || null;
        btnDel.disabled = false;
      }
      btnPrev.disabled = current === 0 || notes.length === 0;
      btnNext.disabled = current >= notes.length - 1 || notes.length === 0;
      setStatus("");
    }

    // --- Durum göstergesi ---
    function setStatus(s) { if (status) status.textContent = s; }

    // --- Autosave ---
    function scheduleAutosave() {
      setStatus("✏️");
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, 1000);
    }

    async function flush() {
      clearTimeout(saveTimer);
      if (saving) return;
      const title = titleInp.value.trim();
      const content = bodyInp.value.trim();
      if (!title && !content) return;

      saving = true;
      setStatus("⏳");
      try {
        const noteToSave = { id: savedId, title: title || "İsimsiz Not", content };
        notes = await window.api.stickySave(noteToSave);
        // Yeni kaydedildiyse ID'yi al
        if (!savedId) {
          savedId = notes[0] ? notes[0].id : null;
          current = 0;
        }
        // Dropdown başlıklarını güncelle
        Array.from(sel.options).forEach((opt, i) => {
          if (notes[i]) opt.textContent = notes[i].title || ("Not " + (i + 1));
        });
        setStatus("✓");
        setTimeout(() => setStatus(""), 1500);
      } catch { setStatus("✗"); }
      finally { saving = false; }
    }

    titleInp.addEventListener("input", scheduleAutosave);
    bodyInp.addEventListener("input", scheduleAutosave);

    // --- Gezinme ---
    btnPrev.addEventListener("click", async () => {
      await flush();
      if (current > 0) { current--; savedId = notes[current]?.id || null; render(); }
    });
    btnNext.addEventListener("click", async () => {
      await flush();
      if (current < notes.length - 1) { current++; savedId = notes[current]?.id || null; render(); }
    });
    sel.addEventListener("change", async () => {
      await flush();
      current = parseInt(sel.value, 10);
      savedId = notes[current]?.id || null;
      render();
    });

    // --- Yeni ---
    btnNew.addEventListener("click", async () => {
      await flush();
      notes.unshift({ id: null, title: "", content: "" });
      current = 0;
      savedId = null;
      render();
      titleInp.focus();
    });

    // --- Sayfa içi onay kutusu (confirm() yok → focus sorunu yok) ---
    function stickyConfirmDelete(label) {
      return new Promise((resolve) => {
        // Varsa eskisini temizle
        const old = document.getElementById("__stickyDelConfirm");
        if (old) old.remove();

        const overlay = document.createElement("div");
        overlay.id = "__stickyDelConfirm";
        overlay.style.cssText = [
          "position:fixed", "inset:0", "z-index:99999",
          "display:flex", "align-items:center", "justify-content:center",
          "background:rgba(0,0,0,0.35)"
        ].join(";");

        const box = document.createElement("div");
        box.style.cssText = [
          "background:#fff", "border-radius:10px",
          "padding:22px 24px", "width:280px",
          "box-shadow:0 8px 32px rgba(0,0,0,0.22)",
          "font-family:inherit"
        ].join(";");

        const msg = document.createElement("div");
        msg.style.cssText = "font-size:13px;color:#333;margin-bottom:16px;line-height:1.5;";
        msg.innerHTML = "🗑️ <strong>" + label + "</strong> silinsin mi?";

        const btnRow = document.createElement("div");
        btnRow.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

        const btnCancel = document.createElement("button");
        btnCancel.textContent = "İptal";
        btnCancel.style.cssText = [
          "padding:7px 18px", "border:1.5px solid #ddd",
          "border-radius:6px", "background:#f5f5f5",
          "color:#555", "cursor:pointer", "font-size:13px", "font-weight:600"
        ].join(";");

        const btnOk = document.createElement("button");
        btnOk.textContent = "Sil";
        btnOk.style.cssText = [
          "padding:7px 18px", "border:none",
          "border-radius:6px", "background:#e53935",
          "color:#fff", "cursor:pointer", "font-size:13px", "font-weight:700"
        ].join(";");

        const close = (result) => {
          overlay.remove();
          resolve(result);
        };

        btnCancel.onclick = () => close(false);
        btnOk.onclick = () => close(true);
        overlay.onclick = (e) => { if (e.target === overlay) close(false); };

        // Klavye: Enter → sil, Escape → iptal
        const onKey = (e) => {
          if (e.key === "Enter") { document.removeEventListener("keydown", onKey); close(true); }
          if (e.key === "Escape") { document.removeEventListener("keydown", onKey); close(false); }
        };
        document.addEventListener("keydown", onKey);

        btnRow.appendChild(btnCancel);
        btnRow.appendChild(btnOk);
        box.appendChild(msg);
        box.appendChild(btnRow);
        overlay.appendChild(box);
        document.body.appendChild(overlay);

        // "Sil" butonuna odaklan
        setTimeout(() => btnOk.focus(), 30);
      });
    }

    // --- Sil ---
    btnDel.addEventListener("click", async () => {
      if (!notes.length) return;
      clearTimeout(saveTimer);
      const lbl = notes[current].title || ("Not " + (current + 1));
      const ok = await stickyConfirmDelete(lbl);
      if (!ok) return;
      try {
        if (savedId) notes = await window.api.stickyDelete(savedId);
        else notes.splice(current, 1);
        current = Math.max(0, current - 1);
        savedId = notes[current]?.id || null;
        render();
      } catch (e) { console.error("🔴 [STICKY]", e); }
    });
  })();

  // ==========================
  // DOSYA ÖNİZLEME — Bağımsız fonksiyon
  // Günlük ve klasör dosyaları için sağ tık "Önizle" tarafından kullanılır.
  // ==========================
  function openFilePreview(item) {
    const oldModal = document.getElementById("__ftsPreviewModal");
    if (oldModal) oldModal.remove();

    const overlay = document.createElement("div");
    overlay.id = "__ftsPreviewModal";
    overlay.style.cssText = [
      "position:fixed", "inset:0", "z-index:9999",
      "display:flex", "align-items:center", "justify-content:center",
      "background:rgba(0,0,0,0.55)", "padding:20px"
    ].join(";");

    const box = document.createElement("div");
    box.style.cssText = [
      "background:#fff", "border-radius:12px",
      "width:min(820px,95vw)", "max-height:85vh",
      "display:flex", "flex-direction:column",
      "box-shadow:0 20px 60px rgba(0,0,0,0.35)",
      "font-family:inherit", "overflow:hidden"
    ].join(";");

    const icons = {
      txt: "📝", doc: "📄", docx: "📄", odt: "📄", dot: "📄",
      xls: "📊", xlsx: "📊", pdf: "📕", png: "🖼️", jpg: "🖼️",
      jpeg: "🖼️", md: "📝", csv: "📊", html: "🌐", json: "⚙️", udf: "📋"
    };
    const ext = item.ext || (item.file ? item.file.split(".").pop().toLowerCase() : "");
    const icon = icons[ext] || "📎";

    const titleBar = document.createElement("div");
    titleBar.style.cssText = [
      "display:flex", "align-items:center", "gap:10px",
      "padding:14px 18px", "background:#3949ab", "color:#fff",
      "border-radius:12px 12px 0 0", "flex-shrink:0", "cursor:move"
    ].join(";");
    titleBar.innerHTML = `
    <span style="font-size:20px;">${icon}</span>
    <span style="font-weight:700;font-size:14px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.file}</span>
    <span style="font-size:11px;opacity:0.75;background:rgba(255,255,255,0.15);padding:2px 8px;border-radius:8px;">${ext.toUpperCase()}</span>
    <button id="__ftsPreviewClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:2px 6px;line-height:1;margin-left:4px;">✕</button>
  `;

    const infoBar = document.createElement("div");
    infoBar.style.cssText = [
      "padding:8px 18px", "background:#e8eaf6", "border-bottom:1px solid #c5cae9",
      "font-size:11px", "color:#5c6bc0", "display:flex", "gap:16px", "flex-shrink:0"
    ].join(";");
    const locLabel = item.type === "day"
      ? `📅 Günlük › <b>${item.date}</b>`
      : `📁 Klasör › <b>${item.location || "Ana Klasör"}</b>`;
    infoBar.innerHTML = `<span>${locLabel}</span>`;

    const content = document.createElement("div");
    content.style.cssText = [
      "flex:1", "overflow:auto", "padding:18px", "font-size:13px",
      "line-height:1.7", "color:#333", "white-space:pre-wrap", "word-break:break-word",
      "background:#fafafa"
    ].join(";");
    content.textContent = "⏳ Yükleniyor...";

    const bottomBar = document.createElement("div");
    bottomBar.style.cssText = [
      "padding:10px 18px", "background:#f5f5f5", "border-top:1px solid #e0e0e0",
      "display:flex", "justify-content:flex-end", "gap:8px", "flex-shrink:0"
    ].join(";");
    const openBtn = document.createElement("button");
    openBtn.textContent = "📂 Dış Programla Aç";
    openBtn.style.cssText = "padding:7px 16px;background:#3949ab;color:#fff;border:none;border-radius:7px;cursor:pointer;font-size:13px;font-weight:600;";
    openBtn.addEventListener("click", () => {
      if (item.type === "day") window.api.openFile(item.date, item.file);
      else window.api.openFolderFile(item.relPath || item.file);
    });
    const closeBtn = document.createElement("button");
    closeBtn.textContent = "Kapat";
    closeBtn.style.cssText = "padding:7px 14px;background:#e0e0e0;color:#555;border:none;border-radius:7px;cursor:pointer;font-size:13px;";
    closeBtn.addEventListener("click", () => overlay.remove());
    bottomBar.appendChild(openBtn);
    bottomBar.appendChild(closeBtn);

    // Sürükle
    let _dx = 0, _dy = 0, _sx, _sy, _drag = false;
    titleBar.addEventListener("mousedown", function (e) {
      if (e.target.id === "__ftsPreviewClose" || e.button !== 0) return;
      _drag = true; _sx = e.clientX - _dx; _sy = e.clientY - _dy;
      const mm = (ev) => { if (!_drag) return; _dx = ev.clientX - _sx; _dy = ev.clientY - _sy; box.style.transform = `translate(${_dx}px,${_dy}px)`; };
      const mu = () => { _drag = false; document.removeEventListener("mousemove", mm); document.removeEventListener("mouseup", mu); };
      document.addEventListener("mousemove", mm);
      document.addEventListener("mouseup", mu);
    });

    titleBar.querySelector("#__ftsPreviewClose").addEventListener("click", () => overlay.remove());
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

    (async function () {
      try {
        const res = await window.api.ftsPreviewFile({
          type: item.type,
          date: item.date || "",
          relPath: item.relPath || "",
          file: item.file
        });
        if (res.error) {
          content.innerHTML = `<span style="color:#e53935;">⚠️ ${res.error}</span>`;
          return;
        }
        // Görsel
        if (res.type === "image") {
          content.innerHTML = "";
          content.style.textAlign = "center";
          const img = document.createElement("img");
          img.src = res.data;
          img.style.cssText = "max-width:100%;max-height:60vh;border-radius:6px;";
          content.appendChild(img);
          return;
        }
        // PDF / DOCX / DOC / DOT → modal kapat, ayrı pencerede aç
        if (res.type === "rich") {
          overlay.remove();
          window.api.openRichPreview({ filePath: res.filePath, fileName: item.file, ext: res.ext });
          return;
        }
        if (res.type === "binary") {
          content.innerHTML = `<span style="color:#9e9e9e;font-style:italic;">${(res.ext || "").toUpperCase()} önizleme desteklenmiyor.</span>`;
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

  // ── Günlük dosyalar — sağ tık önizleme ───────────────────────────────────────
  window.api.onCtxPreview((file, date) => {
    const ext = file.split(".").pop().toLowerCase();
    openFilePreview({ type: "day", date, file, ext, relPath: "", location: date });
  });

  // ── Klasör dosyaları — sağ tık önizleme ─────────────────────────────────────
  window.api.onFolderCtxPreview((item) => {
    const ext = (item.file || item.name || "").split(".").pop().toLowerCase();
    openFilePreview({
      type: "folder",
      date: "",
      file: item.file || item.name || "",
      relPath: item.path || item.relPath || "",
      ext,
      location: item.folder || item.location || "Klasör"
    });
  });

});

// ============================================================
// KLASÖR PANELİ — TAM & DÜZELTILMIŞ İMPLEMENTASYON
// ============================================================
window.addEventListener("DOMContentLoaded", () => {

  // ── DOM referansları (HTML'deki gerçek ID'ler) ──────────────
  const fpPanel = document.getElementById("folderPanel");
  const fpBreadcrumb = document.getElementById("folderBreadcrumb");
  const fpFileList = document.getElementById("folderFileList");
  const fpEmptyState = document.getElementById("folderEmptyState");
  const fpMultiBar = document.getElementById("folderMultiBar");
  const fpMultiCount = document.getElementById("folderMultiCount");
  const fpContentArea = document.getElementById("folderContentArea");

  const fpBtnClose = document.getElementById("btnCloseFolderPanel");
  const fpBtnNewFolder = document.getElementById("btnFolderNewFolder");
  const fpBtnUpload = document.getElementById("btnFolderUploadPC");
  const fpBtnMultiSel = document.getElementById("btnFolderMultiSel");
  const fpBtnMultiDelete = document.getElementById("btnFolderMultiDelete");
  const fpBtnMultiCancel = document.getElementById("btnFolderMultiCancel");
  const fpBtnSelectAll = document.getElementById("btnFolderSelectAll");
  const fpBtnOpenFolders = document.getElementById("btnOpenFolders");

  if (!fpPanel) return;

  // ── State ───────────────────────────────────────────────────
  let fpPath = "";
  let fpItems = [];
  let fpTags = {};
  let fpMultiMode = false;
  let fpSelected = new Set();
  let fpPending = false;

  // ── Açma / Kapama ───────────────────────────────────────────
  function fpOpen() {
    fpPanel.style.display = "flex";
    document.body.classList.add("folder-panel-open");
  }
  function fpClose() {
    fpPanel.style.display = "none";
    document.body.classList.remove("folder-panel-open");
    fpCancelPending();
  }

  if (fpBtnClose) fpBtnClose.addEventListener("click", fpClose);
  if (fpBtnOpenFolders) fpBtnOpenFolders.addEventListener("click", () => {
    const isOpen = fpPanel.style.display === "flex" || (fpPanel.style.display === "" && getComputedStyle(fpPanel).display !== "none");
    if (isOpen) { fpClose(); }
    else { fpOpen(); fpLoad(fpPath); }
  });

  // ── IPC ─────────────────────────────────────────────────────
  window.api.onOpenFolderPanel(() => { fpOpen(); fpLoad(fpPath); });
  window.api.onPendingReady(() => { fpPending = true; fpShowPendingBanner(); });

  window.api.onFolderCtxDelete(item => fpDeleteItem(item));
  window.api.onFolderCtxRename(item => fpRenameItem(item));
  if (window.api.onFolderCtxOpen) {
    window.api.onFolderCtxOpen(item => fpLoad(item.path));
  }
  window.api.onFolderCtxPreview(item => {
    const ext = (item.file || item.name || "").split(".").pop().toLowerCase();
    openFilePreview({
      type: "folder", date: "", file: item.file || item.name || "",
      relPath: item.path || "", ext, location: "Klasör"
    });
  });
  if (window.api.onFolderCtxTag) {
    window.api.onFolderCtxTag(item => fpShowTagDialog(item));
  }
  window.api.onFolderCtxSaveToDay(async item => {
    const ok = await window.api.saveFolderFileToDay(item.path).catch(() => false);
    showToast(ok ? "✓ Güne kaydedildi" : "✗ Kaydetme başarısız", ok ? "success" : "error");
    if (ok) fpLoad(fpPath);
  });

  if (window.api.onFolderCtxSaveToDayMulti) {
    window.api.onFolderCtxSaveToDayMulti(async (paths) => {
      const result = await window.api.saveFolderFilesToDayMulti(paths).catch(() => ({ success: false, count: 0 }));
      if (result && result.success) {
        showToast(`✓ ${result.count} dosya güne kaydedildi`, "success");
        // Çoklu seçimi temizle
        fpSelected.clear();
        fpMultiMode = false;
        if (fpBtnMultiSel) fpBtnMultiSel.classList.remove("active-multi");
        if (fpMultiBar) fpMultiBar.style.display = "none";
        fpLoad(fpPath);
      } else {
        showToast("✗ Kaydetme başarısız", "error");
      }
    });
  }
  window.api.onFolderCtxSavePc(async item => {
    const ok = await window.api.saveFolderFileToPc(item.path).catch(() => false);
    showToast(ok ? "✓ Bilgisayara kaydedildi" : "✗ Kaydetme başarısız", ok ? "success" : "error");
  });

  if (window.api.onFolderCtxSavePcMulti) {
    window.api.onFolderCtxSavePcMulti(async (paths) => {
      const result = await window.api.saveFolderFilesMultiPc(paths).catch(() => ({ success: false }));
      if (result && result.success) {
        showToast(`✓ ${result.count} dosya bilgisayara indirildi`, "success");
        fpSelected.clear();
        fpMultiMode = false;
        if (fpBtnMultiSel) fpBtnMultiSel.classList.remove("active-multi");
        if (fpMultiBar) fpMultiBar.style.display = "none";
        fpLoad(fpPath);
      } else if (result && !result.canceled) {
        showToast("✗ İndirme başarısız", "error");
      }
    });
  }
  window.api.onFolderUploadDone(({ count }) => {
    showToast(`✓ ${count} dosya yüklendi`, "success");
    fpLoad(fpPath);
  });

  // ctx-save-folder (günden klasöre)
  window.api.onCtxSaveFolder((file, date) => {
    window.api.setPendingTransfer(file, date || currentDate);
    fpOpen();
    fpLoad(fpPath).then(() => { fpPending = true; fpShowPendingBanner(); });
  });

  // ── Araç çubuğu butonları ───────────────────────────────────
  if (fpBtnNewFolder) {
    fpBtnNewFolder.addEventListener("click", () => fpAskNewFolder());
  }
  if (fpBtnUpload) {
    fpBtnUpload.addEventListener("click", async () => {
      try {
        const res = await window.api.uploadToFolder(fpPath);
        if (res && res.count > 0) { showToast(`✓ ${res.count} dosya yüklendi`, "success"); fpLoad(fpPath); }
      } catch (e) { showToast("✗ Yükleme başarısız", "error"); }
    });
  }
  if (fpBtnMultiSel) {
    fpBtnMultiSel.addEventListener("click", () => {
      fpMultiMode = !fpMultiMode;
      fpSelected.clear();
      fpBtnMultiSel.classList.toggle("active-multi", fpMultiMode);
      if (fpMultiBar) fpMultiBar.style.display = fpMultiMode ? "flex" : "none";
      fpRender();
    });
  }
  if (fpBtnMultiDelete) {
    fpBtnMultiDelete.addEventListener("click", async () => {
      if (!fpSelected.size) { showToast("⚠️ Seçili dosya yok", "warning"); return; }
      const count = fpSelected.size;
      const pathsToDelete = Array.from(fpSelected);
      const ok = await showInlineConfirm(`${count} öğe kalıcı olarak silinsin mi?`);
      if (!ok) return;
      try {
        fpBtnMultiDelete.disabled = true;
        fpBtnMultiDelete.textContent = "⏳ Siliniyor...";
        await window.api.deleteFolderItems(fpPath, pathsToDelete);
        showToast(`✓ ${count} öğe silindi`, "success");
        fpSelected.clear();
        fpMultiMode = false;
        if (fpBtnMultiSel) fpBtnMultiSel.classList.remove("active-multi");
        if (fpMultiBar) fpMultiBar.style.display = "none";
        await fpLoad(fpPath);
      } catch (e) {
        showToast("✗ Silinemedi: " + (e.message || ""), "error");
      } finally {
        fpBtnMultiDelete.disabled = false;
        fpBtnMultiDelete.textContent = "🗑️ Seçilenleri Sil";
      }
    });
  }
  if (fpBtnMultiCancel) {
    fpBtnMultiCancel.addEventListener("click", () => {
      fpMultiMode = false; fpSelected.clear();
      if (fpMultiBar) fpMultiBar.style.display = "none";
      fpRender();
    });
  }

  if (fpBtnSelectAll) {
    fpBtnSelectAll.addEventListener("click", () => {
      // Mevcut klasördeki tüm dosyaları (klasörler hariç) seç
      const allFiles = fpItems.filter(i => i.type !== "folder");
      const allSelected = allFiles.every(i => fpSelected.has(i.path));
      if (allSelected) {
        // Hepsi seçiliyse → temizle
        allFiles.forEach(i => fpSelected.delete(i.path));
      } else {
        // Değilse → hepsini seç
        allFiles.forEach(i => fpSelected.add(i.path));
      }
      if (fpMultiCount) fpMultiCount.textContent = `${fpSelected.size} seçili`;
      if (fpBtnMultiDelete) fpBtnMultiDelete.disabled = !fpSelected.size;
      fpRender();
    });
  }

  // ── Yeni klasör dialog (inline — prompt() Electron'da güvensiz) ──
  function fpAskNewFolder() {
    const old = document.getElementById("__fpNewFolderDialog");
    if (old) old.remove();

    const overlay = document.createElement("div");
    overlay.id = "__fpNewFolderDialog";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:10px;padding:22px 24px;width:300px;box-shadow:0 8px 32px rgba(0,0,0,0.22);";

    const title = document.createElement("div");
    title.textContent = "📁 Yeni Klasör";
    title.style.cssText = "font-weight:700;font-size:14px;margin-bottom:14px;color:#3949ab;";
    box.appendChild(title);

    const input = document.createElement("input");
    input.type = "text"; input.placeholder = "Klasör adı...";
    input.style.cssText = "width:100%;padding:9px 11px;border:1.5px solid #c5cae9;border-radius:6px;font-size:13px;box-sizing:border-box;outline:none;margin-bottom:14px;";
    box.appendChild(input);

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

    const btnCancel = document.createElement("button");
    btnCancel.textContent = "İptal";
    btnCancel.style.cssText = "padding:7px 18px;border:1.5px solid #ddd;border-radius:6px;background:#f5f5f5;cursor:pointer;font-size:13px;font-weight:600;";

    const btnOk = document.createElement("button");
    btnOk.textContent = "✓ Oluştur";
    btnOk.style.cssText = "padding:7px 18px;border:none;border-radius:6px;background:#3949ab;color:#fff;cursor:pointer;font-size:13px;font-weight:700;";

    const close = () => overlay.remove();
    const confirm = async () => {
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      try {
        await window.api.createFolder(fpPath, name);
        showToast(`✓ "${name}" oluşturuldu`, "success");
        close(); fpLoad(fpPath);
      } catch (e) { showToast("✗ Klasör oluşturulamadı: " + e.message, "error"); }
    };

    btnCancel.onclick = close;
    btnOk.onclick = confirm;
    overlay.onclick = e => { if (e.target === overlay) close(); };
    input.addEventListener("keydown", e => {
      if (e.key === "Enter") confirm();
      if (e.key === "Escape") close();
    });

    row.appendChild(btnCancel); row.appendChild(btnOk);
    box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    setTimeout(() => input.focus(), 50);
  }

  // ── Yeniden adlandır dialog (inline) ─────────────────────────
  function fpAskRename(item) {
    const old = document.getElementById("__fpRenameDialog");
    if (old) old.remove();

    const overlay = document.createElement("div");
    overlay.id = "__fpRenameDialog";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:10px;padding:22px 24px;width:340px;box-shadow:0 8px 32px rgba(0,0,0,0.22);";

    const title = document.createElement("div");
    title.textContent = "✏️ Yeniden Adlandır";
    title.style.cssText = "font-weight:700;font-size:14px;margin-bottom:14px;color:#3949ab;";
    box.appendChild(title);

    const input = document.createElement("input");
    input.type = "text"; input.value = item.name;
    input.style.cssText = "width:100%;padding:9px 11px;border:1.5px solid #c5cae9;border-radius:6px;font-size:13px;box-sizing:border-box;outline:none;margin-bottom:14px;";
    box.appendChild(input);

    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end;";

    const btnCancel = document.createElement("button");
    btnCancel.textContent = "İptal";
    btnCancel.style.cssText = "padding:7px 18px;border:1.5px solid #ddd;border-radius:6px;background:#f5f5f5;cursor:pointer;font-size:13px;font-weight:600;";

    const btnOk = document.createElement("button");
    btnOk.textContent = "✓ Kaydet";
    btnOk.style.cssText = "padding:7px 18px;border:none;border-radius:6px;background:#2e7d32;color:#fff;cursor:pointer;font-size:13px;font-weight:700;";

    const close = () => overlay.remove();
    const confirm = async () => {
      const newName = input.value.trim();
      if (!newName || newName === item.name) { close(); return; }
      btnOk.disabled = true;
      btnOk.textContent = "⏳ Kaydediliyor...";
      try {
        await window.api.renameFolderItem(item.path, newName);
        showToast("✓ Yeniden adlandırıldı", "success");
        close();
        await fpLoad(fpPath);
      } catch (e) {
        showToast("✗ Başarısız: " + e.message, "error");
        close();
        await fpLoad(fpPath);
      }
    };

    btnCancel.onclick = close; btnOk.onclick = confirm;
    overlay.onclick = e => { if (e.target === overlay) close(); };
    input.addEventListener("keydown", e => {
      if (e.key === "Enter") confirm();
      if (e.key === "Escape") close();
    });

    row.appendChild(btnCancel); row.appendChild(btnOk);
    box.appendChild(row); overlay.appendChild(box);
    document.body.appendChild(overlay);
    setTimeout(() => { input.select(); input.focus(); }, 50);
  }

  // ── Klasör dosyası etiket dialogu ────────────────────────────
  async function fpShowTagDialog(item) {
    const folderPath = item.path.split("/").slice(0, -1).join("/");
    let meta = { tags: {} };
    try { meta = await window.api.getFolderMeta(folderPath); } catch (e) { }
    const rawTags = (meta && meta.tags && meta.tags[item.name]) || [];
    const tagList = JSON.parse(JSON.stringify(Array.isArray(rawTags) ? rawTags : []));

    const allUsedTags = new Set();
    try {
      const all = await window.api.getAllTags();
      if (Array.isArray(all)) all.forEach(t => allUsedTags.add(String(t)));
    } catch (e) { }

    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;";

    const box = document.createElement("div");
    box.style.cssText = "background:white;padding:20px;border-radius:8px;width:480px;max-width:92%;max-height:80vh;overflow-y:auto;";

    const title = document.createElement("h3");
    title.style.cssText = "margin:0 0 12px;font-size:14px;color:#3949ab;";
    title.textContent = "🏷️ " + item.name + " — Etiketler";
    box.appendChild(title);

    const tagInput = document.createElement("input");
    tagInput.placeholder = "Etiket yaz + Enter (# otomatik eklenir)";
    tagInput.style.cssText = "width:100%;padding:9px;margin-bottom:10px;border:1px solid #ddd;border-radius:4px;box-sizing:border-box;";
    box.appendChild(tagInput);

    const selLabel = document.createElement("div");
    selLabel.textContent = "Seçili Etiketler:";
    selLabel.style.cssText = "font-weight:600;margin-bottom:6px;color:#333;font-size:12px;";
    box.appendChild(selLabel);

    const selArea = document.createElement("div");
    selArea.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;min-height:36px;padding:8px;background:#f5f5f5;border-radius:4px;margin-bottom:12px;";
    box.appendChild(selArea);

    function renderSel() {
      selArea.innerHTML = "";
      if (!tagList.length) {
        const s = document.createElement("span");
        s.textContent = "Henüz etiket yok"; s.style.color = "#aaa"; s.style.fontStyle = "italic";
        selArea.appendChild(s); return;
      }
      tagList.forEach(tag => {
        const chip = document.createElement("div");
        chip.style.cssText = "background:#e3f2fd;color:#1976d2;padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;display:flex;align-items:center;gap:5px;cursor:context-menu;user-select:none;";
        const lbl = document.createElement("span"); lbl.textContent = tag;
        const x = document.createElement("span"); x.textContent = "✕";
        x.style.cssText = "cursor:pointer;opacity:0.7;font-size:10px;";
        x.onclick = () => { tagList.splice(tagList.indexOf(tag), 1); renderSel(); };

        // Sağ tık → silme menüsü
        chip.addEventListener("contextmenu", e => {
          e.preventDefault(); e.stopPropagation();
          const old = document.getElementById("__tagChipCtx");
          if (old) old.remove();
          const menu = document.createElement("div");
          menu.id = "__tagChipCtx";
          menu.style.cssText = "position:fixed;background:#fff;border:1px solid #ccc;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,0.18);z-index:99999;min-width:140px;padding:4px 0;";
          const delItem = document.createElement("div");
          delItem.style.cssText = "padding:8px 14px;cursor:pointer;font-size:13px;color:#c62828;display:flex;align-items:center;gap:8px;";
          delItem.innerHTML = "<span>🗑️</span><span>Etiketi Sil</span>";
          delItem.onmouseenter = () => delItem.style.background = "#ffebee";
          delItem.onmouseleave = () => delItem.style.background = "";
          delItem.onclick = () => { tagList.splice(tagList.indexOf(tag), 1); renderSel(); menu.remove(); };
          menu.appendChild(delItem);
          menu.style.left = e.clientX + "px";
          menu.style.top = e.clientY + "px";
          document.body.appendChild(menu);
          setTimeout(() => {
            const r = menu.getBoundingClientRect();
            if (r.right > window.innerWidth) menu.style.left = (e.clientX - r.width) + "px";
            if (r.bottom > window.innerHeight) menu.style.top = (e.clientY - r.height) + "px";
          }, 0);
          const close = () => { menu.remove(); document.removeEventListener("click", close); };
          setTimeout(() => document.addEventListener("click", close), 10);
        });

        chip.appendChild(lbl); chip.appendChild(x); selArea.appendChild(chip);
      });
    }
    renderSel();

    if (allUsedTags.size > 0) {
      const suggLabel = document.createElement("div");
      suggLabel.textContent = "Mevcut Etiketler (tıkla ekle/çıkar):";
      suggLabel.style.cssText = "font-weight:600;margin-bottom:6px;color:#333;font-size:12px;";
      box.appendChild(suggLabel);
      const suggArea = document.createElement("div");
      suggArea.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px;";
      Array.from(allUsedTags).sort().forEach(tag => {
        const btn = document.createElement("button");
        btn.textContent = tag;
        const on = () => tagList.includes(tag);
        const upd = () => { btn.style.background = on() ? "#c8e6c9" : "#fff"; btn.style.color = on() ? "#2e7d32" : "#666"; btn.style.borderColor = on() ? "#4caf50" : "#ddd"; };
        btn.style.cssText = "border:1px solid #ddd;padding:4px 10px;border-radius:10px;font-size:11px;cursor:pointer;";
        btn.onclick = () => { on() ? tagList.splice(tagList.indexOf(tag), 1) : tagList.push(tag); renderSel(); upd(); };
        upd(); suggArea.appendChild(btn);
      });
      box.appendChild(suggArea);
    }

    tagInput.onkeydown = e => {
      if (e.key === "Enter" && tagInput.value.trim()) {
        let t = tagInput.value.trim();
        if (!t.startsWith("#")) t = "#" + t;
        if (!tagList.includes(t)) { tagList.push(t); renderSel(); }
        tagInput.value = "";
      }
    };

    const btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:10px;margin-top:12px;";

    const saveBtn = document.createElement("button");
    saveBtn.textContent = "✓ Kaydet";
    saveBtn.style.cssText = "flex:1;padding:10px;background:#4CAF50;color:white;border:none;border-radius:4px;cursor:pointer;font-weight:600;";
    saveBtn.onclick = async () => {
      try {
        const sendTags = JSON.parse(JSON.stringify(tagList));
        const ok = await window.api.setFolderFileTags(folderPath, item.name, sendTags);
        if (ok) { showToast("✓ Etiketler kaydedildi", "success"); overlay.remove(); fpLoad(fpPath); }
        else showToast("✗ Kaydetme başarısız", "error");
      } catch (e) { showToast("✗ Hata: " + e.message, "error"); }
    };

    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "✕ İptal";
    cancelBtn.style.cssText = "flex:1;padding:10px;background:#666;color:white;border:none;border-radius:4px;cursor:pointer;";
    cancelBtn.onclick = () => overlay.remove();

    btnRow.appendChild(saveBtn); btnRow.appendChild(cancelBtn);
    box.appendChild(btnRow); overlay.appendChild(box);
    document.body.appendChild(overlay);
    setTimeout(() => tagInput.focus(), 50);
  }

  // ── Pending (Klasöre Kaydet) banner ─────────────────────────
  function fpShowPendingBanner() {
    let banner = document.getElementById("fpPendingBanner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "fpPendingBanner";
      banner.style.cssText = "background:#e8f5e9;border-bottom:2px solid #4caf50;padding:8px 12px;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#2e7d32;flex-shrink:0;";

      const msg = document.createElement("span");
      msg.style.flex = "1";
      msg.innerHTML = "📥 <b>Buraya Kaydet</b> tuşuna tıklayın veya istenen klasörü açıp oraya kaydedin.";
      banner.appendChild(msg);

      const btnSave = document.createElement("button");
      btnSave.id = "fpBtnSaveHere";
      btnSave.textContent = "✓ Buraya Kaydet";
      btnSave.style.cssText = "padding:5px 14px;background:#2e7d32;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;font-weight:700;white-space:nowrap;";
      btnSave.addEventListener("click", fpCommitPending);
      banner.appendChild(btnSave);

      const btnX = document.createElement("button");
      btnX.textContent = "✕";
      btnX.style.cssText = "padding:5px 10px;background:#e57373;color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;";
      btnX.addEventListener("click", fpCancelPending);
      banner.appendChild(btnX);

      const toolbar = document.getElementById("folderToolbar");
      if (toolbar && toolbar.nextSibling)
        toolbar.parentNode.insertBefore(banner, toolbar.nextSibling);
      else if (fpPanel)
        fpPanel.querySelector("#folderPanelContent").appendChild(banner);
    }
    banner.style.display = "flex";
  }

  function fpHidePendingBanner() {
    const b = document.getElementById("fpPendingBanner");
    if (b) b.style.display = "none";
  }

  async function fpCommitPending() {
    try {
      const res = await window.api.commitPendingToFolder(fpPath);
      if (res && res.success) {
        showToast(`✓ ${res.count} dosya kaydedildi`, "success");
        fpPending = false; fpHidePendingBanner(); fpLoad(fpPath);
      } else {
        showToast("⚠️ Kaydedilecek dosya bulunamadı", "warning");
      }
    } catch (e) {
      showToast("✗ Kaydetme hatası: " + e.message, "error");
    }
  }

  function fpCancelPending() { fpPending = false; fpHidePendingBanner(); }

  // ── Dosya simgesi ────────────────────────────────────────────
  function fpIcon(name, type) {
    if (type === "folder") return "📁";
    const ext = (name.split(".").pop() || "").toLowerCase();
    const m = {
      pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗", ppt: "📙", pptx: "📙",
      jpg: "🖼️", jpeg: "🖼️", png: "🖼️", gif: "🖼️", webp: "🖼️", bmp: "🖼️",
      mp4: "🎬", avi: "🎬", mkv: "🎬", mov: "🎬", mp3: "🎵", wav: "🎵", m4a: "🎵",
      zip: "🗜️", rar: "🗜️", "7z": "🗜️", txt: "📄", md: "📝", html: "🌐", htm: "🌐",
      js: "⚙️", ts: "⚙️", py: "⚙️", json: "⚙️"
    };
    return m[ext] || "📄";
  }

  // ── Klasör yükle ─────────────────────────────────────────────
  async function fpLoad(folderPath) {
    fpPath = folderPath || "";
    fpItems = [];
    fpTags = {};
    fpSelected.clear();

    fpRenderBreadcrumb(fpPath);
    if (fpFileList) fpFileList.innerHTML = '<li style="justify-content:center;color:#aaa;font-style:italic;font-size:12px;pointer-events:none;background:transparent;box-shadow:none;">⏳ Yükleniyor...</li>';
    if (fpEmptyState) fpEmptyState.style.display = "none";

    try {
      fpItems = (await window.api.listFolderContent(fpPath)) || [];
      try {
        const meta = await window.api.getFolderMeta(fpPath);
        fpTags = (meta && meta.tags) || {};
      } catch (e) { fpTags = {}; }
      fpRender();
    } catch (err) {
      if (fpFileList) fpFileList.innerHTML = `<li style="color:#e53935;font-size:12px;pointer-events:none;background:transparent;box-shadow:none;">❌ Hata: ${err.message}</li>`;
    }
  }

  // ── Liste render ─────────────────────────────────────────────
  function fpRender() {
    if (!fpFileList) return;
    fpFileList.innerHTML = "";

    if (!fpItems.length) {
      if (fpEmptyState) fpEmptyState.style.display = "flex";
      return;
    }
    if (fpEmptyState) fpEmptyState.style.display = "none";

    fpItems.forEach(item => {
      const fileTags = fpTags[item.name] || [];
      const li = document.createElement("li");
      li.dataset.path = item.path;
      li.dataset.type = item.type;

      if (fpMultiMode && item.type !== "folder") {
        const cb = document.createElement("input");
        cb.type = "checkbox"; cb.checked = fpSelected.has(item.path);
        cb.addEventListener("change", () => {
          cb.checked ? fpSelected.add(item.path) : fpSelected.delete(item.path);
          li.classList.toggle("folder-multi-sel", cb.checked);
          if (fpMultiCount) fpMultiCount.textContent = `${fpSelected.size} seçili`;
          if (fpBtnMultiDelete) fpBtnMultiDelete.disabled = !fpSelected.size;
        });
        if (fpSelected.has(item.path)) li.classList.add("folder-multi-sel");
        li.appendChild(cb);
      }

      const iconSpan = document.createElement("span");
      iconSpan.className = "folder-item-icon";
      iconSpan.textContent = fpIcon(item.name, item.type);
      li.appendChild(iconSpan);

      const nameSpan = document.createElement("span");
      nameSpan.className = "folder-item-name";
      if (item.type === "folder") nameSpan.style.cssText = "font-weight:600;color:#3949ab;";
      nameSpan.textContent = item.name; nameSpan.title = item.name;
      li.appendChild(nameSpan);

      if (fileTags.length) {
        const tspan = document.createElement("span");
        tspan.style.cssText = "font-size:10px;color:#7986cb;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex-shrink:0;";
        tspan.textContent = fileTags.join(" "); tspan.title = fileTags.join(", ");
        li.appendChild(tspan);
      }

      // Tek tık — klasörse gir
      li.addEventListener("click", () => {
        if (fpMultiMode) return;
        if (item.type === "folder") fpLoad(item.path);
      });

      // Çift tık — klasörse gir, dosyaysa aç
      li.addEventListener("dblclick", () => {
        if (item.type === "folder") fpLoad(item.path);
        else window.api.openFolderFile(item.path);
      });

      // Sağ tık → native context menu
      li.addEventListener("contextmenu", e => {
        e.preventDefault(); e.stopPropagation();
        // Çoklu seçim modunda ve seçili dosya varsa → çoklu menü
        if (fpMultiMode && fpSelected.size > 0 && item.type !== "folder") {
          // Sağ tıklanan item seçili değilse onu da ekle
          if (!fpSelected.has(item.path)) {
            fpSelected.add(item.path);
            li.classList.add("folder-multi-sel");
            if (fpMultiCount) fpMultiCount.textContent = `${fpSelected.size} seçili`;
          }
          window.api.showFolderContext(item, Array.from(fpSelected));
        } else {
          window.api.showFolderContext(item, null);
        }
      });

      fpFileList.appendChild(li);
    });
  }

  // ── Breadcrumb ───────────────────────────────────────────────
  function fpRenderBreadcrumb(folderPath) {
    if (!fpBreadcrumb) return;
    fpBreadcrumb.innerHTML = "";

    const root = document.createElement("span");
    root.className = "folder-crumb";
    root.textContent = "🗂️ Kök";
    root.addEventListener("click", () => fpLoad(""));
    fpBreadcrumb.appendChild(root);

    if (folderPath) {
      const parts = folderPath.split("/").filter(Boolean);
      let cumPath = "";
      parts.forEach((part, i) => {
        cumPath = cumPath ? cumPath + "/" + part : part;
        const sep = document.createElement("span");
        sep.className = "folder-crumb-sep"; sep.textContent = " › ";
        fpBreadcrumb.appendChild(sep);

        const crumb = document.createElement("span");
        crumb.className = "folder-crumb";
        crumb.textContent = part;
        const cap = cumPath;
        if (i < parts.length - 1) { crumb.addEventListener("click", () => fpLoad(cap)); }
        else { crumb.style.color = "#333"; crumb.style.cursor = "default"; }
        fpBreadcrumb.appendChild(crumb);
      });
    }
  }

  // ── Silme ────────────────────────────────────────────────────
  async function fpDeleteItem(item) {
    const name = (item.name || item.path.split("/").pop());
    const ok = await showInlineConfirm(`"${name}" silinsin mi?`);
    if (!ok) return;
    try {
      await window.api.deleteFolderItems(fpPath, [item.path]);
      showToast(`✓ "${name}" silindi`, "success");
      fpLoad(fpPath);
    } catch (e) { showToast("✗ Silinemedi", "error"); }
  }

  // ── Yeniden adlandır ────────────────────────────────────────
  function fpRenameItem(item) { fpAskRename(item); }

  // ── Boş alan sağ tık menu ───────────────────────────────────
  if (fpContentArea) {
    fpContentArea.addEventListener("contextmenu", e => {
      if (!e.target.closest("li")) {
        e.preventDefault();
        fpShowEmptyMenu(e);
      }
    });
  }

  function fpShowEmptyMenu(e) {
    document.querySelectorAll(".fp-ctx-menu").forEach(m => m.remove());
    const menu = document.createElement("div");
    menu.className = "fp-ctx-menu";
    menu.style.cssText = "position:fixed;background:#fff;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.15);z-index:99999;min-width:190px;padding:4px 0;font-size:13px;";
    menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + "px";
    menu.style.top = Math.min(e.clientY, window.innerHeight - 90) + "px";

    const actions = [
      {
        icon: "💻", label: "Bilgisayardan Yükle", action: async () => {
          const res = await window.api.uploadToFolder(fpPath).catch(() => null);
          if (res && res.count) { showToast(`✓ ${res.count} dosya yüklendi`, "success"); fpLoad(fpPath); }
        }
      },
      { icon: "📁", label: "Yeni Klasör", action: () => fpAskNewFolder() },
      { type: "sep" },
      {
        icon: "🗑️", label: "Hepsini Sil", danger: true, action: async () => {
          if (!fpItems.length) { showToast("Silinecek öğe yok", "info"); return; }
          const ok = await showInlineConfirm(`Bu klasördeki ${fpItems.length} öğe silinsin mi?`);
          if (!ok) return;
          try {
            await window.api.deleteFolderItems(fpPath, fpItems.map(i => i.path));
            showToast("✓ Tümü silindi", "success"); fpLoad(fpPath);
          } catch (err) { showToast("✗ Silinemedi", "error"); }
        }
      }
    ];

    actions.forEach(a => {
      if (a.type === "sep") {
        const sep = document.createElement("div");
        sep.style.cssText = "height:1px;background:#f0f0f0;margin:3px 0;";
        menu.appendChild(sep); return;
      }
      const row = document.createElement("div");
      row.style.cssText = "padding:7px 14px;cursor:pointer;display:flex;align-items:center;gap:9px;" + (a.danger ? "color:#c62828;" : "");
      row.innerHTML = `<span>${a.icon}</span><span>${a.label}</span>`;
      row.addEventListener("mouseover", () => row.style.background = a.danger ? "#ffebee" : "#f0f4ff");
      row.addEventListener("mouseout", () => row.style.background = "");
      row.addEventListener("click", () => { menu.remove(); a.action(); });
      menu.appendChild(row);
    });

    document.body.appendChild(menu);
    setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }), 10);
  }

  // ── Arama sonuçlarından klasör panelini aç ───────────────────
  window._folderPanelLoad = p => { fpOpen(); fpLoad(p); };

  // ============================================================
  // NOT ARAMA (SEARCH NOTE) MANTIĞI
  // ============================================================
  (function initNoteSearch() {
    const btnOpen = document.getElementById("btnNoteSearch");
    const modal = document.getElementById("noteSearchModal");
    const btnClose = document.getElementById("btnCloseNoteSearch");
    const input = document.getElementById("noteSearchQuery");
    const btnSearch = document.getElementById("btnDoNoteSearch");
    const resultsList = document.getElementById("noteSearchResultList");

    if (!modal || !btnOpen) return;

    btnOpen.onclick = () => {
      modal.classList.remove("hidden");
      input.value = "";
      resultsList.innerHTML = `<div style="text-align:center;padding:40px;color:#888;">Arama yapmak için kelime yazın veya boş bırakarak tüm notları listeleyin</div>`;
      setTimeout(() => input.focus(), 100);
    };

    btnClose.onclick = () => modal.classList.add("hidden");

    async function doSearch() {
      const query = input.value.trim();
      resultsList.innerHTML = `<div style="text-align:center;padding:20px;">🔍 Aranıyor...</div>`;
      try {
        const results = await window.api.noteSearch({ query });
        renderResults(results);
      } catch (err) {
        console.error("🔴 [RENDERER] Not arama hatası:", err);
        resultsList.innerHTML = `<div style="text-align:center;padding:20px;color:#d32f2f;">✗ Arama başarısız oldu</div>`;
      }
    }

    btnSearch.onclick = doSearch;
    input.onkeydown = (e) => { if (e.key === "Enter") doSearch(); };

    function renderResults(results) {
      resultsList.innerHTML = "";
      if (!results || results.length === 0) {
        resultsList.innerHTML = `<div style="text-align:center;padding:40px;color:#888;">Eşleşen not bulunamadı</div>`;
        return;
      }

      const groups = {};
      results.forEach(r => {
        if (!groups[r.date]) groups[r.date] = [];
        groups[r.date].push(r);
      });

      Object.keys(groups).sort().reverse().forEach(date => {
        const dateBlock = document.createElement("div");
        dateBlock.style.cssText = "margin-bottom:15px;";
        const dateHeader = document.createElement("div");
        dateHeader.style.cssText = "background:#e8f5e9;padding:6px 12px;border-radius:6px;font-weight:700;color:#2e7d32;font-size:13px;margin-bottom:6px;";
        dateHeader.innerHTML = `📅 ${date}`;
        dateBlock.appendChild(dateHeader);

        groups[date].forEach(noteItem => {
          const item = document.createElement("div");
          item.style.cssText = "background:#fff;border:1px solid #e0e0e0;border-radius:8px;padding:10px 12px;margin-bottom:5px;cursor:pointer;transition:all 0.2s;position:relative;";
          const label = noteItem.isAutosave ? "Otomatik Kayıt" : noteItem.file;
          item.innerHTML = `
            <div style="font-weight:600;font-size:12px;color:#1b5e20;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;">
              <span>📝 ${label}</span>
              <button class="delete-note-btn" style="background:#ffebee;color:#c1272d;border:none;border-radius:4px;width:24px;height:24px;cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center;">🗑️</button>
            </div>
            <div style="font-size:12px;color:#555;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${noteItem.snippet.replace(/\|\|MARK_START\|\|/g, '<mark style="background:#fff176;padding:0 2px;border-radius:2px;">').replace(/\|\|MARK_END\|\|/g, '</mark>')}
            </div>
          `;

          item.onclick = (e) => {
            if (e.target.closest(".delete-note-btn")) return;
            modal.classList.add("hidden");
            window._goToDateAndLoadNote(date);
          };

          const delBtn = item.querySelector(".delete-note-btn");
          delBtn.onclick = async (e) => {
            e.stopPropagation();
            const confirmed = await showInlineConfirm(`"${label}" notu silinsin mi?`);
            if (!confirmed) return;
            const ok = await window.api.noteDelete(date, noteItem.file);
            if (ok) {
              showToast("✓ Not silindi", "success");
              doSearch();
              if (date === currentDate) window._refreshCurrentNoteArea();
            } else {
              showToast("✗ Silme başarısız", "error");
            }
          };

          item.onmouseenter = () => { item.style.borderColor = "#4caf50"; item.style.boxShadow = "0 2px 8px rgba(0,0,0,0.1)"; };
          item.onmouseleave = () => { item.style.borderColor = "#e0e0e0"; item.style.boxShadow = "none"; };
          dateBlock.appendChild(item);
        });
        resultsList.appendChild(dateBlock);
      });
    }
  })();

  window._goToDateAndLoadNote = (date) => {
    currentDate = date;
    const dp = document.getElementById("datePicker");
    if (dp) dp.value = date;
    load();
    loadAutosave();
  };

  window._refreshCurrentNoteArea = () => {
    loadAutosave();
  };

  // ============================================================
  // AJANDA (AGENDA) MODÜLÜ
  // ============================================================
  (function initAgenda() {
    const modal = document.getElementById("agendaModal");
    const btnOpen = document.getElementById("btnAgenda");
    const btnClose = document.getElementById("btnCloseAgenda");
    const content = document.getElementById("agendaContent");
    const rangeLabel = document.getElementById("agendaCurrentRange");

    const entryModal = document.getElementById("agendaEntryModal");
    const btnNew = document.getElementById("btnNewAgendaItem");
    const btnCloseEntry = document.getElementById("btnCloseAgendaEntry");
    const btnSave = document.getElementById("btnSaveAgendaItem");
    const btnDelete = document.getElementById("btnDeleteAgendaItem");

    const inputId = document.getElementById("agendaItemId");
    const inputTitle = document.getElementById("agendaItemTitle");
    const inputDate = document.getElementById("agendaItemDate");
    const inputTime = document.getElementById("agendaItemTime");
    const inputNotes = document.getElementById("agendaItemNotes");

    // Helper: Tarihi YYYY-MM-DD olarak yerel saatle formatla (toISOString() kaymasını önlemek için)
    function formatDateLocal(d) {
      const date = new Date(d);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    let currentView = "month"; // "day", "week", "month"
    let pivotDate = new Date(); // Görüntülenen tarihin referansı
    let agendaItems = [];

    // --- Modal Yönetimi ---
    if (btnOpen) {
      btnOpen.addEventListener("click", async () => {
        modal.classList.remove("hidden");
        await refreshAgenda();
      });
    }

    if (btnClose) btnClose.addEventListener("click", () => modal.classList.add("hidden"));

    if (modal) {
      modal.addEventListener("click", e => {
        if (e.target === modal) modal.classList.add("hidden");
      });
    }

    // --- Kayıt Modalı ---
    if (btnNew) btnNew.addEventListener("click", () => openEntryModal());
    if (btnCloseEntry) btnCloseEntry.addEventListener("click", () => entryModal.classList.add("hidden"));

    async function openEntryModal(item = null) {
      if (!entryModal || !inputTitle || !inputDate) {
        console.error("🔴 [AGENDA] Modal components not found");
        return;
      }

      // currentDate fallback
      const effectiveDate = item ? item.date : (typeof currentDate !== 'undefined' ? currentDate : formatDateLocal(new Date()));

      if (item) {
        inputId.value = item.id;
        inputTitle.value = item.title;
        inputDate.value = item.date;
        inputTime.value = item.time || "";
        inputNotes.value = item.note || "";
        btnDelete.style.display = "block";
        const titleEl = document.getElementById("agendaEntryTitle");
        if (titleEl) titleEl.textContent = "Kaydı Düzenle";
      } else {
        inputId.value = "";
        inputTitle.value = "";
        inputDate.value = effectiveDate;
        inputTime.value = "";
        inputNotes.value = "";
        if (btnDelete) btnDelete.style.display = "none";
        const titleEl = document.getElementById("agendaEntryTitle");
        if (titleEl) titleEl.textContent = "Yeni Kayıt";
      }

      entryModal.classList.remove("hidden");
      // Use a timeout to ensure display:flex is applied before focus
      setTimeout(() => {
        if (inputTitle) inputTitle.focus();
      }, 50);
    }

    if (btnSave) {
      btnSave.addEventListener("click", async () => {
        const title = inputTitle.value.trim();
        const date = inputDate.value;
        if (!title || !date) {
          if (typeof showToast === 'function') showToast("⚠️ Başlık ve tarih zorunludur", "warning");
          return;
        }

        const item = {
          id: inputId.value || null,
          title,
          date,
          time: inputTime.value,
          note: inputNotes.value.trim()
        };

        try {
          await window.api.agendaSave(item);
          if (typeof showToast === 'function') showToast("✓ Ajanda güncellendi", "success");
          entryModal.classList.add("hidden");
          await refreshAgenda();
        } catch (err) {
          if (typeof showToast === 'function') showToast("✗ Hata oluştu", "error");
        }
      });
    }

    if (btnDelete) {
      btnDelete.addEventListener("click", async () => {
        if (!confirm("Bu kaydı silmek istediğinize emin misiniz?")) return;
        try {
          await window.api.agendaDelete(inputId.value);
          if (typeof showToast === 'function') showToast("✓ Kayıt silindi", "info");
          entryModal.classList.add("hidden");
          await refreshAgenda();
        } catch (err) {
          if (typeof showToast === 'function') showToast("✗ Silinemedi", "error");
        }
      });
    }

    // --- Navigasyon ---
    if (document.getElementById("agendaPrev")) document.getElementById("agendaPrev").onclick = () => navigate(-1);
    if (document.getElementById("agendaNext")) document.getElementById("agendaNext").onclick = () => navigate(1);
    if (document.getElementById("agendaToday")) document.getElementById("agendaToday").onclick = () => {
      pivotDate = new Date();
      refreshAgenda();
    };

    function navigate(direction) {
      if (currentView === "month") {
        pivotDate.setMonth(pivotDate.getMonth() + direction);
      } else if (currentView === "week") {
        pivotDate.setDate(pivotDate.getDate() + (direction * 7));
      } else {
        pivotDate.setDate(pivotDate.getDate() + direction);
      }
      refreshAgenda();
    }

    // --- Görünüm Değiştirme ---
    document.querySelectorAll(".agenda-view-btn").forEach(btn => {
      btn.onclick = function () {
        document.querySelectorAll(".agenda-view-btn").forEach(b => b.classList.remove("active"));
        this.classList.add("active");
        currentView = this.dataset.view;
        refreshAgenda();
      };
    });

    // --- Veri Yenileme ve Render ---
    async function refreshAgenda() {
      if (!window.api.agendaList) return;
      agendaItems = await window.api.agendaList();
      render();
    }

    function render() {
      if (!content) return;
      content.innerHTML = "";
      if (currentView === "month") renderMonth();
      else if (currentView === "week") renderWeek();
      else renderDay();

      updateRangeLabel();
    }

    function updateRangeLabel() {
      if (!rangeLabel) return;
      const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
      if (currentView === "month") {
        rangeLabel.textContent = months[pivotDate.getMonth()] + " " + pivotDate.getFullYear();
      } else if (currentView === "week") {
        const start = getStartOfWeek(new Date(pivotDate));
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        rangeLabel.textContent = start.getDate() + " " + months[start.getMonth()] + " - " + end.getDate() + " " + months[end.getMonth()];
      } else {
        rangeLabel.textContent = pivotDate.getDate() + " " + months[pivotDate.getMonth()] + " " + pivotDate.getFullYear();
      }
    }

    function getStartOfWeek(d) {
      const date = new Date(d);
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      return new Date(date.setDate(diff));
    }

    function renderMonth() {
      const grid = document.createElement("div");
      grid.className = "agenda-grid-month";

      const dayNames = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
      dayNames.forEach(n => {
        const h = document.createElement("div");
        h.className = "agenda-day-box header";
        h.textContent = n;
        grid.appendChild(h);
      });

      const year = pivotDate.getFullYear();
      const month = pivotDate.getMonth();
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);

      let startDay = firstDay.getDay() - 1;
      if (startDay === -1) startDay = 6;

      for (let i = 0; i < startDay; i++) {
        const empty = document.createElement("div");
        empty.className = "agenda-day-box empty";
        empty.style.background = "#fcfcfc";
        grid.appendChild(empty);
      }

      const todayStr = formatDateLocal(new Date());

      for (let d = 1; d <= lastDay.getDate(); d++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const box = document.createElement("div");
        box.className = "agenda-day-box";
        if (dateStr === todayStr) box.classList.add("today");

        const num = document.createElement("div");
        num.className = "agenda-day-num";
        num.textContent = d;
        box.appendChild(num);

        const items = agendaItems.filter(it => it.date === dateStr);
        items.sort((a, b) => (a.time || "00:00").localeCompare(b.time || "00:00"));

        items.forEach(it => {
          const chip = document.createElement("div");
          chip.className = "agenda-item-chip";
          chip.textContent = (it.time ? it.time + " " : "") + it.title;
          chip.onclick = (e) => {
            e.stopPropagation();
            openEntryModal(it);
          };
          box.appendChild(chip);
        });

        box.onclick = () => {
          currentDate = dateStr;
          openEntryModal();
        };

        grid.appendChild(box);
      }
      content.appendChild(grid);
    }

    function renderWeek() {
      const container = document.createElement("div");
      container.className = "agenda-week-container";

      // Header Grid
      const headerGrid = document.createElement("div");
      headerGrid.className = "agenda-week-header-grid";
      headerGrid.innerHTML = "<div></div>"; // Corner

      const start = getStartOfWeek(new Date(pivotDate));
      const todayStr = formatDateLocal(new Date());
      const dayNamesFixed = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

      const weekDates = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const dateStr = formatDateLocal(d);
        weekDates.push(dateStr);

        const h = document.createElement("div");
        h.className = "agenda-week-day-header";
        if (dateStr === todayStr) h.style.background = "#e0f2f1";
        h.innerHTML = `<div style="font-size:10px; color:#666;">${dayNamesFixed[d.getDay()]}</div>
                       <div style="font-size:16px; font-weight:800; color:${(dateStr === todayStr) ? "#00796b" : "#333"}">${d.getDate()}</div>`;
        headerGrid.appendChild(h);
      }
      container.appendChild(headerGrid);

      // Body Grid
      const bodyGrid = document.createElement("div");
      bodyGrid.className = "agenda-week-body-grid";

      // Work hours: 08:00 to 23:00
      for (let h = 8; h < 24; h++) {
        // Hour Label
        const label = document.createElement("div");
        label.className = "agenda-time-label-cell";
        label.textContent = String(h).padStart(2, '0') + ":00";
        bodyGrid.appendChild(label);

        const hourStr = String(h).padStart(2, '0');

        // Slots for each day in this hour row
        for (let i = 0; i < 7; i++) {
          const dateStr = weekDates[i];
          const slot = document.createElement("div");
          slot.className = "agenda-time-slot-cell";
          slot.onclick = () => {
            currentDate = dateStr;
            openEntryModal();
            if (inputTime) inputTime.value = hourStr + ":00";
          };

          const itemsInHour = agendaItems.filter(it => it.date === dateStr && it.time && it.time.startsWith(hourStr + ":"));

          itemsInHour.forEach(it => {
            const chip = document.createElement("div");
            chip.className = "agenda-week-item-chip";
            chip.textContent = it.time + " " + it.title;
            chip.onclick = (e) => {
              e.stopPropagation();
              openEntryModal(it);
            };
            slot.appendChild(chip);
          });
          bodyGrid.appendChild(slot);
        }
      }
      container.appendChild(bodyGrid);
      content.appendChild(container);
    }

    function renderDay() {
      const dateStr = formatDateLocal(pivotDate);
      const items = agendaItems.filter(it => it.date === dateStr);
      items.sort((a, b) => (a.time || "00:00").localeCompare(b.time || "00:00"));

      const div = document.createElement("div");
      div.style.padding = "30px";

      const h = document.createElement("h2");
      h.style.marginBottom = "20px";
      h.textContent = pivotDate.toLocaleDateString("tr-TR", { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      div.appendChild(h);

      if (items.length === 0) {
        div.innerHTML += "<div style='color:#888; font-style:italic;'>Bugün için kayıt yok.</div>";
      } else {
        items.forEach(it => {
          const card = document.createElement("div");
          card.style.cssText = "background:white; padding:15px; border-radius:10px; margin-bottom:10px; box-shadow:0 2px 5px rgba(0,0,0,0.05); border-left:4px solid #00796b; cursor:pointer;";
          card.innerHTML = `
            <div style="font-weight:700; font-size:15px; margin-bottom:5px;">${it.time ? `<span style="color:#00796b;">[${it.time}]</span> ` : ""}${it.title}</div>
            <div style="font-size:13px; color:#666;">${it.note || ""}</div>
          `;
          card.onclick = () => openEntryModal(it);
          div.appendChild(card);
        });
      }
      content.appendChild(div);
    }
  })();


}); // end DOMContentLoaded