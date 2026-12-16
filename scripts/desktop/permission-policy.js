'use strict';

const ALLOWED_DESKTOP_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'notifications',
  'clipboard-sanitized-write',
  'clipboard-read',
  'fullscreen',
  'display-capture',
  'hid',
  'serial',
  'usb',
]);

function isTrustedAppOrigin(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') return true;
    if (parsed.protocol === 'https:') {
      return parsed.hostname === 'sgpcledger.org' || parsed.hostname === 'www.sgpcledger.org';
    }
    if (parsed.protocol === 'http:') {
      return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    }
    return false;
  } catch {
    return false;
  }
}

function isAllowedDesktopPermission({ permission, requestingUrl, webContentsUrl, isTrustedWebContents = true, isMainFrame = true }) {
  if (!isTrustedWebContents) return false;
  if (!ALLOWED_DESKTOP_PERMISSIONS.has(String(permission || ''))) return false;
  const targetUrl = requestingUrl || webContentsUrl || '';
  if (!isTrustedAppOrigin(targetUrl)) return false;
  // Never grant microphone/camera/device access to cross-origin or sub-frame embeds.
  if (permission === 'media' && isMainFrame === false) {
    return isTrustedAppOrigin(requestingUrl) && isTrustedAppOrigin(webContentsUrl);
  }
  return true;
}

module.exports = {
  ALLOWED_DESKTOP_PERMISSIONS,
  isTrustedAppOrigin,
  isAllowedDesktopPermission,
};
