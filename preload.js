const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  // Desktop Identity & Diagnostics
  getDesktopInfo: () => ipcRenderer.invoke('desktop:get-info'),
  runDiagnostics: () => ipcRenderer.invoke('desktop:diagnostics'),
  openPublicWebsite: () => ipcRenderer.invoke('desktop:open-public-website'),
  openExternalUrl: (url) => ipcRenderer.invoke('desktop:open-external-url', String(url || '')),
  googleIntegrationRequest: (request) => ipcRenderer.invoke('desktop:google-api-request', request || {}),
  openDownloadPage: () => ipcRenderer.invoke('desktop:open-download-page'),
  openWorkspaceWindow: (routePath, displayId) => ipcRenderer.invoke('desktop:open-workspace-window', routePath, displayId),
  listDisplays: () => ipcRenderer.invoke('desktop:list-displays'),
  listWorkspaceWindows: () => ipcRenderer.invoke('desktop:list-windows'),
  focusWorkspaceWindow: (windowId) => ipcRenderer.invoke('desktop:focus-window', windowId),
  toggleFullScreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  setFullScreen: (active) => ipcRenderer.invoke('desktop:set-fullscreen', Boolean(active)),
  setZoomFactor: (factor) => ipcRenderer.invoke('desktop:set-zoom', Number(factor)),
  getAutoLaunch: () => ipcRenderer.invoke('desktop:get-auto-launch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('desktop:set-auto-launch', Boolean(enabled)),
  getMainMenuCommands: () => ipcRenderer.invoke('desktop:main-menu-list'),
  runMainMenuCommand: (id) => ipcRenderer.invoke('desktop:main-menu-run', id),
  getDownloadFolder: () => ipcRenderer.invoke('desktop:get-download-folder'),
  chooseDownloadFolder: () => ipcRenderer.invoke('desktop:choose-download-folder'),
  showNotification: (payload) => ipcRenderer.invoke('desktop:notify', payload),
  setAppLocked: (locked) => ipcRenderer.invoke('desktop:set-locked', Boolean(locked)),

  // Encrypted Local Backups
  createEncryptedBackup: (payload) => ipcRenderer.invoke('desktop:backup-create', payload),
  listLocalBackups: () => ipcRenderer.invoke('desktop:backup-list'),
  restoreLocalBackup: (fileName) => ipcRenderer.invoke('desktop:backup-restore', fileName),

  // Native TallyPrime HTTP/XML Bridge (127.0.0.1:9000)
  tallyPing: (opts) => ipcRenderer.invoke('tally:ping', opts || {}),
  tallyGetCompanies: (opts) => ipcRenderer.invoke('tally:get-companies', opts || {}),
  tallyFetchMasters: (opts) => ipcRenderer.invoke('tally:fetch-masters', opts || {}),
  tallyFetchVouchers: (opts) => ipcRenderer.invoke('tally:fetch-vouchers', opts || {}),
  tallyPushVoucher: (opts) => ipcRenderer.invoke('tally:push-voucher', opts || {}),
  tallyVerifyVoucher: (opts) => ipcRenderer.invoke('tally:verify-voucher', opts || {}),

  // Printing & PDF Services
  getPrinters: () => ipcRenderer.invoke('printer:list'),
  printDocument: (options) => ipcRenderer.invoke('printer:print', options),
  printToPdf: (options) => ipcRenderer.invoke('printer:print-to-pdf', options),
  showInFolder: (filePath) => ipcRenderer.invoke('file:show-in-folder', filePath),
  spreadsheetAction: (action, options) => ipcRenderer.invoke('spreadsheet:action', action, options),
  readFileForPreview: (filePath) => ipcRenderer.invoke('file:preview-read', filePath),
  openWorkbookInExcel: (options) => ipcRenderer.invoke('file:open-workbook-in-excel', options),
  openGoogleSpreadsheet: (id) => ipcRenderer.invoke('file:open-google-spreadsheet', id),
  getScanners: () => ipcRenderer.invoke('scanner:list'),
  scanDocument: (options) => ipcRenderer.invoke('scanner:scan', options),
  kickCashDrawer: (printerName) => ipcRenderer.invoke('cash-drawer:kick', printerName),

  // Cloud OTA Updates
  checkOta: () => ipcRenderer.invoke('ota:check'),
  checkOtaInteractive: () => ipcRenderer.invoke('ota:check-cloud'),
  startOtaDownload: (info) => ipcRenderer.invoke('ota:start-download', info),
  installOtaNow: () => ipcRenderer.invoke('ota:install-now'),
  installOtaLater: () => ipcRenderer.invoke('ota:install-later'),
  onOtaAvailable: (callback) => {
    const handler = (_event, info) => callback(info);
    ipcRenderer.on('ota:update-available', handler);
    return () => ipcRenderer.removeListener('ota:update-available', handler);
  },
  onOtaProgress: (callback) => {
    const handler = (_event, progressInfo) => callback(progressInfo);
    ipcRenderer.on('ota:download-progress', handler);
    return () => ipcRenderer.removeListener('ota:download-progress', handler);
  },
  onDesktopCommand: (callback) => {
    const handler = (_event, cmd) => callback(cmd);
    ipcRenderer.on('desktop:command', handler);
    return () => ipcRenderer.removeListener('desktop:command', handler);
  },
  onDownloadCompleted: (callback) => {
    const handler = (_event, fileInfo) => callback(fileInfo);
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
