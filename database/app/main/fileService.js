const fs = require('fs');
const path = require('path');
const { dialog, app } = require('electron');

function getTodayFolder() {
  const today = new Date();
  const folderName = today.toISOString().slice(0, 10).replace(/-/g, '_');
  const basePath = path.join(app.getPath('userData'), 'days', folderName);

  if (!fs.existsSync(basePath)) {
    fs.mkdirSync(basePath, { recursive: true });
  }
  return basePath;
}

function copyFromPC() {
  const files = dialog.showOpenDialogSync({
    properties: ['openFile', 'multiSelections']
  });

  if (!files) return;

  const todayFolder = getTodayFolder();

  files.forEach(file => {
    const fileName = path.basename(file);
    const target = path.join(todayFolder, fileName);

    fs.copyFileSync(file, target);
  });
}

function createEmptyFile(type) {
  const todayFolder = getTodayFolder();
  let ext = 'txt';

  if (type === 'word') ext = 'docx';
  if (type === 'excel') ext = 'xlsx';

  const fileName = `Yeni_${Date.now()}.${ext}`;
  const filePath = path.join(todayFolder, fileName);

  fs.writeFileSync(filePath, '');
}

function importFromPast() {
  const basePath = path.join(app.getPath('userData'), 'days');

  const folders = fs.readdirSync(basePath);
  if (!folders.length) return;

  const selected = dialog.showOpenDialogSync({
    defaultPath: path.join(basePath, folders[0]),
    properties: ['openFile']
  });

  if (!selected) return;

  const todayFolder = getTodayFolder();
  const original = selected[0];
  const ext = path.extname(original);
  const base = path.basename(original, ext);

  const dateSuffix = new Date().toISOString().slice(0,10).replace(/-/g,'_');
  const newName = `${base}_${dateSuffix}${ext}`;

  fs.copyFileSync(original, path.join(todayFolder, newName));
}

module.exports = {
  copyFromPC,
  createEmptyFile,
  importFromPast
};
