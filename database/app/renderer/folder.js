const folderList = document.getElementById("folderList");
const btnCreate = document.getElementById("btnCreateFolder");

let currentPath = "";

async function loadFolders() {
  const folders = await window.api.listFolders(currentPath);
  folderList.innerHTML = "";

  folders.forEach(f => {
    const li = document.createElement("li");
    li.textContent = f.name;

    li.onclick = () => {
      currentPath = f.path;
      loadFolders();
    };

    folderList.appendChild(li);
  });
}

btnCreate.onclick = async () => {
  const name = prompt("Klasör adı:");
  if (!name) return;

  const tagsInput = prompt("Etiketler (virgülle):");
  const tags = tagsInput
    ? tagsInput.split(",").map(t => t.trim())
    : [];

  await window.api.createFolder(currentPath, name, tags);
  loadFolders();
};

loadFolders();
