const { contextBridge, ipcRenderer } = require('electron');

// Expose a minimal allow-listed POS bridge API. Never expose ipcRenderer,
// arbitrary channel names, filesystem access, or terminal credentials.
contextBridge.exposeInMainWorld('sgpcPosBridge', Object.freeze({
  getStatus: () => ipcRenderer.invoke('pos:bridge-status'),
}));
