const fs = require('fs');
const path = require('path');
const { ensureTodayFolder } = require('./dateService');

function getTodayFiles() {
  const { path: todayPath } = ensureTodayFolder();
  return fs.readdirSync(todayPath);
}

module.exports = {
  getTodayFiles
};
