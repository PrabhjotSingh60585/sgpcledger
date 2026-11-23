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
  // Privileged Biometric Hardware & Offline Queue APIs
  testBiometricTcp: (ip, port, timeoutMs) =>
    ipcRenderer.invoke('biometric:test-tcp', { ip, port, timeoutMs }),
  pullBiometricTcp: (ip, port, timeoutMs, branchId) =>
    ipcRenderer.invoke('biometric:pull-tcp', { ip, port, timeoutMs, branchId }),
  getBiometricQueueStatus: () => ipcRenderer.invoke('biometric:queue-status'),
  flushBiometricQueue: (cloudUrl, apiKey, branchId) =>
    ipcRenderer.invoke('biometric:flush-queue', { cloudUrl, apiKey, branchId }),
  enqueueBiometricPunch: (punch) => ipcRenderer.invoke('biometric:enqueue-punch', punch),
});
