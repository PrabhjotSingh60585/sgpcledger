const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPrinters: () => ipcRenderer.invoke('printer:list'),
  printDocument: (options) => ipcRenderer.invoke('printer:print', options),
  openExternal: (filePath) => ipcRenderer.invoke('file:open-external', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('file:show-in-folder', filePath),
  readFileForPreview: (filePath) => ipcRenderer.invoke('file:preview-read', filePath),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  downloadUrl: (url) => ipcRenderer.invoke('file:download-url', url),
  getScanners: () => ipcRenderer.invoke('scanner:list'),
  scanDocument: (options) => ipcRenderer.invoke('scanner:scan', options),
  kickCashDrawer: (printerName) => ipcRenderer.invoke('cash-drawer:kick', printerName),
  checkOta: () => ipcRenderer.invoke('ota:check'),
  startOtaDownload: (info) => ipcRenderer.invoke('ota:start-download', info),
  installOtaNow: () => ipcRenderer.invoke('ota:install-now'),
  installOtaLater: () => ipcRenderer.invoke('ota:install-later'),
  onOtaAvailable: (callback) => {
    const handler = (event, info) => callback(info);
    ipcRenderer.on('ota:update-available', handler);
    return () => ipcRenderer.removeListener('ota:update-available', handler);
  },
  onOtaProgress: (callback) => {
    const handler = (event, progressInfo) => callback(progressInfo);
    ipcRenderer.on('ota:download-progress', handler);
    return () => ipcRenderer.removeListener('ota:download-progress', handler);
  },
  onDownloadProgress: (callback) => {
    const handler = (event, progressInfo) => callback(progressInfo);
    ipcRenderer.on('download-progress', handler);
    return () => ipcRenderer.removeListener('download-progress', handler);
  },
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
