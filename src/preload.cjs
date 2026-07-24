const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petDesktop', {
  dragStart: point => ipcRenderer.send('drag-start', point),
  dragMove: point => ipcRenderer.send('drag-move', point),
  dragEnd: () => ipcRenderer.send('drag-end'),
  petClick: () => ipcRenderer.send('pet-click'),
  petDoubleClick: () => ipcRenderer.send('pet-double-click'),
  showMenu: () => ipcRenderer.send('show-menu'),
  onState: callback => ipcRenderer.on('pet-state', (_event, state) => callback(state)),
  onSettings: callback => ipcRenderer.on('pet-settings', (_event, settings) => callback(settings))
});
