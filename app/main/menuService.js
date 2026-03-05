const { Menu } = require('electron');
const fileService = require('./fileService');

function createMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        {
          label: 'Dosya Ekle',
          submenu: [
            {
              label: 'Bilgisayardan Ekle',
              click: () => fileService.copyFromPC()
            },
            {
              label: 'Geçmişten Al',
              click: () => fileService.importFromPast()
            },
            {
              label: 'Word',
              click: () => fileService.createEmptyFile('word')
            },
            {
              label: 'Excel',
              click: () => fileService.createEmptyFile('excel')
            },
            {
              label: 'Txt',
              click: () => fileService.createEmptyFile('txt')
            }
          ]
        },
        { role: 'quit' }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { createMenu };
