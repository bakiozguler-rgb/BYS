const fileList = document.getElementById("fileList");
const folderList = document.getElementById("folderList");

const filesPanel = document.getElementById("filesPanel");
const foldersPanel = document.getElementById("foldersPanel");

const tabFiles = document.getElementById("tabFiles");
const tabFolders = document.getElementById("tabFolders");

const backBtn = document.getElementById("btnBackFolder");

let currentFolderPath = "";

// =======================
// TAB SWITCH
// =======================

tabFiles.onclick = () => {
  filesPanel.style.display = "block";
  foldersPanel.style.display = "none";
};

tabFolders.onclick = () => {
  filesPanel.style.display = "none";
  foldersPanel.style.display = "block";
  currentFolderPath = "";
  backBtn.style.display = "none";
  loadFolders();
};

// =======================
// DOSYA SİSTEMİ
// =======================

document.getElementById("btnAdd").onclick = async () => {
  await window.api.addFileFromPC();
  loadFiles();
};

async function loadFiles() {
  const files = await window.api.listTodayFiles();
  fileList.innerHTML = "";

  files.forEach((f) => {
    const li = document.createElement("li");
    li.textContent = f;
    li.ondblclick = () => window.api.openFile(f);
    fileList.appendChild(li);
  });
}

// =======================
// KLASÖR SİSTEMİ
// =======================

const confirmBtn = document.getElementById("confirmCreateFolder");
const newFolderInput = document.getElementById("newFolderName");

confirmBtn.onclick = async () => {
  const name = newFolderInput.value.trim();
  if (!name) return;

  await window.api.createFolder(currentFolderPath, name);
  newFolderInput.value = "";
  loadFolders();
};

async function loadFolders() {
  const folders = await window.api.listFolders(currentFolderPath);
  folderList.innerHTML = "";

  if (currentFolderPath !== "") {
    backBtn.style.display = "block";
  } else {
    backBtn.style.display = "none";
  }

  folders.forEach((f) => {
    const li = document.createElement("li");
    li.textContent = f.name;

    li.onclick = () => {
      currentFolderPath = f.path;
      loadFolders();
    };

    folderList.appendChild(li);
  });
}

backBtn.onclick = () => {
  if (!currentFolderPath) return;

  const parts = currentFolderPath.split("/").filter(p => p);
  parts.pop();
  currentFolderPath = parts.join("/");

  loadFolders();
};

// =======================

loadFiles();