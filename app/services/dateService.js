const fs = require('fs');
const path = require('path');

const DAYS_PATH = path.join(process.cwd(), 'data', 'days');

function formatDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}_${m}_${d}`;
}

function ensureTodayFolder() {
  const today = formatDate();
  const todayPath = path.join(DAYS_PATH, today);

  if (!fs.existsSync(DAYS_PATH)) {
    fs.mkdirSync(DAYS_PATH, { recursive: true });
  }

  if (!fs.existsSync(todayPath)) {
    fs.mkdirSync(todayPath);
  }

  return {
    dateKey: today,
    path: todayPath
  };
}

function listDays() {
  if (!fs.existsSync(DAYS_PATH)) return [];
  return fs.readdirSync(DAYS_PATH).sort().reverse();
}

module.exports = {
  formatDate,
  ensureTodayFolder,
  listDays
};
