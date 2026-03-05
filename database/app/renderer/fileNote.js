let currentFile = null;
let saveTimer = null;

window.api.onFileNoteInit(async ({ fileName }) => {
  currentFile = fileName;

  const title = document.getElementById("title");
  const note = document.getElementById("note");

  title.textContent = "📄 " + fileName + " – Notlar";

  note.value = await window.api.readFileNote(fileName);

  note.addEventListener("input", () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      window.api.saveFileNote(fileName, note.value);
    }, 500);
  });
});
