const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('splashAPI', {
  onInitProgress: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('splash:init-progress', handler);
    return () => ipcRenderer.removeListener('splash:init-progress', handler);
  },
  retryEngine: () => ipcRenderer.send('splash:retry'),
  openDiagnostics: () => ipcRenderer.send('splash:diagnostics'),
  skipVisualEffects: () => ipcRenderer.send('splash:skip-effects'),
});
