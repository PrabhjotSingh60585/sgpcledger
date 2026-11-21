const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPrinters: () => ipcRenderer.invoke('printer:list'),
  printDocument: (options) => ipcRenderer.invoke('printer:print', options),
  openExternal: (filePath) => ipcRenderer.invoke('file:open-external', filePath),
  getScanners: () => ipcRenderer.invoke('scanner:list'),
  scanDocument: (options) => ipcRenderer.invoke('scanner:scan', options),
  kickCashDrawer: (printerName) => ipcRenderer.invoke('cash-drawer:kick', printerName),
  checkOta: () => ipcRenderer.invoke('ota:check'),
  onDownloadCompleted: (callback) => {
    const handler = (event, fileInfo) => callback(fileInfo);
    ipcRenderer.on('download-completed', handler);
    return () => ipcRenderer.removeListener('download-completed', handler);
  },
});
