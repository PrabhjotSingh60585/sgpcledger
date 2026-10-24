/**
 * SGPC Ledger - Electron Preload Script
 *
 * Context Bridge: Exposes ONLY narrowly scoped functions to the renderer.
 * Never expose unrestricted filesystem, shell, or IPC access.
 */

const { contextBridge, ipcRenderer } = require('electron');

// Allowed IPC channels - renderer can only send/receive on these
const ALLOWED_CHANNELS = new Set([
  'sgpc-app-version',
  'sgpc-app-config',
  'sgpc-desktop-config',
  'sgpc-ota-check',
  'sgpc-ota-apply',
  'sgpc-local-db-query',
  'sgpc-scan-document',
]);

// Validate that an IPC channel is allowed before forwarding
function isChannelAllowed(channel) {
  return ALLOWED_CHANNELS.has(channel);
}

contextBridge.exposeInMainWorld('sgpcApi', {
  /**
   * Get application version information
   */
  getAppVersion: () => ipcRenderer.invoke('sgpc-app-version'),

  /**
   * Get desktop configuration (mode, autoUpdate, autoFullScreen, cloudUrl)
   */
  getDesktopConfig: () => ipcRenderer.invoke('sgpc-desktop-config'),

  /**
   * Check for OTA updates from the cloud manifest
   */
  checkForUpdates: () => ipcRenderer.invoke('sgpc-ota-check'),

  /**
   * Apply an OTA patch (user-initiated)
   */
  applyOtaPatch: (patchPath, expectedSha512) =>
    ipcRenderer.invoke('sgpc-ota-apply', patchPath, expectedSha512),

  /**
   * Query local encrypted database (read-only for cached offline data)
   */
  queryLocalDb: (table, filters) => ipcRenderer.invoke('sgpc-local-db-query', table, filters),

  /** Scan a paper document using the Windows printer/scanner connected to this desktop. */
  scanDocument: () => ipcRenderer.invoke('sgpc-scan-document'),

  /**
   * Report a security event from the renderer
   */
  reportSecurityEvent: (eventType, details) =>
    ipcRenderer.send('sgpc-security-event', eventType, details),

  /**
   * Open external URL in default browser (safely)
   */
  openExternal: (url) => {
    const allowedHosts = ['sgpcledger.org', 'www.sgpcledger.org', 'firebaseapp.com', 'web.app'];
    try {
      const u = new URL(url);
      if (allowedHosts.includes(u.hostname) || u.hostname.endsWith('.sgpcledger.org')) {
        return ipcRenderer.invoke('sgpc-open-external', url);
      }
      throw new Error('URL not in allowed list');
    } catch (e) {
      return Promise.reject(e);
    }
  },
});

// Block all other IPC communication from renderer to main
ipcRenderer.removeAllListeners();

// Only allow specific invocations
const originalInvoke = ipcRenderer.invoke.bind(ipcRenderer);
ipcRenderer.invoke = (channel, ...args) => {
  if (!isChannelAllowed(channel)) {
    return Promise.reject(new Error(`IPC channel not allowed: ${channel}`));
  }
  return originalInvoke(channel, ...args);
};

// Only allow specific sends
const originalSend = ipcRenderer.send.bind(ipcRenderer);
ipcRenderer.send = (channel, ...args) => {
  if (channel !== 'sgpc-security-event') {
    return; // Silently block disallowed sends
  }
  return originalSend(channel, ...args);
};
