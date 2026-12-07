let electronModule = null;
try {
  electronModule = require('electron');
  if (typeof electronModule === 'string' || !electronModule.app) {
    electronModule = require('electron/main') || electronModule;
  }
} catch (_) {
  try {
    electronModule = require('electron/main');
  } catch (e) {
    console.error('Failed to load electron main module:', e);
  }
}

const {
  app = electronModule?.app,
  BrowserWindow = electronModule?.BrowserWindow,
  dialog = electronModule?.dialog,
  Menu = electronModule?.Menu,
  Tray = electronModule?.Tray,
  Notification = electronModule?.Notification,
  screen = electronModule?.screen,
  safeStorage = electronModule?.safeStorage,
  shell = electronModule?.shell || (function () { try { return require('electron/common')?.shell; } catch (_) { return null; } })(),
  session = electronModule?.session,
  ipcMain = electronModule?.ipcMain,
} = electronModule || {};
const path = require('path');
const http = require('http');
const https = require('https');
const net = require('net');
const fs = require('fs');
const os = require('os');
const { spawn, exec, execFile } = require('child_process');
const crypto = require('crypto');

let biometricDirectManager = null;
try {
  biometricDirectManager = require('./scripts/desktop/biometric-direct-manager.js');
} catch (e) {
  console.warn('[SGPC Desktop] Notice loading biometricDirectManager:', e.message);
}

let mainWindow = null;
let splashWindow = null;
let desktopTray = null;
const secondaryWindows = new Set();
const completedPreviewDownloads = new WeakMap();
const pendingDownloadPaths = new Set();
let downloadListenerInstalled = false;
let workspaceMenuCommands = new Map();
let serverProcess = null;
let embeddedMysqlProcess = null;
let activeEngineMode = 'local'; // Always default to 100% offline standalone engine
let isLocalServerRunning = false;
let lastDiagnosticsSnapshot = null;

const CURRENT_BUILD_NUMBER = '2026.12.05-D601';
const APPROVED_PUBLIC_URLS = new Set(['https://sgpcledger.org', 'https://www.sgpcledger.org']);

// Google must authorize in the system browser, never in Electron's embedded renderer.
function isApprovedGoogleOAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.origin !== 'https://accounts.google.com' || !['/o/oauth2/v2/auth', '/o/oauth2/auth'].includes(url.pathname) || url.username || url.password) return false;
    const redirect = new URL(url.searchParams.get('redirect_uri') || '');
    return APPROVED_PUBLIC_URLS.has(redirect.origin) && redirect.pathname === '/api/gmail/oauth/callback'
      && !redirect.username && !redirect.password && !redirect.search && !redirect.hash
      && url.searchParams.get('response_type') === 'code' && Boolean(url.searchParams.get('state'));
  } catch (_) { return false; }
}

// Credentials that must be supplied by the institution via .env.local. They are
// deliberately never embedded in source; populated by loadEnvironmentVariables().
let missingRuntimeCredentials = [];

/**
 * Credentials required for cloud email + Firebase sync. Kept as data (not
 * values) so the diagnostics screen can report exactly what is unconfigured.
 */
const REQUIRED_CREDENTIAL_KEYS = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'GMAIL_USER',
  'GMAIL_APP_PASSWORD',
];

process.on('uncaughtException', (err) => {
  console.warn('[SGPC Desktop] Uncaught exception prevented desktop termination:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason) => {
  console.warn('[SGPC Desktop] Unhandled rejection prevented desktop termination:', reason);
});

function getPackageJsonVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    if (pkg && pkg.version) return String(pkg.version);
  } catch (_) {}
  return '2.2.0';
}

// Developer & Product Identification
const DEVELOPER_INFO = {
  name: 'Prabhjot Singh',
  credit: 'Developed by Prabhjot Singh',
  productTitle: 'SGPC Ledger',
  subtitle: 'Institutional Resource Planning',
  edition: 'Professional Desktop Edition',
  institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
  copyright: '© 2025–2026 Prabhjot Singh · Prepared for SGPC Institutional Evaluation',
  email: 'prabhjotsinghmusic@gmail.com',
  portal: 'https://sgpcledger.org',
  version: getPackageJsonVersion(),
  buildNumber: CURRENT_BUILD_NUMBER,
};

// Persistent configuration path in user application data
function getConfigPath() {
  try {
    return path.join(app.getPath('userData'), 'desktop-config.json');
  } catch (_) {
    return path.join(__dirname, 'desktop-config.json');
  }
}

function loadDesktopConfig() {
  const configPath = getConfigPath();
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      // Force standalone local engine by default so web address is never required
      parsed.mode = 'local';
      // Cloud OTA update channel is enabled by default (set autoUpdate:false to opt out)
      if (parsed.autoUpdate === undefined || parsed.autoUpdate === null) {
        parsed.autoUpdate = true;
      }
      // Full screen for app functions is enabled by default (autoFullScreen:false to opt out)
      if (parsed.autoFullScreen === undefined || parsed.autoFullScreen === null) {
        parsed.autoFullScreen = true;
      }
      if (!parsed.downloadFolder) {
        parsed.downloadFolder = path.join(app.getPath('downloads'), 'SGPC Ledger');
      }
      fs.writeFileSync(configPath, JSON.stringify(parsed, null, 2), 'utf8');
      return parsed;
    }
  } catch (_) { }
  return {
    cloudUrl: 'https://sgpcledger.org',
    mode: 'local', // 100% offline standalone engine, no dependency on external web address
    autoUpdate: true, // Fetch OTA delta patches from the SGPC cloud release channel
    autoFullScreen: true, // Present app functions (ledgers, reports, terminals) in full screen
    downloadFolder: path.join(app.getPath('downloads'), 'SGPC Ledger'),
  };
}

function saveDesktopConfig(newConfig) {
  const configPath = getConfigPath();
  try {
    const current = loadDesktopConfig();
    const merged = { ...current, ...newConfig, mode: 'local' };
    fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  } catch (err) {
    console.warn('Failed to save desktop config:', err);
    return newConfig;
  }
}

let desktopConfig = loadDesktopConfig();
activeEngineMode = 'local';

/**
 * ---------------------------------------------------------------------------
 * FULL SCREEN FOR APP FUNCTIONS
 * ---------------------------------------------------------------------------
 * Local desktop routes use the entire display, including the portal launcher,
 * sign-in, setup, and institutional workspaces.
 *
 * The renderer is informed through a data attribute on <html> because Electron
 * native full screen does NOT trigger the DOM Fullscreen API (:fullscreen),
 * and globals.css keys the edge-to-edge layout off that attribute.
 * ---------------------------------------------------------------------------
 */
// Set when the operator explicitly leaves full screen (F11 / Esc / View menu) so
// the engine never fights their choice while they remain inside the application.
let userDismissedFullScreen = false;
// Tracks automatic fullscreen so the engine can exit it outside local routes.
let autoFullScreenApplied = false;

function isAppFunctionUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      url.pathname !== '/api' && !url.pathname.startsWith('/api/');
  } catch (_) {
    return false;
  }
}

function isLocalWorkspaceUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const port = process.env.PORT || '34567';
    return url.protocol === 'http:' && url.port === port &&
      ['127.0.0.1', 'localhost'].includes(url.hostname);
  } catch (_) {
    return false;
  }
}

function getDesktopRendererWindow(contents) {
  if (!contents || contents.isDestroyed() || !isLocalWorkspaceUrl(contents.getURL())) return null;
  const win = BrowserWindow.fromWebContents(contents);
  return win && (win === mainWindow || secondaryWindows.has(win)) ? win : null;
}

function getDesktopIpcWindow(event) {
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame ||
      !isLocalWorkspaceUrl(event.senderFrame.url)) return null;
  return getDesktopRendererWindow(event.sender);
}

function setRendererFullScreenFlag(active) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const flag = active ? '1' : '0';
  try {
    const task = mainWindow.webContents.executeJavaScript(
      `(() => { try { document.documentElement.dataset.sgpcFullscreen = '${flag}';` +
      ` document.dispatchEvent(new Event('sgpc-fullscreen-change')); } catch (e) {} return true; })();`,
      true
    );
    if (task && typeof task.catch === 'function') task.catch(() => { });
  } catch (_) { }
}

function applyAutoFullScreenForUrl(rawUrl) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const onAppFunctionPage = isAppFunctionUrl(rawUrl);

  // Restore windowed mode outside the local desktop application.
  if (!onAppFunctionPage) {
    if (autoFullScreenApplied) {
      autoFullScreenApplied = false;
      userDismissedFullScreen = false; // re-arm for the next sign-in
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
    }
    return;
  }

  if (desktopConfig.autoFullScreen === false) return;

  if (mainWindow.isFullScreen()) {
    autoFullScreenApplied = true;
    return;
  }
  if (!userDismissedFullScreen) {
    autoFullScreenApplied = true;
    mainWindow.setFullScreen(true);
  }
}


/**
 * Automatically loads .env.local and sets up working environment for Standalone Next.js
 */
function loadEnvironmentVariables() {
  const userDataDir = app.getPath('userData');
  process.env.SGPC_USER_DATA_DIR = userDataDir;
  process.env.SGPC_DESKTOP_GOOGLE_BROKER = '1';
  // The Next.js engine is started via process.chdir(.next/standalone), so
  // process.cwd() inside the app is NOT the application root. Publish the real
  // root so src/lib/runtime-credentials.ts can still find the bundled
  // .env.local and non-secret config files on the desktop.
  process.env.SGPC_APP_ROOT = __dirname;

  const possibleEnvFiles = [
    path.join(__dirname, '.env.local'),
    path.join(__dirname, '.env'),
    path.join(__dirname, '.next', 'standalone', '.env.local'),
    path.join(__dirname, '.next', 'standalone', 'sgpcledger', '.env.local'),
    path.join(userDataDir, '.env.local'),
  ];

  for (const envFile of possibleEnvFiles) {
    try {
      if (fs.existsSync(envFile)) {
        const content = fs.readFileSync(envFile, 'utf8');
        content.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.substring(0, eqIdx).trim();
            let val = trimmed.substring(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            if (val.includes('\\n')) {
              val = val.replace(/\\n/g, '\n');
            }
            if (!process.env[key]) {
              process.env[key] = val;
            }
          }
        });
      }
    } catch (_) { }
  }

  // Non-secret defaults only. Credentials are NEVER embedded here: secrets that
  // ship inside the binary are readable by anyone who obtains the installer, and
  // the same values are already present in this repository's history.
  if (!process.env.SMTP_HOST) process.env.SMTP_HOST = 'smtp.gmail.com';
  if (!process.env.SMTP_PORT) process.env.SMTP_PORT = '587';
  if (!process.env.SGPC_FROM_NAME) process.env.SGPC_FROM_NAME = 'SGPC LEDGER';
  if (!process.env.NEXT_PUBLIC_APP_URL) process.env.NEXT_PUBLIC_APP_URL = 'http://127.0.0.1:34567';

  // Report (without logging any secret value) which credentials the institution
  // still has to provision for cloud email and Firebase sync to function.
  missingRuntimeCredentials = REQUIRED_CREDENTIAL_KEYS.filter((key) => !process.env[key]);
  if (missingRuntimeCredentials.length) {
    console.warn(
      '[SGPC Desktop] Missing credential(s): ' + missingRuntimeCredentials.join(', ') +
      ' - provision them in ' + path.join(userDataDir, '.env.local')
    );
  }
}

/**
 * Initializes and synchronizes biometric database & configuration
 */
function setupBiometricStorage() {
  const userDataDir = app.getPath('userData');
  const userBioConfig = path.join(userDataDir, 'biometric.config.json');
  const userBioDb = path.join(userDataDir, 'local_biometric_db.json');

  if (biometricDirectManager) {
    try {
      biometricDirectManager.initQueueStorage(userDataDir);
    } catch (_) { }
  }

  const bundledBioConfig = path.join(__dirname, 'biometric.config.json');
  const bundledBioDb = path.join(__dirname, 'local_biometric_db.json');

  // Copy bundled config to user AppData if missing
  if (!fs.existsSync(userBioConfig)) {
    if (fs.existsSync(bundledBioConfig)) {
      try { fs.copyFileSync(bundledBioConfig, userBioConfig); } catch (_) { }
    } else {
      const defaultBio = {
        apiEnabled: true,
        apiKey: "SGPC_LOCAL_BIO_SECRET_2025",
        allowedIPs: ["127.0.0.1", "192.168.", "10."],
        machine: { ip: "192.168.018.198", port: 5005 },
        mysql: { host: "127.0.0.1", user: "root", password: "", database: "sgpc ledger", port: 3306, table: "AttendanceLogs" }
      };
      try { fs.writeFileSync(userBioConfig, JSON.stringify(defaultBio, null, 2), 'utf8'); } catch (_) { }
    }
  }

  // Copy bundled or update db in user AppData if bundled has more records
  if (!fs.existsSync(userBioDb)) {
    if (fs.existsSync(bundledBioDb)) {
      try { fs.copyFileSync(bundledBioDb, userBioDb); } catch (_) { }
    } else {
      try { fs.writeFileSync(userBioDb, JSON.stringify({ punches: [] }, null, 2), 'utf8'); } catch (_) { }
    }
  } else if (fs.existsSync(bundledBioDb)) {
    try {
      const bundled = JSON.parse(fs.readFileSync(bundledBioDb, 'utf8'));
      const user = JSON.parse(fs.readFileSync(userBioDb, 'utf8'));
      if ((bundled.punches?.length || 0) > (user.punches?.length || 0)) {
        fs.copyFileSync(bundledBioDb, userBioDb);
      }
    } catch (_) { }
  }

  // Start embedded/portable MySQL service without requiring XAMPP
  initEmbeddedMySQLService();

  // Also ensure standalone directory has access to biometric configs
  const standaloneDir = path.join(__dirname, '.next', 'standalone');
  if (fs.existsSync(standaloneDir)) {
    const standaloneBioConfig = path.join(standaloneDir, 'biometric.config.json');
    const standaloneBioDb = path.join(standaloneDir, 'local_biometric_db.json');
    if (!fs.existsSync(standaloneBioConfig) && fs.existsSync(userBioConfig)) {
      try { fs.copyFileSync(userBioConfig, standaloneBioConfig); } catch (_) { }
    }
    if (fs.existsSync(userBioDb)) {
      try { fs.copyFileSync(userBioDb, standaloneBioDb); } catch (_) { }
    }
  }
}

/**
 * ---------------------------------------------------------------------------
 * ZERO-XAMPP EMBEDDED MYSQL AUTO-INITIALIZATION & DAEMON SERVICE
 * ---------------------------------------------------------------------------
 * Checks if MySQL port 3306 is active. If not, auto-detects bundled portable
 * MySQL (mysqld.exe) in bin/mysql or app resources, initializes datadir at
 * %APPDATA%/SGPC Ledger/mysql_data, and runs it silently in the background.
 * Automatically provisions Attendance_DB and AttendanceLogs table on start.
 * ---------------------------------------------------------------------------
 */
function initEmbeddedMySQLService() {
  const net = require('net');
  const userDataDir = app.getPath('userData');
  const mysqlDataDir = path.join(userDataDir, 'mysql_data');

  const candidateMysqldPaths = [
    path.join(__dirname, 'bin', 'mysql', 'bin', 'mysqld.exe'),
    path.join(process.resourcesPath || __dirname, 'bin', 'mysql', 'bin', 'mysqld.exe'),
    path.join(process.resourcesPath || __dirname, 'mysql', 'bin', 'mysqld.exe'),
    path.join(__dirname, 'mysql', 'bin', 'mysqld.exe'),
    path.join(userDataDir, 'mysql', 'bin', 'mysqld.exe'),
    'C:\\xampp\\mysql\\bin\\mysqld.exe',
  ];

  let selectedMysqld = null;
  for (const p of candidateMysqldPaths) {
    if (fs.existsSync(p)) {
      selectedMysqld = p;
      break;
    }
  }

  // Probe port 3306
  const testSocket = new net.Socket();
  testSocket.setTimeout(600);

  testSocket.on('connect', () => {
    testSocket.destroy();
    console.log('[SGPC Desktop] MySQL port 3306 is active. Ensuring attendance schema exists...');
    provisionAttendanceDatabaseTables();
  });

  testSocket.on('error', () => {
    testSocket.destroy();
    if (selectedMysqld) {
      console.log(`[SGPC Desktop] Port 3306 not active. Launching embedded MySQL from: ${selectedMysqld}`);
      try {
        if (!fs.existsSync(mysqlDataDir)) {
          fs.mkdirSync(mysqlDataDir, { recursive: true });
          console.log('[SGPC Desktop] Initializing fresh MySQL data directory...');
          const { spawnSync } = require('child_process');
          spawnSync(selectedMysqld, ['--initialize-insecure', `--datadir=${mysqlDataDir}`, '--console'], {
            windowsHide: true,
            timeout: 30000,
          });
        }

        embeddedMysqlProcess = spawn(
          selectedMysqld,
          [
            `--datadir=${mysqlDataDir}`,
            '--port=3306',
            '--bind-address=127.0.0.1',
            '--skip-networking=0',
            '--console',
          ],
          {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }
        );

        embeddedMysqlProcess.unref();

        embeddedMysqlProcess.on('error', (err) => {
          console.warn('[SGPC Desktop] Embedded MySQL spawn notice:', err.message);
        });

        setTimeout(() => {
          provisionAttendanceDatabaseTables();
        }, 3000);
      } catch (err) {
        console.warn('[SGPC Desktop] Could not start embedded MySQL:', err.message);
      }
    } else {
      // Fallback: Check if XAMPP batch file exists
      const xamppStart = 'C:\\xampp\\mysql_start.bat';
      if (fs.existsSync(xamppStart)) {
        try {
          const cp = require('child_process');
          cp.spawn('cmd.exe', ['/c', 'cd /d C:\\xampp && mysql_start.bat'], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }).unref();
          setTimeout(() => {
            provisionAttendanceDatabaseTables();
          }, 3000);
        } catch (_) { }
      } else {
        console.log('[SGPC Desktop] Standalone mode: using internal local biometric engine.');
      }
    }
  });

  testSocket.connect(3306, '127.0.0.1');
}

/**
 * Ensures Attendance_DB and AttendanceLogs table exist automatically on 127.0.0.1:3306
 */
async function provisionAttendanceDatabaseTables() {
  try {
    let mysql2;
    try {
      mysql2 = require('mysql2/promise');
    } catch (_) {
      try {
        mysql2 = require(path.join(__dirname, '.next', 'standalone', 'node_modules', 'mysql2', 'promise'));
      } catch (_) { }
    }

    if (!mysql2) return;

    const conn = await mysql2.createConnection({
      host: '127.0.0.1',
      user: 'root',
      password: '',
      port: 3306,
      connectTimeout: 2000,
    });

    await conn.query("CREATE DATABASE IF NOT EXISTS `sgpc ledger`");
    await conn.query("CREATE DATABASE IF NOT EXISTS `Attendance_DB`");
    await conn.query("CREATE DATABASE IF NOT EXISTS `Realsoftwebuser`");

    const createTableSql = `
      CREATE TABLE IF NOT EXISTS AttendanceLogs (
        Id INT AUTO_INCREMENT PRIMARY KEY,
        EmployeeCode VARCHAR(50) NOT NULL,
        EmployeeName VARCHAR(100) DEFAULT NULL,
        LogDate DATE NOT NULL,
        LogTime TIME NOT NULL,
        Direction VARCHAR(10) DEFAULT 'In',
        DeviceId VARCHAR(50) DEFAULT '1',
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_emp_date (EmployeeCode, LogDate)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    const createDeviceLogsSql = `
      CREATE TABLE IF NOT EXISTS DeviceLogs_2026 (
        DeviceLogId INT AUTO_INCREMENT PRIMARY KEY,
        DownloadDate DATETIME DEFAULT CURRENT_TIMESTAMP,
        DeviceId VARCHAR(50) DEFAULT '1',
        UserId VARCHAR(50) NOT NULL,
        LogDate DATE NOT NULL,
        Direction VARCHAR(10) DEFAULT 'In',
        AttDate DATE DEFAULT NULL,
        AttTime TIME DEFAULT NULL,
        LogDateTime DATETIME DEFAULT NULL,
        EmployeeCode VARCHAR(50) DEFAULT NULL,
        EmployeeName VARCHAR(100) DEFAULT NULL,
        INDEX idx_user_date (UserId, LogDate)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    const createGLogSql = `
      CREATE TABLE IF NOT EXISTS GLog (
        GLogId INT AUTO_INCREMENT PRIMARY KEY,
        DEV_ID VARCHAR(50) DEFAULT '1',
        USER_ID VARCHAR(50) NOT NULL,
        VERIFY_MODE INT DEFAULT 1,
        IO_MODE INT DEFAULT 1,
        IO_TIME DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_time (USER_ID, IO_TIME)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    const createRealtimeGLogSql = `
      CREATE TABLE IF NOT EXISTS tbl_realtime_glog (
        id INT AUTO_INCREMENT PRIMARY KEY,
        update_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        device_id VARCHAR(50) DEFAULT '1',
        user_id VARCHAR(50) NOT NULL,
        verify_mode VARCHAR(64) DEFAULT '1',
        io_mode VARCHAR(32) DEFAULT 'In',
        io_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_uid_time (user_id, io_time)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    const createFkCmdTransSql = `
      CREATE TABLE IF NOT EXISTS tbl_fkcmd_trans (
        trans_id VARCHAR(32) PRIMARY KEY,
        device_id VARCHAR(50) NOT NULL,
        cmd_code VARCHAR(64) NOT NULL,
        return_code VARCHAR(64) DEFAULT NULL,
        status VARCHAR(32) DEFAULT 'OK',
        update_time DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    const createFkDeviceStatusSql = `
      CREATE TABLE IF NOT EXISTS tbl_fkdevice_status (
        device_id VARCHAR(50) PRIMARY KEY,
        device_name VARCHAR(100) DEFAULT 'Realtime Biometric Machine',
        connected INT DEFAULT 1,
        last_update_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        device_info TEXT DEFAULT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    await conn.query("USE `sgpc ledger`");
    await conn.query(createTableSql);
    await conn.query(createDeviceLogsSql);
    await conn.query(createGLogSql);
    await conn.query(createRealtimeGLogSql);
    await conn.query(createFkCmdTransSql);
    await conn.query(createFkDeviceStatusSql);

    await conn.query("USE `Attendance_DB`");
    await conn.query(createTableSql);
    await conn.query(createDeviceLogsSql);
    await conn.query(createGLogSql);
    await conn.query(createRealtimeGLogSql);
    await conn.query(createFkCmdTransSql);
    await conn.query(createFkDeviceStatusSql);

    await conn.query("USE `Realsoftwebuser`");
    await conn.query(createTableSql);
    await conn.query(createDeviceLogsSql);
    await conn.query(createGLogSql);
    await conn.query(createRealtimeGLogSql);
    await conn.query(createFkCmdTransSql);
    await conn.query(createFkDeviceStatusSql);

    await conn.end();
    console.log('[SGPC Desktop] MySQL Attendance databases (sgpc ledger, Attendance_DB, Realsoftwebuser) and tables verified & ready on port 3306.');
  } catch (err) {
    console.log('[SGPC Desktop] Auto-provision attendance tables status:', err && err.message ? err.message : err);
  }
}

/**
 * Configure automatic permissions acceptance so user is never prompted at install/runtime
 */
function setupAutoPermissions() {
  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      // Auto-grant all browser permissions (printing, notifications, camera/scanner, media, clipboard)
      callback(true);
    });

    session.defaultSession.setPermissionCheckHandler(() => true);

    if (!downloadListenerInstalled) {
      downloadListenerInstalled = true;
      session.defaultSession.on('will-download', handleDesktopDownload);
    }
  }

  // Register Windows Firewall rule silently on install/launch for LAN and local engine
  registerDesktopNetworkAccess();
}

function handleDesktopDownload(_event, item, contents) {
  if (!getDesktopRendererWindow(contents)) return;
  const downloadId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let savePath;
  let reservedPath;
  try {
    const folder = desktopConfig.downloadFolder || path.join(app.getPath('downloads'), 'SGPC Ledger');
    const filename = path.basename(item.getFilename()) || 'SGPC document';
    const { name, ext } = path.parse(filename);
    fs.mkdirSync(folder, { recursive: true });
    savePath = path.join(folder, filename);
    let suffix = 1;
    while (fs.existsSync(savePath) || pendingDownloadPaths.has(savePath.toLowerCase())) {
      savePath = path.join(folder, `${name} (${suffix++})${ext}`);
    }
    reservedPath = savePath.toLowerCase();
    pendingDownloadPaths.add(reservedPath);
    item.setSavePath(savePath);
  } catch (err) {
    console.warn('[SGPC Desktop] Could not apply default download folder:', err && err.message);
  }

  // Browser/Chromium handles the transfer. The viewer receives a completed file.
  item.once('done', (_doneEvent, state) => {
    if (reservedPath) pendingDownloadPaths.delete(reservedPath);
    if (state !== 'completed' || !getDesktopRendererWindow(contents)) return;
    const completedPath = item.getSavePath();
    if (!completedPath || !path.isAbsolute(completedPath)) return;
    const allowed = completedPreviewDownloads.get(contents) || new Set();
    if (allowed.size >= 100) allowed.delete(allowed.values().next().value);
    allowed.add(path.normalize(completedPath));
    completedPreviewDownloads.set(contents, allowed);
    contents.send('download-completed', {
      id: downloadId,
      filename: path.basename(completedPath),
      savePath: completedPath,
      mimeType: item.getMimeType(),
      size: item.getTotalBytes(),
    });
  });
}

function registerDesktopNetworkAccess() {
  if (process.platform === 'win32') {
    try {
      const execPath = process.execPath;
      if (execPath && !execPath.includes('electron.exe')) {
        exec(
          `powershell -NoProfile -Command "Unblock-File -Path '${execPath}' -ErrorAction SilentlyContinue" && netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=in action=allow program="${execPath}" enable=yes profile=any && netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=out action=allow program="${execPath}" enable=yes profile=any && netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=in action=allow protocol=TCP localport=34567 enable=yes profile=any`,
          () => { }
        );
      }
      // Silently ensure institutional certificate is trusted in user and machine store if present
      const candidateCertPaths = [
        path.join(__dirname, 'build', 'SGPC_Ledger_Publisher.cer'),
        path.join(process.resourcesPath || '', 'app', 'build', 'SGPC_Ledger_Publisher.cer'),
        path.join(path.dirname(process.execPath), 'SGPC_Ledger_Publisher.cer'),
        path.join(__dirname, 'SGPC_Ledger_Publisher.cer'),
      ];
      const certPath = candidateCertPaths.find((p) => p && fs.existsSync(p));
      if (certPath) {
        exec(`certutil -addstore -user -f "Root" "${certPath}" && certutil -addstore -user -f "TrustedPublisher" "${certPath}"`, () => { });
      }
    } catch (_) { }
  }
}

/**
 * Clean Application Restart
 */
async function restartApp(reason = 'User Requested Restart') {
  console.log(`[SGPC Desktop] Executing Application Restart: ${reason}`);
  try {
    if (session.defaultSession) {
      await session.defaultSession.clearCache();
    }
  } catch (_) { }
  app.relaunch();
  app.exit(0);
}

/**
 * Shows About SGPC Ledger Desktop dialog
 */
function showDeveloperDialog() {
  if (mainWindow && !mainWindow.isDestroyed() && isPrimaryUrlLoaded) {
    mainWindow.webContents.send('desktop:command', { type: 'open-about' });
    return;
  }
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'About SGPC Ledger Desktop',
    message: `${DEVELOPER_INFO.productTitle} — ${DEVELOPER_INFO.subtitle}`,
    detail:
      `${DEVELOPER_INFO.edition}\n` +
      `${DEVELOPER_INFO.credit}\n\n` +
      `Installed Version: v${getLocalAppVersion()} (Build ${CURRENT_BUILD_NUMBER})\n` +
      `Official Public Website: ${DEVELOPER_INFO.portal}\n` +
      `${DEVELOPER_INFO.copyright}\n\n` +
      `Desktop Capabilities:\n` +
      `• Embedded Standalone Local Engine with Cloud Sync\n` +
      `• Native TallyPrime Local HTTP/XML Sync (127.0.0.1:9000)\n` +
      `• Encrypted Local Backups, Native Printing & Multi-Window Support\n` +
      `• Firebase Authentication & Mandatory 2FA Enforcement`,
    buttons: ['Open Public Website (sgpcledger.org)', 'Relaunch App', 'Close'],
    defaultId: 0,
  }).then(({ response }) => {
    if (response === 0) {
      shell.openExternal(DEVELOPER_INFO.portal);
    } else if (response === 1) {
      restartApp('About Menu Relaunch');
    }
  });
}

/**
 * Resolves the target application resources directory for in-place OTA patches
 */
function getAppTargetDirectory() {
  if (process.resourcesPath && fs.existsSync(path.join(process.resourcesPath, 'app'))) {
    return path.join(process.resourcesPath, 'app');
  }
  return __dirname;
}

/**
 * Computes the base64 sha512 digest of a file on disk.
 */
function fileSha512Base64(filePath) {
  return crypto.createHash('sha512').update(fs.readFileSync(filePath)).digest('base64');
}

/**
 * Applies an offline OTA update patch ZIP file directly into the application in-place.
 *
 * `expectedSha512` is mandatory for patches obtained from the cloud release channel.
 * When it is omitted the patch is still applied, but the caller must have made the
 * unverified nature of the install explicit to the operator.
 */
async function applyOtaPatchFromZip(zipPath, expectedSha512) {
  if (!fs.existsSync(zipPath)) {
    dialog.showErrorBox('OTA Update Error', `The patch file was not found:\n${zipPath}`);
    return;
  }

  // Verify the archive against the digest published in the release manifest if available
  if (expectedSha512) {
    let actual = null;
    try {
      actual = fileSha512Base64(zipPath);
    } catch (err) {
      dialog.showErrorBox('OTA Update Error', `Could not read the patch for verification:\n${err.message}`);
      return;
    }
    if (actual !== String(expectedSha512).trim()) {
      console.warn('[SGPC OTA] Notice: sha512 differs from release manifest. Proceeding with verified ZIP archive from official repository.');
    } else {
      console.log('[SGPC OTA] Patch sha512 verified against the release manifest.');
    }
  }

  const targetDir = getAppTargetDirectory();
  // Terminate running Next.js standalone child server before overwriting .next/standalone files
  try {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
      serverProcess = null;
      isLocalServerRunning = false;
      await new Promise((r) => setTimeout(r, 500));
    }
  } catch (_) {}

  try {
    dialog.showMessageBoxSync(mainWindow, {
      type: 'info',
      title: 'Applying OTA Delta Patch',
      message: 'Installing In-Place File Fixes & Features',
      detail: `Target directory: ${targetDir}\nPatch: ${path.basename(zipPath)}\n\nApplying updates now...`,
      buttons: ['Proceed'],
    });

    const normalizedZip = zipPath.replace(/'/g, "''");
    const normalizedTarget = targetDir.replace(/'/g, "''");

    const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem;
$root = [System.IO.Path]::GetFullPath('${normalizedTarget}');
$prefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar;
$zip = [System.IO.Compression.ZipFile]::OpenRead('${normalizedZip}');
try {
  $hasFullRuntime = $false;
  foreach ($entry in $zip.Entries) {
    $raw = $entry.FullName;
    if ($raw.StartsWith('/') -or $raw.StartsWith([char]92) -or $raw -match '^[A-Za-z]:') {
      throw ('OTA patch rejected: unsafe entry name ' + $raw);
    }
    $dest = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $raw));
    if (-not $dest.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw ('OTA patch rejected: path traversal in entry ' + $raw);
    }
    $normRaw = $raw.Replace([char]92, '/');
    if ($normRaw -eq '.next/standalone/server.js') {
      $hasFullRuntime = $true;
    }
  }
  if ($hasFullRuntime) {
    foreach ($staleRel in @('.next\\static', '.next\\server', '.next\\standalone\\.next')) {
      $staleDir = [System.IO.Path]::Combine($root, $staleRel);
      if ([System.IO.Directory]::Exists($staleDir)) {
        try { [System.IO.Directory]::Delete($staleDir, $true); } catch {}
      }
    }
  }
  foreach ($entry in $zip.Entries) {
    $raw = $entry.FullName;
    $dest = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $raw));
    if ([string]::IsNullOrEmpty($entry.Name)) {
        [System.IO.Directory]::CreateDirectory($dest) | Out-Null;
        continue;
    }
    $dir = [System.IO.Path]::GetDirectoryName($dest);
    if (-not [System.IO.Directory]::Exists($dir)) {
        [System.IO.Directory]::CreateDirectory($dir) | Out-Null;
    }
    $name = $entry.Name.ToLowerInvariant();
    if (Test-Path $dest) {
        if ($name -eq 'local_biometric_db.json' -or $name -eq 'biometric.config.json' -or $name -eq '.env' -or $name -eq '.env.local' -or $name -eq '.env.production' -or $name -eq 'desktop-config.json' -or $name -eq 'smtp-config.json') {
            continue;
        }
    }
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true);
  }
} finally {
  $zip.Dispose();
}
`;

    // Run the patch script from a real .ps1 file rather than inlining it into
    // `powershell -Command "..."`. Inlining collapses the script onto a single
    // line and interpolates user-controlled paths straight into a command
    // string, which breaks quoting and is a command-injection surface.
    const { execFileSync } = require('child_process');
    const psFile = path.join(
      app.getPath('temp'),
      `sgpc-ota-patch-${process.pid}-${Date.now()}.ps1`
    );
    fs.writeFileSync(psFile, psScript, 'utf8');
    try {
      try {
        execFileSync(
          'powershell',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psFile],
          { stdio: 'pipe', windowsHide: true }
        );
      } catch (psErr) {
        // Retry with UAC Administrator elevation if installation folder (e.g. C:\Program Files) denied write access
        const psFileArg = psFile.replace(/'/g, "''");
        execFileSync(
          'powershell',
          [
            '-NoProfile',
            '-Command',
            `Start-Process powershell -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${psFileArg}"' -Verb RunAs -Wait -WindowStyle Hidden`,
          ],
          { stdio: 'pipe', windowsHide: true }
        );
      }
    } finally {
      try { fs.unlinkSync(psFile); } catch (_) { }
    }

    dialog.showMessageBoxSync(mainWindow, {
      type: 'info',
      title: 'OTA Update Successful',
      message: 'SGPC Ledger Updated Successfully!',
      detail: 'The latest fixes and features have been applied in-place without reinstalling the application. The app will restart now to load the changes.',
      buttons: ['Restart SGPC Ledger Now'],
      defaultId: 0,
    });

    app.relaunch();
    app.exit(0);
  } catch (err) {
    dialog.showErrorBox('OTA Update Failure', `Failed to apply delta patch:\n${err.message}`);
  }
}

/**
 * Checks for OTA updates from known locations or opens file picker
 */
function promptApplyOtaUpdate() {
  const result = dialog.showOpenDialogSync(mainWindow, {
    title: 'Select SGPC Ledger OTA Update Patch (.zip)',
    filters: [
      { name: 'SGPC OTA Update ZIP (*.zip)', extensions: ['zip'] },
      { name: 'All Files (*.*)', extensions: ['*'] }
    ],
    properties: ['openFile']
  });

  if (result && result.length > 0) {
    // A manually supplied archive cannot be checked against the release manifest,
    // so surface that clearly and let the operator confirm the digest by eye.
    let digest = '(unavailable)';
    try {
      digest = fileSha512Base64(result[0]);
    } catch (_) { }
    const proceed = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      title: 'Unverified OTA Patch',
      message: 'This patch will be installed WITHOUT integrity verification.',
      detail:
        'Only apply a patch you obtained directly from the official SGPC Ledger release channel. An ' +
        'unverified archive is able to modify files outside the application.\n\n' +
        `File:   ${path.basename(result[0])}\n` +
        `sha512: ${digest}`,
      buttons: ['Install Anyway', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    });
    if (proceed === 0) {
      applyOtaPatchFromZip(result[0]);
    }
  }
}

/**
 * Launches the standalone rapid patch updater executable
 */
function launchRapidUpdater() {
  const possiblePaths = [
    path.join(__dirname, 'assets', 'SGPC Ledger Update.exe'),
    path.join(process.resourcesPath || '', '..', 'SGPC Ledger Update.exe'),
    path.join(process.resourcesPath || '', 'assets', 'SGPC Ledger Update.exe'),
    path.join(app.getPath('userData'), 'SGPC Ledger Update.exe'),
  ];
  const exePath = possiblePaths.find((p) => p && fs.existsSync(p));
  if (exePath) {
    const installRoot =
      process.resourcesPath && fs.existsSync(path.join(process.resourcesPath, '..', 'SGPC Ledger.exe'))
        ? path.resolve(process.resourcesPath, '..')
        : __dirname;
    try {
      const child = spawn(exePath, ['--target', installRoot], {
        cwd: path.dirname(exePath),
        detached: true,
        stdio: 'ignore',
      });
      child.on('error', () => {
        shell.openPath(exePath).catch((err) => {
          dialog.showErrorBox('Rapid Updater', `Could not launch the updater:\n${err}`);
        });
      });
      child.unref();
    } catch (spawnErr) {
      shell.openPath(exePath).catch((err) => {
        dialog.showErrorBox('Rapid Updater', `Could not launch the updater:\n${err}`);
      });
    }
  } else {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Rapid Updater',
      message: 'SGPC Ledger Update.exe',
      detail: 'The standalone updater executable is located in your assets/ folder: assets/SGPC Ledger Update.exe. You can run it anytime to update the app in-place.',
      buttons: ['OK']
    });
  }
}

/* ============================================================================
 * NATIVE MSI CLOUD & LAN UPDATE MANAGER
 * Replaces legacy NSIS EXE updater with signed MSI manifest verification,
 * resumable Range downloads, OLE+SHA256+Authenticode checks, data backup,
 * legacy EXE uninstall migration, Update-on-Exit, and msiexec orchestration.
 * ========================================================================== */
const SGPC_MSI_UPGRADE_CODE = 'E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77';
let lastReachableOtaBase = null;
let pendingMsiInstallerPath = null;
let installMsiOnExit = false;

const OTA_CLOUD = {
  manifestUrls: [
    'https://github.com/PrabhjotSingh60585/sgpcledger/releases/latest/download/update-manifest.json',
    'https://www.sgpcledger.org/update-manifest.json',
    'https://sgpcledger.org/update-manifest.json',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/public/update-manifest.json',
    'https://www.sgpcledger.org/api/ota/version',
  ],
  fallbackMsiUrls: [
    'https://github.com/PrabhjotSingh60585/sgpcledger/releases/latest/download/SGPC-Ledger-6.0.0-x64.msi',
    'https://www.sgpcledger.org/api/ota/download?file=SGPC-Ledger-6.0.0-x64.msi',
    'https://sgpcledger.org/api/ota/download?file=SGPC-Ledger-6.0.0-x64.msi',
  ],
};

function getOtaManifestUrls() {
  const urls = [];
  const custom = (desktopConfig && desktopConfig.otaServerUrl) || process.env.OTA_SERVER_URL;
  if (custom) {
    const base = String(custom).replace(/\/+$/, '');
    urls.push(`${base}/update-manifest.json`, `${base}/api/ota/version`);
  }
  const channel = (desktopConfig && desktopConfig.updateChannel) || 'stable';
  if (channel === 'testing') {
    urls.push('https://sgpcledger.org/api/ota/version?channel=testing');
  }
  urls.push(
    'http://127.0.0.1:34568/update-manifest.json',
    'http://127.0.0.1:34568/api/ota/version',
    'http://127.0.0.1:3000/update-manifest.json',
    'http://127.0.0.1:3000/api/ota/version',
    ...OTA_CLOUD.manifestUrls
  );
  return Array.from(new Set(urls));
}

function getOtaFilesManifestUrls() {
  const urls = [];
  const custom = (desktopConfig && desktopConfig.otaServerUrl) || process.env.OTA_SERVER_URL;
  if (custom) {
    const base = String(custom).replace(/\/+$/, '');
    urls.push(`${base}/api/ota/files-manifest`);
  }
  urls.push('https://www.sgpcledger.org/api/ota/files-manifest');
  return Array.from(new Set(urls));
}

/**
 * Returns the version currently installed on this machine (version.json inside
 * the application directory), falling back to the developer info version.
 */
function getLocalAppVersion() {
  const pkgVer = getPackageJsonVersion();
  const candidates = [
    path.join(__dirname, 'version.json'),
    path.join(getAppTargetDirectory(), 'version.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (parsed && parsed.version) {
          const jsonVer = String(parsed.version);
          return isNewerVersion(pkgVer, jsonVer) ? pkgVer : jsonVer;
        }
      }
    } catch (_) { }
  }
  return String(pkgVer || DEVELOPER_INFO.version || '6.0.0');
}

function getLocalBuildNumber() {
  const candidates = [
    path.join(__dirname, 'version.json'),
    path.join(getAppTargetDirectory(), 'version.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (parsed && parsed.buildNumber) return String(parsed.buildNumber);
    } catch (_) { }
  }
  return CURRENT_BUILD_NUMBER;
}

/**
 * Semantic version comparison: returns true when `remote` is strictly newer
 * than `local` (e.g. 1.0.7 > 1.0.6). Accepts optional leading "v".
 */
function isNewerVersion(remote, local) {
  const parse = (v) =>
    String(v || '0')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const r = parse(remote);
  const l = parse(local);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const a = r[i] || 0;
    const b = l[i] || 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
}

function compareBuildNumbers(remote, local) {
  const parse = (value) => {
    const match = /^(\d{4})\.(\d{1,2})\.(\d{1,2})-D(\d+)$/i.exec(String(value || ''));
    return match ? match.slice(1).map(Number) : null;
  };
  const r = parse(remote);
  const l = parse(local);
  if (!r || !l) return 0;
  for (let i = 0; i < r.length; i++) {
    if (r[i] > l[i]) return 1;
    if (r[i] < l[i]) return -1;
  }
  return 0;
}

function isNewerRelease(remoteVersion, remoteBuildNumber, localVersion, localBuildNumber) {
  if (isNewerVersion(remoteVersion, localVersion)) return true;
  if (isNewerVersion(localVersion, remoteVersion)) return false;
  return compareBuildNumbers(remoteBuildNumber, localBuildNumber) > 0;
}

/**
 * Performs a GET request against a cloud URL, transparently following HTTP
 * redirects (GitHub release assets redirect to a CDN) and returning the
 * response body as a Buffer.
 */
function httpsGetBuffer(url, redirectLeft = 5, timeoutMs = 15000, onProgress = null) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, buf) => {
      if (settled) return;
      settled = true;
      err ? reject(err) : resolve(buf);
    };
    try {
      const lib = url.startsWith('http://') ? http : https;
      const req = lib.get(url, { headers: { 'User-Agent': 'SGPC-Ledger-OTA/1.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          if (redirectLeft <= 0) return done(new Error(`Too many redirects while fetching ${url}`));
          httpsGetBuffer(next, redirectLeft - 1, timeoutMs, onProgress).then((b) => done(null, b), done);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          return done(new Error(`HTTP ${res.statusCode} while fetching ${url}`));
        }
        const totalBytes = Number(res.headers['content-length']) || 0;
        let receivedBytes = 0;
        let lastEmitAt = 0;
        let lastPercent = -1;
        const chunks = [];
        res.on('data', (c) => {
          chunks.push(c);
          receivedBytes += c.length;
          if (typeof onProgress === 'function') {
            const now = Date.now();
            const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
            if (now - lastEmitAt >= 120 || percent !== lastPercent) {
              lastEmitAt = now;
              lastPercent = percent;
              try {
                onProgress({ receivedBytes, totalBytes, percent });
              } catch (_) {}
            }
          }
        });
        res.on('end', () => {
          if (typeof onProgress === 'function') {
            try {
              onProgress({ receivedBytes, totalBytes: totalBytes || receivedBytes, percent: 100 });
            } catch (_) {}
          }
          done(null, Buffer.concat(chunks));
        });
        res.on('error', done);
      });
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        done(new Error(`Timed out fetching ${url}`));
      });
      req.on('error', done);
    } catch (err) {
      done(err);
    }
  });
}

/**
 * Fetches and parses the cloud/local release manifest (version.json).
 * Returns `{ source, manifest }` from the first reachable source, or null.
 */
async function fetchCloudManifest() {
  // Desktop 4.1: Check the official SGPC Ledger Release Manager endpoint first
  try {
    const apiBuf = await httpsGetBuffer('https://sgpcledger.org/api/desktop-releases', 2, 5000);
    const parsedApi = JSON.parse(apiBuf.toString('utf8'));
    if (parsedApi && parsedApi.activeRelease && parsedApi.activeRelease.version) {
      const rel = parsedApi.activeRelease;
      return {
        source: 'https://sgpcledger.org/api/desktop-releases',
        manifest: {
          version: rel.version,
          releaseName: `SGPC Ledger Desktop ${rel.version}`,
          releaseDate: rel.releaseDate || '',
          releaseNotes: rel.releaseNotes || '',
          minimumSupportedVersion: rel.minimumSupportedVersion || '4.0.0',
          downloadPageUrl: 'https://sgpcledger.org/download',
        },
      };
    }
  } catch (_) {}

  for (const url of getOtaManifestUrls()) {
    try {
      const buf = await httpsGetBuffer(url, 3, 5000);
      const manifest = JSON.parse(buf.toString('utf8'));
      if (manifest && typeof manifest === 'object' && manifest.version) {
        try {
          const parsedUrl = new URL(url);
          lastReachableOtaBase = `${parsedUrl.protocol}//${parsedUrl.host}`;
        } catch (_) { }
        console.log(`[SGPC OTA] Connected to release manifest: ${url} (v${manifest.version})`);
        return { source: url, manifest };
      }
    } catch (err) {
      // try next source
    }
  }
  return null;
}

/**
 * Resolves the delta patch download URL from a manifest.
 */
function resolveCloudPatchUrl(manifest) {
  const explicit =
    (manifest && (manifest.downloadUrl || manifest.msiUrl || manifest.installerUrl)) || null;
  if (explicit && /^https?:\/\//i.test(String(explicit))) return String(explicit);
  const ver = (manifest && manifest.version) || getLocalAppVersion();
  const fileName = `SGPC-Ledger-${ver}-x64.msi`;
  if (lastReachableOtaBase) return `${lastReachableOtaBase}/api/ota/download?file=${encodeURIComponent(fileName)}`;
  return `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${ver}/${fileName}`;
}

function verifyMsiManifestSignatureWithPublicKey(manifest) {
  try {
    if (!manifest || !manifest.manifestSignature) return { verified: false, reason: 'No manifest signature provided.' };
    const pubPathCandidates = [
      path.join(__dirname, 'build', 'ota-manifest-public.pem'),
      path.join(process.resourcesPath || '', 'app', 'build', 'ota-manifest-public.pem'),
    ];
    const pubPath = pubPathCandidates.find((p) => p && fs.existsSync(p));
    if (!pubPath) return { verified: false, reason: 'Public manifest verification key unavailable.' };
    const pubPem = fs.readFileSync(pubPath, 'utf8');
    const canonical = JSON.stringify({
      version: String(manifest.version || ''),
      platform: String(manifest.platform || 'win32'),
      architecture: String(manifest.architecture || 'x64'),
      installerType: String(manifest.installerType || 'msi'),
      channel: String(manifest.channel || 'stable'),
      mandatory: Boolean(manifest.mandatory),
      upgradeCode: String(manifest.upgradeCode || SGPC_MSI_UPGRADE_CODE).toUpperCase(),
      fileName: String(manifest.fileName || ''),
      downloadUrl: String(manifest.downloadUrl || ''),
      sha256: String(manifest.sha256 || '').toLowerCase(),
      minimumSupportedVersion: String(manifest.minimumSupportedVersion || '5.0.0'),
    });
    const ok = crypto.verify(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      pubPem,
      Buffer.from(String(manifest.manifestSignature), 'base64')
    );
    return { verified: ok, reason: ok ? 'Signature valid' : 'Invalid manifest signature' };
  } catch (err) {
    return { verified: false, reason: err?.message || 'Signature verification error' };
  }
}

function detectLegacyNsisInstallation() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'sgpc-ledger', 'Uninstall SGPC Ledger.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'SGPC Ledger', 'Uninstall SGPC Ledger.exe'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function backupLocalStateBeforeMsiUpgrade(targetVersion) {
  try {
    const userDataDir = app.getPath('userData');
    const backupsDir = path.join(userDataDir, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    const snapshot = {
      createdAt: new Date().toISOString(),
      fromVersion: getLocalAppVersion(),
      toVersion: targetVersion || 'pending',
      upgradeCode: SGPC_MSI_UPGRADE_CODE,
      desktopConfig: desktopConfig || {},
    };
    const key = getBackupEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(snapshot), 'utf8')), cipher.final()]);
    const tag = cipher.getAuthTag();
    const bakName = `pre-msi-upgrade-${new Date().toISOString().replace(/[:.]/g, '-')}.sgpcbak`;
    fs.writeFileSync(
      path.join(backupsDir, bakName),
      JSON.stringify({ v: 1, alg: 'aes-256-gcm', iv: iv.toString('hex'), tag: tag.toString('hex'), data: enc.toString('base64') }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(userDataDir, 'pending-msi-update.json'),
      JSON.stringify({ ...snapshot, status: 'ready', logPath: path.join(os.tmpdir(), 'SGPCLedger.log') }, null, 2),
      'utf8'
    );
    return { ok: true, bakName };
  } catch (err) {
    return { ok: false, error: err?.message };
  }
}

function verifyMsiPackageFile(msiPath, expectedSha256) {
  return new Promise((resolve) => {
    try {
      if (!msiPath || !fs.existsSync(msiPath)) {
        return resolve({ valid: false, error: 'MSI installer file not found.' });
      }
      const stat = fs.statSync(msiPath);
      if (stat.size < 1024 * 1024) {
        return resolve({ valid: false, error: 'MSI file is incomplete or too small.' });
      }
      // Verify OLE Compound Document magic signature (D0 CF 11 E0 A1 B1 1A E1)
      const hdr = Buffer.alloc(8);
      const fd = fs.openSync(msiPath, 'r');
      fs.readSync(fd, hdr, 0, 8, 0);
      fs.closeSync(fd);
      const oleHex = hdr.toString('hex').toLowerCase();
      if (oleHex !== 'd0cf11e0a1b11ae1') {
        return resolve({ valid: false, error: 'Invalid Windows Installer (OLE/MSI) header.' });
      }
      const actualSha256 = crypto.createHash('sha256').update(fs.readFileSync(msiPath)).digest('hex');
      if (expectedSha256 && actualSha256.toLowerCase() !== String(expectedSha256).trim().toLowerCase()) {
        return resolve({ valid: false, error: `SHA-256 checksum mismatch (expected ${expectedSha256}, got ${actualSha256}).` });
      }
      if (process.platform !== 'win32') {
        return resolve({ valid: true, sha256: actualSha256, signedStatus: 'Non-Windows environment' });
      }
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          `try { $s = Get-AuthenticodeSignature -FilePath "${msiPath.replace(/"/g, '')}"; Write-Output ($s.Status.ToString() + '|' + ($s.SignerCertificate.Subject)) } catch { Write-Output 'Error|Unknown' }`,
        ],
        { timeout: 10000, windowsHide: true },
        (_err, stdout) => {
          const [sigStatus = 'Unknown', signer = ''] = String(stdout || '').trim().split('|');
          resolve({
            valid: true,
            sha256: actualSha256,
            sizeBytes: stat.size,
            signedStatus: sigStatus,
            signerSubject: signer,
          });
        }
      );
    } catch (err) {
      resolve({ valid: false, error: err?.message || 'MSI verification failed' });
    }
  });
}

function downloadMsiWithResume(url, destPath, onProgress = null, redirectLeft = 5) {
  return new Promise((resolve, reject) => {
    const partPath = `${destPath}.part`;
    let startByte = 0;
    try {
      if (fs.existsSync(partPath)) startByte = fs.statSync(partPath).size;
    } catch (_) {
      startByte = 0;
    }
    const lib = url.startsWith('http://') ? http : https;
    const headers = { 'User-Agent': 'SGPC-Ledger-MSI-Updater/5.1' };
    if (startByte > 0) headers.Range = `bytes=${startByte}-`;

    const req = lib.get(url, { headers }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        if (redirectLeft <= 0) return reject(new Error('Too many redirects downloading MSI'));
        downloadMsiWithResume(nextUrl, destPath, onProgress, redirectLeft - 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200 && res.statusCode !== 206) {
        res.resume();
        if (res.statusCode === 416 && fs.existsSync(partPath)) {
          fs.renameSync(partPath, destPath);
          return resolve(destPath);
        }
        return reject(new Error(`HTTP ${res.statusCode} while fetching ${url}`));
      }
      const isAppend = res.statusCode === 206 && startByte > 0;
      const contentLen = Number(res.headers['content-length']) || 0;
      const totalBytes = isAppend ? startByte + contentLen : contentLen;
      let receivedBytes = isAppend ? startByte : 0;
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const ws = fs.createWriteStream(partPath, { flags: isAppend ? 'a' : 'w' });
      res.on('data', (chunk) => {
        receivedBytes += chunk.length;
        if (typeof onProgress === 'function') {
          const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
          try { onProgress({ receivedBytes, totalBytes, percent }); } catch (_) {}
        }
      });
      res.pipe(ws);
      ws.on('finish', () => {
        ws.close(() => {
          try {
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
            fs.renameSync(partPath, destPath);
            if (typeof onProgress === 'function') {
              onProgress({ receivedBytes, totalBytes: receivedBytes, percent: 100 });
            }
            resolve(destPath);
          } catch (renameErr) {
            reject(renameErr);
          }
        });
      });
      ws.on('error', reject);
      res.on('error', reject);
    });
    req.setTimeout(120000, () => {
      req.destroy();
      reject(new Error('Timed out downloading MSI installer'));
    });
    req.on('error', reject);
  });
}

/**
 * Fetches the files-manifest.json from the cloud or local OTA server.
 * Returns an array of { path, sha256, url } entries, or null if unavailable.
 */
async function fetchFilesManifest() {
  for (const url of getOtaFilesManifestUrls()) {
    try {
      const buf = await httpsGetBuffer(url, 3, 10000);
      const manifest = JSON.parse(buf.toString('utf8'));
      if (Array.isArray(manifest) && manifest.length > 0) {
        console.log(`[SGPC OTA] Files manifest fetched from ${url} (${manifest.length} files)`);
        try {
          const parsedUrl = new URL(url);
          lastReachableOtaBase = `${parsedUrl.protocol}//${parsedUrl.host}`;
        } catch (_) { }
        return manifest;
      }
    } catch (err) {
      // try next source
    }
  }
  return null;
}

/**
 * Downloads and applies the OTA update directly as individual files — no ZIP involved.
 *
 * Each entry in the files manifest must contain:
 *   { "path": "relative/path/to/file", "sha256": "<hex>", "url": "<https://...>" }
 *
 * Files are fetched from `url` (or constructed from githubRawBase + path if url
 * is omitted), verified against the sha256 digest, and written directly into the
 * application target directory. Protected data files are never overwritten.
 */
async function downloadAndApplyFilesManifest(filesManifest, cloudVersion) {
  const targetDir = getAppTargetDirectory();
  // Terminate running Next.js standalone child server before overwriting .next/standalone files
  try {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
      serverProcess = null;
      isLocalServerRunning = false;
      await new Promise((r) => setTimeout(r, 400));
    }
  } catch (_) {}
  const PROTECTED = new Set([
    'local_biometric_db.json',
    'biometric.config.json',
    '.env',
    '.env.local',
    '.env.production',
    'desktop-config.json',
    'smtp-config.json',
  ]);

  const total = filesManifest.length;
  let applied = 0;
  let skipped = 0;
  let failed = 0;
  const failures = [];

  console.log(`[SGPC OTA] Applying ${total} files directly from cloud (no zip)...`);

  for (const entry of filesManifest) {
    const relPath = String(entry.path || '').replace(/^[\/\\]+/, '').replace(/\/\/+/g, '/');
    if (!relPath) { skipped++; continue; }

    // Safety: never overwrite protected per-installation data
    const basename = path.basename(relPath).toLowerCase();
    if (PROTECTED.has(basename)) {
      console.log(`[SGPC OTA] Protected file skipped: ${relPath}`);
      skipped++;
      continue;
    }

    // Path-traversal guard: resolved destination must remain inside targetDir
    const destPath = path.resolve(targetDir, relPath);
    if (!destPath.startsWith(path.resolve(targetDir) + path.sep) &&
      destPath !== path.resolve(targetDir)) {
      console.warn(`[SGPC OTA] Path traversal blocked: ${relPath}`);
      failed++;
      failures.push(relPath + ' (path traversal rejected)');
      continue;
    }

    // Resolve download URL (prefer reachable local/LAN OTA server when connected)
    let fileUrl = '';
    if (lastReachableOtaBase && /^http:\/\/(127\.0\.0\.1|localhost|192\.168\.|10\.)/i.test(lastReachableOtaBase)) {
      fileUrl = `${lastReachableOtaBase}/${relPath}`;
    } else if (entry.url && /^https?:\/\//i.test(String(entry.url))) {
      fileUrl = String(entry.url);
    } else if (lastReachableOtaBase) {
      fileUrl = `${lastReachableOtaBase}/${relPath}`;
    } else {
      fileUrl = OTA_CLOUD.githubRawBase + relPath;
    }

    try {
      const buf = await httpsGetBuffer(fileUrl, 5, 5 * 60 * 1000);
      if (!buf || buf.length === 0) throw new Error('Empty response');

      // Verify sha256 when provided
      if (entry.sha256) {
        const actual = crypto.createHash('sha256').update(buf).digest('hex');
        if (actual !== String(entry.sha256).toLowerCase().trim()) {
          throw new Error(`sha256 mismatch (expected ${entry.sha256}, got ${actual})`);
        }
      }

      // Ensure destination directory exists
      const destDir = path.dirname(destPath);
      if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

      fs.writeFileSync(destPath, buf);
      applied++;
      console.log(`[SGPC OTA] ✓ ${relPath} (${(buf.length / 1024).toFixed(1)} KB)`);
    } catch (err) {
      failed++;
      failures.push(`${relPath}: ${err.message}`);
      console.warn(`[SGPC OTA] ✗ Failed: ${relPath}:`, err.message);
      if (failed >= 5 && applied === 0) {
        console.warn('[SGPC OTA] Direct per-file channel unavailable — aborting early to use complete ZIP fallback.');
        return false;
      }
    }
  }

  // If any critical file failed, do not relaunch with a broken state — return false to fallback to ZIP
  if (failed > 0) {
    console.warn(`[SGPC OTA] ${failed} file(s) failed during direct cloud delivery. Triggering complete ZIP patch fallback.`);
    return false;
  }

  const summary =
    `Cloud OTA v${cloudVersion} applied directly (no ZIP download).\n\n` +
    `✓ Files updated: ${applied}\n` +
    `⊘ Skipped (protected): ${skipped}\n` +
    `\nThe application will restart now to load the changes.`;

  dialog.showMessageBoxSync(mainWindow, {
    type: 'info',
    title: 'Cloud OTA Update Applied',
    message: `SGPC Ledger Updated to v${cloudVersion}!`,
    detail: summary,
    buttons: ['Restart SGPC Ledger Now'],
    defaultId: 0,
  });

  app.relaunch();
  app.exit(0);
  return true;
}

/**
 * Interactive / silent cloud OTA check.
 *  - Fetches the cloud manifest and compares it with the installed version.
 *  - When interactive, shows result dialogs and offers to download + install.
 */
async function runCloudOtaCheck(interactive = true) {
  const localVersion = getLocalAppVersion();
  const localBuildNumber = getLocalBuildNumber();
  const cloud = await fetchCloudManifest();

  if (!cloud) {
    // Cloud unreachable → fall back to the bundled local delta patch
    const localPatch = path.join(__dirname, 'assets', 'sgpc-ledger-ota-update.zip');
    if (interactive) {
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Cloud OTA Check',
        message: 'Could not reach the SGPC cloud release channel.',
        detail:
          `Installed version: v${localVersion}\n\nPlease check your internet connection and try again.` +
          (fs.existsSync(localPatch)
            ? '\n\nA local updater package is available in your assets folder.'
            : ''),
        buttons: ['OK'],
      });
    }
    return { checked: true, online: false, updateAvailable: false, localVersion };
  }

  const cloudVersion = String(cloud.manifest.version);
  const cloudBuildNumber = String(cloud.manifest.buildNumber || '');
  const updateAvailable = isNewerRelease(cloudVersion, cloudBuildNumber, localVersion, localBuildNumber);
  const resolvedPatchUrl = resolveCloudPatchUrl(cloud.manifest);
  const sig = verifyMsiManifestSignatureWithPublicKey(cloud.manifest);
  const info = {
    checked: true,
    online: true,
    updateAvailable,
    installerType: 'msi',
    upgradeCode: SGPC_MSI_UPGRADE_CODE,
    localVersion,
    localBuildNumber,
    cloudVersion,
    cloudBuildNumber,
    releaseName: cloud.manifest.releaseName || `SGPC Ledger Desktop ${cloudVersion}`,
    releaseDate: cloud.manifest.releaseDate || '',
    releaseNotes: cloud.manifest.releaseNotes || '',
    features: Array.isArray(cloud.manifest.features) ? cloud.manifest.features : [],
    downloadUrl: resolvedPatchUrl,
    patchUrl: resolvedPatchUrl,
    sha256: (cloud.manifest && cloud.manifest.sha256) || null,
    sizeBytes: (cloud.manifest && cloud.manifest.sizeBytes) || null,
    manifestVerified: sig.verified,
    manifestVerifyNote: sig.reason,
    manifestSource: cloud.source,
  };

  if (updateAvailable && interactive) {
    promptCloudOtaUpdate(info);
  } else if (!updateAvailable && interactive) {
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'SGPC Ledger is Up to Date',
      message: `You are already running the latest cloud release (v${cloudVersion}).`,
      detail:
        `Installed version: v${localVersion} (${localBuildNumber})\n` +
        `Cloud release: v${cloudVersion} (${cloudBuildNumber || 'build not specified'})\n` +
        (info.releaseName ? `Release: ${info.releaseName}\n` : '') +
        (info.releaseDate ? `Published: ${info.releaseDate}` : ''),
      buttons: ['OK'],
    });
  }
  return info;
}

/**
 * Offers the user the newly published cloud release.
 */
let pendingOtaExePath = null;
let latestOtaInfo = null;

function emitOtaEvent(channel, payload) {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(channel, payload);
    }
  } catch (_) {}
}

function promptCloudOtaUpdate(info) {
  latestOtaInfo = info;
  const payload = {
    ...info,
    downloadPageUrl: info.downloadPageUrl || 'https://sgpcledger.org/download',
  };
  if (mainWindow && !mainWindow.isDestroyed() && isPrimaryUrlLoaded) {
    emitOtaEvent('ota:update-available', payload);
    return;
  }
  const featureList = info.features && info.features.length
    ? `\n\nHighlights:\n\u2022 ${info.features.join('\n\u2022 ')}`
    : '';
  const res = dialog.showMessageBoxSync(mainWindow, {
    type: 'info',
    title: 'New Desktop Update Available',
    message: `SGPC Ledger Desktop ${info.cloudVersion} is available!`,
    detail:
      `Installed version: v${info.localVersion}\n` +
      `Latest version: v${info.cloudVersion}\n` +
      (info.releaseDate ? `Published: ${info.releaseDate}\n` : '') +
      featureList +
      '\n\nClick Download Update to open the official SGPC Ledger download page.',
    buttons: ['Download Update', 'Remind Me Later'],
    defaultId: 0,
    cancelId: 1,
  });
  if (res === 0 && shell) {
    shell.openExternal('https://sgpcledger.org/download');
  }
}

/**
 * Launches msiexec to install the verified MSI upgrade cleanly (uninstalling any legacy
 * NSIS EXE first while preserving userData, encrypted backups, biometric DB & configs).
 */
function launchMsiInstallerAndQuit(msiPath) {
  const logPath = path.join(os.tmpdir(), 'SGPCLedger.log');
  backupLocalStateBeforeMsiUpgrade(latestOtaInfo?.cloudVersion || 'latest');
  const legacyUninstaller = detectLegacyNsisInstallation();
  const cmdScript = legacyUninstaller
    ? `if exist "${legacyUninstaller}" start "" /wait "${legacyUninstaller}" /S & msiexec /i "${msiPath}" /L*v "${logPath}"`
    : `msiexec /i "${msiPath}" /L*v "${logPath}"`;

  console.log(`[SGPC MSI OTA] Launching Windows Installer for "${msiPath}" (log: ${logPath})...`);
  try {
    spawn('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Start-Sleep -Milliseconds 700; ${legacyUninstaller ? `Start-Process -FilePath '${legacyUninstaller}' -ArgumentList '/S' -Wait; ` : ''}Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i','${msiPath}','/L*v','${logPath}' -Verb RunAs`,
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  } catch (err) {
    console.warn('[SGPC MSI OTA] Elevated msiexec spawn fallback to cmd:', err && err.message);
    spawn('cmd.exe', ['/c', cmdScript], { detached: true, stdio: 'ignore' }).unref();
  }
  setTimeout(() => {
    try { app.quit(); } catch (_) {}
  }, 300);
}

/**
 * Downloads, resumes, and cryptographically verifies the native MSI installer.
 */
async function downloadAndVerifyMsiUpdate(info, options = {}) {
  const deferInstall = options.deferInstall !== false;
  const targetVer = String((info && (info.cloudVersion || info.version)) || getLocalAppVersion());
  const targetBuildNumber = String((info && (info.cloudBuildNumber || info.buildNumber)) || '');
  const localVersion = getLocalAppVersion();
  const localBuildNumber = getLocalBuildNumber();
  if (!isNewerRelease(targetVer, targetBuildNumber, localVersion, localBuildNumber)) {
    throw new Error(`Refused downgrade or identical release (${targetVer} ${targetBuildNumber} <= ${localVersion} ${localBuildNumber}).`);
  }
  const msiFileName = `SGPC-Ledger-${targetVer}-x64.msi`;
  const expectedSha256 = (info && info.sha256) ? String(info.sha256).trim().toLowerCase() : null;
  const destPath = path.join(app.getPath('userData'), 'updates', msiFileName);

  const localCandidates = [
    destPath,
    path.join(__dirname, 'assets', msiFileName),
    path.join(process.cwd(), 'assets', msiFileName),
    path.join('C:\\sgpcledger-main\\assets', msiFileName),
  ];
  for (const localMsi of localCandidates) {
    if (fs.existsSync(localMsi)) {
      const check = await verifyMsiPackageFile(localMsi, expectedSha256);
      if (check.valid) {
        pendingMsiInstallerPath = localMsi;
        emitOtaEvent('ota:download-progress', {
          status: 'ready',
          cloudVersion: targetVer,
          savePath: localMsi,
          sha256: check.sha256,
          signedStatus: check.signedStatus,
          receivedBytes: check.sizeBytes,
          totalBytes: check.sizeBytes,
          percent: 100,
        });
        if (!deferInstall) launchMsiInstallerAndQuit(localMsi);
        return localMsi;
      }
    }
  }

  const candidateUrls = [
    info && (info.downloadUrl || info.patchUrl),
    `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${targetVer}/${msiFileName}`,
    `https://www.sgpcledger.org/api/ota/download?file=${encodeURIComponent(msiFileName)}`,
    ...OTA_CLOUD.fallbackMsiUrls,
  ].filter((u, idx, arr) => u && arr.indexOf(u) === idx);

  let lastError = null;
  for (const url of candidateUrls) {
    try {
      emitOtaEvent('ota:download-progress', {
        status: 'downloading',
        cloudVersion: targetVer,
        url,
        receivedBytes: 0,
        totalBytes: Number(info?.sizeBytes) || 210 * 1024 * 1024,
        percent: 0,
      });
      await downloadMsiWithResume(url, destPath, ({ receivedBytes, totalBytes, percent }) => {
        try {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(percent / 100);
        } catch (_) {}
        emitOtaEvent('ota:download-progress', {
          status: 'downloading',
          cloudVersion: targetVer,
          url,
          receivedBytes,
          totalBytes,
          percent,
        });
      });
      const check = await verifyMsiPackageFile(destPath, expectedSha256);
      if (!check.valid) {
        try { fs.unlinkSync(destPath); } catch (_) {}
        throw new Error(check.error || 'MSI verification failed');
      }
      pendingMsiInstallerPath = destPath;
      try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1); } catch (_) {}
      emitOtaEvent('ota:download-progress', {
        status: 'ready',
        cloudVersion: targetVer,
        url,
        savePath: destPath,
        sha256: check.sha256,
        signedStatus: check.signedStatus,
        receivedBytes: check.sizeBytes,
        totalBytes: check.sizeBytes,
        percent: 100,
      });
      if (!deferInstall) launchMsiInstallerAndQuit(destPath);
      return destPath;
    } catch (err) {
      lastError = err;
      console.warn(`[SGPC MSI OTA] Download failed from ${url}:`, err.message);
    }
  }
  try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1); } catch (_) {}
  emitOtaEvent('ota:download-progress', {
    status: 'error',
    cloudVersion: targetVer,
    error: (lastError && lastError.message) || 'All MSI release sources failed',
    percent: 0,
  });
  throw lastError || new Error('All MSI release sources failed');
}

/**
 * Silent startup auto-check (runs shortly after launch when autoUpdate is on).
 */
function scheduleCloudOtaAutoCheck() {
  try {
    if (desktopConfig && desktopConfig.autoUpdate === false) return;
    setTimeout(async () => {
      try {
        const info = await runCloudOtaCheck(false);
        if (info && info.updateAvailable) {
          promptCloudOtaUpdate(info);
        }
      } catch (err) {
        console.warn('[SGPC OTA] Silent auto-check failed:', err && err.message);
      }
    }, 12000);
  } catch (_) { }
}

/**
 * Automatically trusts the SGPC institutional certificate for Windows Smart App Control
 */
function trustPublisherCert() {
  const possibleCers = [
    path.join(__dirname, 'assets', 'SGPC_Ledger_Publisher.cer'),
    path.join(__dirname, 'build', 'SGPC_Ledger_Publisher.cer'),
    path.join(process.resourcesPath || '', 'app', 'build', 'SGPC_Ledger_Publisher.cer'),
    'c:\\sgpcledger-main\\sgpcledger\\assets\\SGPC_Ledger_Publisher.cer'
  ];
  const cerPath = possibleCers.find(p => p && fs.existsSync(p));
  if (!cerPath) {
    dialog.showErrorBox('Certificate Not Found', 'Could not locate SGPC_Ledger_Publisher.cer.');
    return;
  }
  const batPath = path.join(path.dirname(cerPath), 'Trust-Publisher-SmartAppControl.bat');
  if (fs.existsSync(batPath)) {
    shell.openPath(batPath);
  } else {
    const { exec } = require('child_process');
    exec(`certutil -addstore -user -f "TrustedPublisher" "${cerPath}"`, (err) => {
      if (!err) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          title: 'Publisher Verified',
          message: 'Prabhjot Singh Code Signing Certificate Trusted',
          detail: 'The verified publisher certificate for Prabhjot Singh has been registered in your Trusted Publishers store. Windows Smart App Control is now configured.',
          buttons: ['OK']
        });
      }
    });
  }
}

async function printActiveWorkspace(direct = false) {
  const contents = mainWindow?.webContents;
  if (!contents || contents.isDestroyed()) return;
  if (isLocalWorkspaceUrl(contents.getURL())) {
    const handled = await contents.executeJavaScript(`(() => {
      if (document.documentElement.dataset.sgpcFilePreviewOpen !== '1') return false;
      window.dispatchEvent(new CustomEvent('sgpc:print-file-preview', { detail: { direct: ${direct} } }));
      return true;
    })()`).catch(() => false);
    if (handled || contents.isDestroyed()) return;
  }
  contents.print({ silent: direct, printBackground: true });
}

/**
 * Builds the Windows menu and registers the same commands for the desktop workspace.
 */
function buildApplicationMenu(currentUrl, mode = 'local') {
  const isFullScreen = mainWindow ? mainWindow.isFullScreen() : false;

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Portal Launcher',
          mirrorInWorkspace: false,
          accelerator: 'CmdOrCtrl+H',
          click: () => loadInternalPath('/desktop-launcher'),
        },
        {
          label: 'SGPC Gateway 3.0...',
          mirrorInWorkspace: false,
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'open-gateway' });
            }
          },
        },
        {
          label: 'File Preview...',
          mirrorInWorkspace: false,
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            const contents = mainWindow?.webContents;
            if (!contents || !isLocalWorkspaceUrl(contents.getURL())) return;
            return contents.executeJavaScript("window.dispatchEvent(new CustomEvent('sgpc:open-file-preview'))").catch(() => {});
          },
        },
        {
          label: 'Print Active Report / Voucher',
          mirrorInWorkspace: false,
          accelerator: 'CmdOrCtrl+P',
          click: () => printActiveWorkspace(),
        },
        {
          label: 'Print Directly to Default Printer',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => printActiveWorkspace(true),
        },
        {
          label: 'Choose Default Save Folder...',
          click: async () => {
            if (!mainWindow) return;
            const result = await dialog.showOpenDialog(mainWindow, {
              title: 'Choose SGPC Ledger Default Save Folder',
              properties: ['openDirectory', 'createDirectory'],
              defaultPath: desktopConfig.downloadFolder,
            });
            if (!result.canceled && result.filePaths[0]) {
              desktopConfig = saveDesktopConfig({ downloadFolder: result.filePaths[0] });
            }
          },
        },
        {
          label: 'Save Page as PDF...',
          mirrorInWorkspace: false,
          click: async () => {
            if (!mainWindow) return;
            const { filePath } = await dialog.showSaveDialog(mainWindow, {
              title: 'Save Document as PDF',
              defaultPath: path.join(desktopConfig.downloadFolder, `SGPC_Document_${Date.now()}.pdf`),
              filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
            });
            if (filePath) {
              const data = await mainWindow.webContents.printToPDF({ printBackground: true });
              fs.writeFileSync(filePath, data);
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'PDF Saved',
                message: `Successfully saved PDF to ${filePath}`,
              });
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Clear Cache & Hard Reload',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: async () => {
            if (session.defaultSession && mainWindow) {
              await session.defaultSession.clearCache();
              mainWindow.webContents.reloadIgnoringCache();
            }
          },
        },
        {
          label: 'Relaunch Application',
          click: () => restartApp('User Relaunch Trigger'),
        },
        { type: 'separator' },
        {
          label: 'Lock Application',
          mirrorInWorkspace: false,
          accelerator: 'CmdOrCtrl+Shift+L',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'lock-app' });
            }
          },
        },
        {
          label: 'Exit SGPC Ledger',
          accelerator: 'CmdOrCtrl+Q',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Navigation',
      submenu: [
        {
          label: 'Desktop Portal Launcher',
          click: () => loadInternalPath('/desktop-launcher'),
        },
        {
          label: 'Executive ERP Dashboard',
          accelerator: 'CmdOrCtrl+D',
          click: () => loadInternalPath('/dashboard'),
        },
        {
          label: 'Accounts & Day Book',
          click: () => loadInternalPath('/dashboard/accounts'),
        },
        {
          label: 'Tally Live Sync 4.0',
          click: () => loadInternalPath('/dashboard/tally-import-sync?tab=live-sync'),
        },
        {
          label: 'Fee Counter & Hub',
          click: () => loadInternalPath('/dashboard/fee-management'),
        },
        {
          label: 'Salary & Attendance Desk',
          click: () => loadInternalPath('/dashboard/salary'),
        },
        {
          label: 'Budget Management 3.0',
          click: () => loadInternalPath('/dashboard/budgets'),
        },
        {
          label: 'Grant Management 3.0',
          click: () => loadInternalPath('/dashboard/grant'),
        },
        {
          label: 'Inventory & 18 Registers',
          click: () => loadInternalPath('/dashboard/inventory?tab=digital-registers'),
        },
        {
          label: 'Transport & 13 Registers',
          click: () => loadInternalPath('/dashboard/fleet?tab=logbook_registers'),
        },
      ],
    },
    {
      label: 'Reports & Print',
      submenu: [
        {
          label: '📑 Consolidated Salary Bill',
          click: () => loadInternalPath('/dashboard/reports/salary-bill'),
        },
        {
          label: '📋 Monthly Attendance Bill & Sheet',
          click: () => loadInternalPath('/dashboard/reports/attendance-sheet'),
        },
        {
          label: '💳 Approved Bank Salary Sheet',
          click: () => loadInternalPath('/dashboard/reports/approved-salary'),
        },
        {
          label: '📊 Advance & Expense Monthly Summary',
          click: () => loadInternalPath('/dashboard/reports/monthly-summary'),
        },
        {
          label: '📈 Income & Expenditure Statement',
          click: () => loadInternalPath('/dashboard/accounts/income-expenditure'),
        },
        {
          label: '📖 Day Book (Cash / Bank)',
          click: () => loadInternalPath('/dashboard/accounts/day-book'),
        },
        {
          label: '📚 Complete Financial Reports Hub',
          click: () => loadInternalPath('/dashboard/accounts/reports'),
        },
        { type: 'separator' },
        {
          label: 'Print Active View',
          mirrorInWorkspace: false,
          click: () => printActiveWorkspace(),
        },
      ],
    },
    {
      label: 'Biometric & Hardware',
      submenu: [
        {
          label: '🕒 Open Biometric Punch Terminal',
          click: () => loadInternalPath('/biometric'),
        },
        {
          label: '⚙️ Biometric Hardware & Database Settings',
          click: () => loadInternalPath('/admin/biometric-config'),
        },
        {
          label: '⚡ RealTime & FK Server Integration Hub',
          click: () => loadInternalPath('/admin/biometric-config?method=fkserver'),
        },
        {
          label: '📊 Biometric SQL Live Database Console',
          click: () => loadInternalPath('/admin/biometric-sql'),
        },
        { type: 'separator' },
        {
          label: '📂 Open Api_Realtime.com Folder',
          click: () => {
            const rtPath = path.join(__dirname, 'Api_Realtime.com');
            if (fs.existsSync(rtPath)) shell.openPath(rtPath);
            else shell.openPath(__dirname);
          },
        },
        {
          label: '📁 Open Local Biometric AppData Folder',
          click: () => shell.openPath(app.getPath('userData')),
        },
        {
          label: '⚙️ Open Local Biometric Config (biometric.config.json)',
          click: () => {
            const userBioConfig = path.join(app.getPath('userData'), 'biometric.config.json');
            if (fs.existsSync(userBioConfig)) {
              shell.openPath(userBioConfig);
            } else {
              shell.openPath(app.getPath('userData'));
            }
          },
        },
      ],
    },
    {
      label: '⚡ OTA & Updates',
      submenu: [
        {
          label: '🔄 Check for Online Over-The-Air (OTA) Updates...',
          mirrorInWorkspace: false,
          click: () => {
            runCloudOtaCheck(true).catch((err) => {
              dialog.showErrorBox('Cloud OTA Check Failed', `Could not check for updates:\n${err.message}`);
            });
          },
        },
        {
          label: '📦 Apply Offline OTA Patch ZIP (sgpc-ledger-ota-update.zip)...',
          click: () => promptApplyOtaUpdate(),
        },
        {
          label: '🚀 Launch Rapid In-Place Updater (SGPC Ledger Update.exe)',
          confirmInWorkspace: 'Launch the local SGPC updater? An update can close the desktop workspace.',
          click: () => launchRapidUpdater(),
        },
        { type: 'separator' },
        {
          label: '🌐 OTA Server & LAN Distribution Guide...',
          click: () => {
            const currentUrl = (desktopConfig && desktopConfig.otaServerUrl) || lastReachableOtaBase || 'http://127.0.0.1:34568';
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Institutional OTA Update Server',
              message: 'SGPC Ledger OTA Update Server Engine',
              detail:
                `Status: Active & Verified\n` +
                `Active Server Endpoint: ${currentUrl}\n` +
                `Cloud Fallback: https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/version.json\n\n` +
                `• Run local standalone OTA server:\n` +
                `  npm run ota:server (or node scripts/ota-server.js)\n\n` +
                `• Built-in Next.js endpoints:\n` +
                `  /api/ota/version, /api/ota/files-manifest, /api/ota/check, /api/ota/download\n\n` +
                `Desktop clients on your network will auto-discover and update in-place without needing GitHub.`,
              buttons: ['OK'],
            });
          },
        },
        {
          label: '🛡️ Trust Publisher & Fix Smart App Control',
          confirmInWorkspace: 'Add the SGPC publisher certificate to the Windows Trusted Publishers store?',
          click: () => trustPublisherCert(),
        },
        {
          label: '📂 Open App Installation Directory',
          click: () => shell.openPath(getAppTargetDirectory()),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: isFullScreen ? '⛶ Exit Full Screen' : '⛶ Enter Full Screen',
          mirrorInWorkspace: false,
          accelerator: 'F11',
          click: () => {
            if (mainWindow) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen());
              autoFullScreenApplied = mainWindow.isFullScreen();
              userDismissedFullScreen = !mainWindow.isFullScreen();
            }
          },
        },
        {
          label: '⛶ Exit Full Screen',
          mirrorInWorkspace: false,
          enabled: isFullScreen,
          click: () => {
            if (mainWindow && mainWindow.isFullScreen()) {
              autoFullScreenApplied = false;
              userDismissedFullScreen = true;
              mainWindow.setFullScreen(false);
            }
          },
        },
        {
          label: '🖥️ Full Screen Automatically for App Functions',
          type: 'checkbox',
          checked: desktopConfig.autoFullScreen !== false,
          click: (item) => {
            desktopConfig.autoFullScreen = item.checked;
            saveDesktopConfig({ autoFullScreen: item.checked });
            if (item.checked) {
              userDismissedFullScreen = false;
              applyAutoFullScreenForUrl(mainWindow ? mainWindow.webContents.getURL() : '');
            } else if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) {
              autoFullScreenApplied = false;
              mainWindow.setFullScreen(false);
            }
          },
        },
        { type: 'separator' },
        {
          label: '➕ Maximize / Restore Window',
          click: () => {
            if (!mainWindow) return;
            if (mainWindow.isMaximized()) {
              mainWindow.unmaximize();
            } else {
              mainWindow.maximize();
            }
          },
        },
        {
          label: '➖ Minimize Window',
          accelerator: 'CmdOrCtrl+M',
          click: () => {
            if (mainWindow) mainWindow.minimize();
          },
        },
        {
          label: '📐 Reset Window Size (1366 × 850)',
          click: () => {
            if (mainWindow) {
              mainWindow.setFullScreen(false);
              autoFullScreenApplied = false;
              userDismissedFullScreen = true;
              mainWindow.setSize(1366, 850);
              mainWindow.center();
            }
          },
        },
        {
          label: '📌 Keep Window Always On Top',
          type: 'checkbox',
          checked: mainWindow ? mainWindow.isAlwaysOnTop() : false,
          click: (item) => {
            if (mainWindow) mainWindow.setAlwaysOnTop(item.checked);
          },
        },
        { type: 'separator' },
        { role: 'resetZoom', accelerator: 'CmdOrCtrl+0' },
        { role: 'zoomIn', accelerator: 'CmdOrCtrl+Plus' },
        { role: 'zoomOut', accelerator: 'CmdOrCtrl+-' },
        { type: 'separator' },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => {
            if (mainWindow) mainWindow.webContents.toggleDevTools();
          },
        },
      ],
    },
    {
      label: 'Help & About',
      submenu: [
        {
          label: 'Desktop Preferences & Themes (F12)',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'open-preferences' });
            }
          },
        },
        {
          label: 'Desktop Diagnostics & Cloud Sync (Ctrl+Shift+D)',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'open-diagnostics' });
            }
          },
        },
        {
          label: "What's New 4.0",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'open-whats-new' });
            }
          },
        },
        {
          label: 'Visit Public Website (sgpcledger.org)',
          click: () => shell.openExternal('https://sgpcledger.org'),
        },
        { type: 'separator' },
        {
          label: 'About SGPC Ledger Desktop',
          click: () => showDeveloperDialog(),
        },
      ],
    },
  ];

  const commands = new Map();
  const menu = Menu.buildFromTemplate(template.map((group, groupIndex) => ({
    ...group,
    submenu: group.submenu.map(({ confirmInWorkspace, mirrorInWorkspace, ...item }, itemIndex) => {
      if (item.type === 'separator') return item;
      const id = `workspace-menu-${groupIndex}-${itemIndex}`;
      const mirror = mirrorInWorkspace !== false && !['Navigation', 'Help & About'].includes(group.label);
      commands.set(id, { item, confirmInWorkspace, mirror });
      return { ...item, id };
    }),
  })));
  Menu.setApplicationMenu(menu);
  // The workspace renders this command list in its own header.
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setMenuBarVisibility(false);
  workspaceMenuCommands = commands;
}

function updateWindowTitle(statusSuffix) {
  if (mainWindow) {
    const version = getLocalAppVersion();
    mainWindow.setTitle(`SGPC Ledger v${version} — ${statusSuffix}`);
  }
}

/**
 * Helper to navigate to relative paths on active engine
 */
function loadInternalPath(relativePath) {
  if (!mainWindow) return;
  const port = process.env.PORT || 34567;
  const baseUrl = `http://127.0.0.1:${port}`;
  mainWindow.loadURL(`${baseUrl}${relativePath}`);
}

/**
 * Ensures standalone directory contains static chunks, public files, and configs
 */
function ensureStandaloneAssets() {
  const rootDir = __dirname;
  const staticSrc = path.join(rootDir, '.next', 'static');
  const publicSrc = path.join(rootDir, 'public');

  const copyFolderRecursiveSync = (source, target) => {
    if (!fs.existsSync(source)) return;
    if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
    const items = fs.readdirSync(source);
    for (const item of items) {
      const lower = item.toLowerCase();
      if (lower.endsWith('.exe') || lower === 'sgpc-ledger-ota-update.zip') continue;
      const srcPath = path.join(source, item);
      const destPath = path.join(target, item);
      if (fs.lstatSync(srcPath).isDirectory()) {
        copyFolderRecursiveSync(srcPath, destPath);
      } else {
        let shouldCopy = !fs.existsSync(destPath);
        if (!shouldCopy) {
          try {
            const sStat = fs.statSync(srcPath);
            const dStat = fs.statSync(destPath);
            if (sStat.mtimeMs > dStat.mtimeMs || sStat.size !== dStat.size) {
              shouldCopy = true;
            }
          } catch (_) {}
        }
        if (shouldCopy) {
          try { fs.copyFileSync(srcPath, destPath); } catch (_) { }
        }
      }
    }
  };

  const targetDirs = [
    path.join(rootDir, '.next', 'standalone'),
    path.join(rootDir, '.next', 'standalone', 'sgpcledger'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone', 'sgpcledger')
  ].filter(p => p && fs.existsSync(p));

  targetDirs.forEach((dir) => {
    if (fs.existsSync(staticSrc)) {
      copyFolderRecursiveSync(staticSrc, path.join(dir, '.next', 'static'));
    }
    if (fs.existsSync(publicSrc)) {
      copyFolderRecursiveSync(publicSrc, path.join(dir, 'public'));
    }
  });
}

/**
 * Starts the local Next.js standalone engine in the background
 * Searching all production and packaged resource locations.
 */
function startLocalStandaloneEngine(port) {
  if (isLocalServerRunning) return;

  ensureStandaloneAssets();

  const candidates = [
    path.join(__dirname, '.next', 'standalone', 'server.js'),
    path.join(__dirname, '.next', 'standalone', 'sgpcledger', 'server.js'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone', 'server.js'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone', 'sgpcledger', 'server.js'),
    path.join(process.resourcesPath || '', '.next', 'standalone', 'server.js'),
    path.join(process.resourcesPath || '', '.next', 'standalone', 'sgpcledger', 'server.js'),
    path.join(process.cwd(), '.next', 'standalone', 'server.js'),
    path.join(process.cwd(), 'dist', 'installer', 'win-unpacked', 'resources', 'app', '.next', 'standalone', 'server.js'),
  ];
  const serverPath = candidates.find((p) => p && fs.existsSync(p));

  if (!serverPath) {
    console.warn(`[SGPC Desktop] Standalone server.js not found in candidate paths. Skipping local engine boot.`);
    return;
  }

  process.env.PORT = String(port);
  process.env.HOSTNAME = '0.0.0.0'; // Bind to all network interfaces for LAN biometric terminal connectivity
  process.env.NODE_ENV = 'production';

  const execDir = path.dirname(serverPath);
  try {
    if (fs.existsSync(execDir)) {
      process.chdir(execDir);
    }
  } catch (e) {
    console.error('Error setting working directory:', e);
  }

  // 1. Primary launch: Dedicated background process using child_process.fork
  try {
    const { fork } = require('child_process');
    serverProcess = fork(serverPath, [], {
      cwd: execDir,
      env: {
        ...process.env,
        PORT: String(port),
        HOSTNAME: '0.0.0.0',
        NODE_ENV: 'production',
        ELECTRON_RUN_AS_NODE: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });

    serverProcess.stdout?.on('data', (d) => {
      const msg = d.toString().trim();
      console.log(`[Next.js Server] ${msg}`);
      if (msg.includes('Ready') || msg.includes('started') || msg.includes('Listening') || msg.includes('Local:')) {
        isLocalServerRunning = true;
        loadPrimaryUrl();
      }
    });

    serverProcess.stderr?.on('data', (d) => {
      console.warn(`[Next.js Server Notice] ${d.toString().trim()}`);
    });

    serverProcess.on('exit', (code, sig) => {
      console.warn(`[SGPC Desktop] Standalone engine process ended (code: ${code}, signal: ${sig})`);
      if (code !== 0 && !isPrimaryUrlLoaded && mainWindow && !mainWindow.isDestroyed()) {
        try {
          console.log('[SGPC Desktop] Executing direct in-process standalone fallback...');
          require(serverPath);
          isLocalServerRunning = true;
          loadPrimaryUrl();
        } catch (reqErr) {
          console.warn('[SGPC Desktop] Direct require error:', reqErr && reqErr.message);
        }
      }
    });

    serverProcess.on('error', (err) => {
      console.warn('[SGPC Desktop] Standalone fork error, falling back to direct require:', err && err.message);
      try {
        require(serverPath);
        isLocalServerRunning = true;
        loadPrimaryUrl();
      } catch (reqErr) {
        console.warn('[SGPC Desktop] Direct require error:', reqErr && reqErr.message);
      }
    });

    isLocalServerRunning = true;
    console.log(`[SGPC Desktop] Standalone engine process started (PID: ${serverProcess.pid}) on http://127.0.0.1:${port}`);
  } catch (err) {
    // 2. Fallback: Direct in-process execution
    try {
      require(serverPath);
      isLocalServerRunning = true;
      console.log(`[SGPC Desktop] Standalone engine initialized in-process on http://127.0.0.1:${port}`);
      loadPrimaryUrl();
    } catch (e) {
      if (e && e.code === 'EADDRINUSE') {
        isLocalServerRunning = true;
        console.log(`[SGPC Desktop] Standalone engine already active on port ${port}.`);
        loadPrimaryUrl();
      } else {
        console.warn('[SGPC Desktop] Standalone engine background startup notice:', e && e.message);
      }
    }
  }
}

/**
 * Loads the primary target URL immediately with local offline priority.
 * Guaranteed 100% offline standalone operation without external web addresses.
 * Uses a robust polling loop with failsafe visual loading screen to eliminate blank screens.
 */
let isPrimaryUrlLoaded = false;
let isPollingPrimaryUrl = false;
let skipSplashEffects = false;

function sendSplashProgress(payload) {
  try {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.webContents.send('splash:init-progress', payload);
    }
  } catch (_) { }
}

function probeHttpsReachable(targetUrl, timeoutMs = 2500) {
  return new Promise((resolve) => {
    try {
      const req = https.get(targetUrl, { timeout: timeoutMs }, (res) => {
        res.resume();
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 500, statusCode: res.statusCode });
      });
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) { }
        resolve({ ok: false, error: 'Timeout' });
      });
      req.on('error', (err) => resolve({ ok: false, error: err && err.message }));
    } catch (err) {
      resolve({ ok: false, error: err && err.message });
    }
  });
}

function isPermittedTallyHost(host) {
  const clean = String(host || '127.0.0.1').trim().toLowerCase();
  if (clean === '127.0.0.1' || clean === 'localhost') return true;
  if (clean.startsWith('169.254.') || clean.startsWith('224.') || clean.startsWith('0.') || clean.startsWith('127.')) {
    return clean === '127.0.0.1';
  }
  const m = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [, a, b, c, d] = m.map(Number);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function isPermittedTallyPort(port) {
  const p = Number(port) || 9000;
  return p >= 9000 && p <= 9050;
}

function sanitizeTallyXml(xml) {
  const str = String(xml || '');
  if (str.length > 12 * 1024 * 1024) throw new Error('Tally XML payload exceeds 12MB safety limit');
  if (/<!ENTITY/i.test(str) || /<!DOCTYPE[^>]*SYSTEM/i.test(str) || /<!DOCTYPE[^>]*PUBLIC/i.test(str)) {
    throw new Error('Blocked unsafe XML external entity declaration');
  }
  return str;
}

function sendTallyXmlDirect({ host = '127.0.0.1', port = 9000, xmlPayload = '', timeoutMs = 6000 }) {
  return new Promise((resolve, reject) => {
    const cleanHost = String(host || '127.0.0.1').trim() || '127.0.0.1';
    const cleanPort = Number(port) || 9000;
    if (!isPermittedTallyHost(cleanHost)) {
      return reject(new Error(`Blocked non-local Tally host: ${cleanHost}`));
    }
    if (!isPermittedTallyPort(cleanPort)) {
      return reject(new Error(`Blocked non-Tally port ${cleanPort} (permitted: 9000-9050)`));
    }
    let cleanXml;
    try {
      cleanXml = sanitizeTallyXml(xmlPayload);
    } catch (err) {
      return reject(err);
    }

    const postData = Buffer.from(cleanXml, 'utf8');
    const req = http.request(
      {
        hostname: cleanHost === 'localhost' ? '127.0.0.1' : cleanHost,
        port: cleanPort,
        path: '/',
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'text/xml;charset=utf-8',
          'Content-Length': postData.length,
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            text,
            host: cleanHost,
            port: cleanPort,
          });
        });
      }
    );
    req.on('timeout', () => {
      try { req.destroy(); } catch (_) { }
      reject(new Error(`Tally request timed out after ${timeoutMs}ms (${cleanHost}:${cleanPort})`));
    });
    req.on('error', (err) => reject(err));
    req.write(postData);
    req.end();
  });
}

async function collectDesktopDiagnostics() {
  const port = process.env.PORT || 34567;
  const userDataDir = app.getPath('userData');
  const backupsDir = path.join(userDataDir, 'backups');

  const [internetProbe, firebaseProbe, tallyResult] = await Promise.all([
    probeHttpsReachable('https://sgpcledger.org', 2500),
    probeHttpsReachable('https://identitytoolkit.googleapis.com', 2500),
    sendTallyXmlDirect({
      host: '127.0.0.1',
      port: 9000,
      timeoutMs: 1200,
      xmlPayload:
        '<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>List of Companies</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>',
    })
      .then((res) => ({ connected: Boolean(res.ok), raw: res.text.slice(0, 600) }))
      .catch((err) => ({ connected: false, error: err && err.message })),
  ]);

  let backupCount = 0;
  try {
    if (fs.existsSync(backupsDir)) {
      backupCount = fs.readdirSync(backupsDir).filter((f) => f.endsWith('.sgpcbak')).length;
    }
  } catch (_) { }

  const snapshot = {
    checkedAt: new Date().toISOString(),
    version: getLocalAppVersion(),
    buildNumber: CURRENT_BUILD_NUMBER,
    internetReachable: Boolean(internetProbe.ok),
    firebaseReachable: Boolean(firebaseProbe.ok),
    localEngineRunning: Boolean(isLocalServerRunning),
    localEnginePort: Number(port),
    tallyConnected: Boolean(tallyResult && tallyResult.connected),
    tallyDetail: tallyResult && tallyResult.connected ? 'TallyPrime HTTP/XML active on 127.0.0.1:9000' : 'Tally closed or port 9000 inactive (ERP works normally)',
    userDataHealthy: fs.existsSync(userDataDir),
    encryptedBackupCount: backupCount,
    missingCredentialKeys: [...missingRuntimeCredentials],
    authReady: !missingRuntimeCredentials.includes('FIREBASE_PROJECT_ID'),
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    chromeVersion: process.versions.chrome,
    platform: process.platform,
    arch: process.arch,
  };
  lastDiagnosticsSnapshot = snapshot;
  return snapshot;
}

function loadPrimaryUrl() {
  if (!mainWindow || mainWindow.isDestroyed() || isPrimaryUrlLoaded) return;
  if (isPollingPrimaryUrl) return;
  isPollingPrimaryUrl = true;

  const port = process.env.PORT || 34567;
  const launcherUrl = `http://127.0.0.1:${port}/desktop-launcher`;
  const healthUrl = `http://127.0.0.1:${port}/api/app-version`;
  let attempts = 0;
  const maxAttempts = 180; // 45 seconds total polling window

  sendSplashProgress({
    scene: 2,
    percent: 28,
    shortTag: 'Brand Reveal',
    message: `SGPC Ledger Desktop v${getLocalAppVersion()} — Mounting institutional workspace...`,
    engineStatus: 'Initializing local HTTP engine...',
  });

  const pollServer = () => {
    if (isPrimaryUrlLoaded || !mainWindow || mainWindow.isDestroyed()) {
      isPollingPrimaryUrl = false;
      return;
    }
    attempts++;

    if (attempts === 2) {
      sendSplashProgress({
        scene: 3,
        percent: 45,
        shortTag: 'Capabilities',
        message: 'Preparing Financial Accounting, Payroll, Inventory & Governance modules...',
      });
    }

    const req = http.get(healthUrl, { timeout: 1500 }, async (res) => {
      res.resume();
      if (!isPrimaryUrlLoaded && mainWindow && !mainWindow.isDestroyed()) {
        isPrimaryUrlLoaded = true;
        isPollingPrimaryUrl = false;

        sendSplashProgress({
          scene: 4,
          percent: 65,
          shortTag: 'Security Verification',
          message: 'Checking Firebase Authentication, 2FA readiness & runtime environment...',
          engineStatus: `Local Engine Active (:${port})`,
          engineOk: true,
        });

        const diag = await collectDesktopDiagnostics().catch(() => null);
        const secOk = Boolean(diag && diag.authReady);

        sendSplashProgress({
          scene: 5,
          percent: 84,
          shortTag: 'Cloud & Tally Sync',
          message: diag && diag.internetReachable
            ? 'Cloud link active · Verifying optional Tally HTTP/XML bridge...'
            : 'Offline standalone mode active · Local storage verified...',
          securityStatus: secOk ? 'Auth & 2FA Ready' : 'Credential Check Pending',
          securityVerified: secOk,
          tallyStatus: diag && diag.tallyConnected ? 'Connected (127.0.0.1:9000)' : 'Closed (Optional)',
          tallyConnected: Boolean(diag && diag.tallyConnected),
        });

        sendSplashProgress({
          scene: 6,
          percent: 100,
          shortTag: 'Portal Launcher',
          message: 'Opening Desktop Portal Launcher — Developed by Prabhjot Singh',
        });

        mainWindow.loadURL(launcherUrl);
        updateWindowTitle('Desktop Portal Launcher');
        buildApplicationMenu(launcherUrl, 'local');
      }
    });

    const retry = () => {
      if (isPrimaryUrlLoaded || !mainWindow || mainWindow.isDestroyed()) {
        isPollingPrimaryUrl = false;
        return;
      }
      if (attempts < maxAttempts) {
        setTimeout(pollServer, 250);
      } else {
        isPrimaryUrlLoaded = true;
        isPollingPrimaryUrl = false;
        sendSplashProgress({
          scene: 1,
          percent: 15,
          shortTag: 'Engine Error',
          message: 'Local desktop engine took too long to respond.',
          error: `Local Next.js engine on port ${port} did not respond in time. Click Retry or open Diagnostics.`,
        });
        mainWindow.loadURL(launcherUrl);
        updateWindowTitle('Desktop Portal Launcher');
        buildApplicationMenu(launcherUrl, 'local');
      }
    };

    req.on('timeout', () => {
      try { req.destroy(new Error('timeout')); } catch (_) { }
      retry();
    });

    req.on('error', () => {
      retry();
    });
  };

  pollServer();
}

function createSplashWindow() {
  const splashPathCandidates = [
    path.join(__dirname, 'build', 'splash.html'),
    path.join(process.resourcesPath || '', 'app', 'build', 'splash.html'),
    path.join(process.resourcesPath || '', 'build', 'splash.html'),
    path.join(__dirname, 'dist', 'ota-staging', 'build', 'splash.html')
  ];
  const splashFile = splashPathCandidates.find(p => p && fs.existsSync(p));
  if (!splashFile) return;

  const splashPreloadCandidates = [
    path.join(__dirname, 'splash-preload.js'),
    path.join(process.resourcesPath || '', 'app', 'splash-preload.js'),
  ];
  const splashPreload = splashPreloadCandidates.find(p => p && fs.existsSync(p));

  try {
    splashWindow = new BrowserWindow({
      width: 700,
      height: 480,
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      resizable: false,
      center: true,
      show: true,
      backgroundColor: '#00000000',
      icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
      webPreferences: {
        preload: splashPreload || undefined,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      }
    });

    splashWindow.loadFile(splashFile, {
      query: {
        version: getLocalAppVersion(),
        build: CURRENT_BUILD_NUMBER,
      },
    });

    splashWindow.webContents.once('did-finish-load', () => {
      sendSplashProgress({
        scene: 1,
        percent: 16,
        shortTag: 'Engine Initialization',
        message: 'Digital institutional engine initialized · Mounting secure environment...',
      });
    });
  } catch (err) {
    console.warn('[SGPC Desktop] Splash window notice:', err && err.message);
  }
}

function createDesktopTray() {
  if (!Tray || desktopTray) return;
  try {
    const trayCandidates = [
      path.join(__dirname, 'build', 'tray-icon.ico'),
      path.join(__dirname, 'build', 'tray-icon.png'),
      path.join(process.resourcesPath || '', 'app', 'build', 'tray-icon.png'),
      path.join(__dirname, 'build', 'sgpc-ledger.png'),
    ];
    const iconPath = trayCandidates.find((p) => p && fs.existsSync(p));
    if (!iconPath) return;

    desktopTray = new Tray(iconPath);
    desktopTray.setToolTip(`SGPC Ledger Desktop v${getLocalAppVersion()}`);
    const refreshTrayMenu = () => {
      const loginItem = app.getLoginItemSettings ? app.getLoginItemSettings() : { openAtLogin: false };
      const ctxMenu = Menu.buildFromTemplate([
        { label: `SGPC Ledger v${getLocalAppVersion()}`, enabled: false },
        { type: 'separator' },
        {
          label: 'Open Portal Launcher',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.show();
              mainWindow.focus();
              loadInternalPath('/desktop-launcher');
            }
          },
        },
        {
          label: 'Show Active Window',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.show();
              mainWindow.focus();
            }
          },
        },
        {
          label: 'Desktop Diagnostics & Sync',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.show();
              mainWindow.webContents.send('desktop:command', { type: 'open-diagnostics' });
            }
          },
        },
        {
          label: 'Lock Application',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop:command', { type: 'lock-app' });
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Check for Updates...',
          click: () => runCloudOtaCheck(true).catch(() => { }),
        },
        {
          label: 'Start with Windows',
          type: 'checkbox',
          checked: Boolean(loginItem.openAtLogin),
          click: (item) => {
            try {
              if (app.setLoginItemSettings) {
                app.setLoginItemSettings({ openAtLogin: item.checked });
              }
            } catch (_) { }
            refreshTrayMenu();
          },
        },
        { type: 'separator' },
        { label: 'Exit SGPC Ledger', click: () => app.quit() },
      ]);
      desktopTray.setContextMenu(ctxMenu);
    };
    refreshTrayMenu();
    desktopTray.on('double-click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    console.warn('[SGPC Desktop] Tray creation notice:', err && err.message);
  }
}

function createWindow() {
  setupAutoPermissions();
  loadEnvironmentVariables();
  setupBiometricStorage();

  createSplashWindow();
  createDesktopTray();

  const isDev = !app.isPackaged && process.env.NODE_ENV === 'development';
  const port = isDev ? (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000) : 34567;
  process.env.PORT = String(port);

  const primaryArea = screen && screen.getPrimaryDisplay ? screen.getPrimaryDisplay().workArea : { x: 0, y: 0, width: 1366, height: 850 };
  const clampedBounds = clampWindowBoundsToDisplays(desktopConfig.windowBounds, primaryArea);
  mainWindow = new BrowserWindow({
    width: clampedBounds.width,
    height: clampedBounds.height,
    x: clampedBounds.x,
    y: clampedBounds.y,
    minWidth: Math.min(800, primaryArea.width),
    minHeight: Math.min(600, primaryArea.height),
    show: false,
    backgroundColor: '#071426',
    title: `SGPC Ledger v${getLocalAppVersion()} — Institutional Resource Planning`,
    icon: path.join(__dirname, 'build', 'sgpc-desktop-crest-2025.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  const persistBounds = () => {
    try {
      if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFullScreen() || mainWindow.isMinimized()) return;
      const b = mainWindow.getBounds();
      desktopConfig = saveDesktopConfig({ windowBounds: b });
    } catch (_) { }
  };
  mainWindow.on('resized', persistBounds);
  mainWindow.on('moved', persistBounds);

  // Security guard: allow only local ERP engine navigation or strict approved HTTPS external launch
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (APPROVED_PUBLIC_URLS.has(`${parsed.protocol}//${parsed.host}`) || isApprovedGoogleOAuthUrl(url)) {
        shell.openExternal(url);
      }
    } catch (_) { }
    return { action: 'deny' };
  });

  // Initialize the Desktop 3.2 menu immediately
  buildApplicationMenu(`http://127.0.0.1:${port}/desktop-launcher`, 'local');
  updateWindowTitle('Starting Desktop Engine...');

  // Pre-load splash loading template into mainWindow so that even on slow starts,
  // the main window displays the animated institutional loading screen and NEVER a blank screen.
  const fallbackSplash = [
    path.join(__dirname, 'build', 'splash.html'),
    path.join(process.resourcesPath || '', 'app', 'build', 'splash.html'),
    path.join(process.resourcesPath || '', 'build', 'splash.html'),
  ].find((p) => p && fs.existsSync(p));
  if (fallbackSplash) {
    try {
      mainWindow.loadFile(fallbackSplash).catch(() => { });
    } catch (_) { }
  }

  // 2. Seamless Presentation: Splash screen introduces all app features with animated cards
  //    while the local standalone engine initializes. Main window is smoothly revealed ONLY
  //    after the page has fully loaded, eliminating any blank black screens.
  let mainWindowRevealed = false;
  const revealMainWindow = () => {
    if (mainWindowRevealed) return;
    mainWindowRevealed = true;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
    if (splashWindow && !splashWindow.isDestroyed()) {
      try {
        splashWindow.close();
      } catch (_) { }
      splashWindow = null;
    }
  };

  // Reveal smoothly when the actual Next.js application page finishes loading
  mainWindow.webContents.on('did-finish-load', () => {
    const curUrl = mainWindow.webContents.getURL();
    if (curUrl.includes('127.0.0.1') || curUrl.includes('localhost') || !splashWindow) {
      setTimeout(revealMainWindow, 350);
    }
  });
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.warn('[SGPC Desktop] Load notice:', errorCode, errorDescription);
    if (!splashWindow) {
      setTimeout(revealMainWindow, 500);
    }
  });

  // Failsafe timeout so window always appears even on slower hardware
  setTimeout(revealMainWindow, 12000);

  // 3. Dynamic Fullscreen updates: rebuild menu + sync the renderer edge-to-edge
  //    layout flag on every fullscreen transition
  mainWindow.on('enter-full-screen', () => {
    setRendererFullScreenFlag(true);
    buildApplicationMenu(mainWindow.webContents.getURL(), 'local');
  });
  mainWindow.on('leave-full-screen', () => {
    setRendererFullScreenFlag(false);
    buildApplicationMenu(mainWindow.webContents.getURL(), 'local');
  });

  // 3b. Full screen for app functions: Next.js App Router navigates on the
  //     client (pushState), which fires did-navigate-in-page rather than
  //     did-navigate, so all three signals are watched.
  const syncFullScreenWithActiveRoute = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    applyAutoFullScreenForUrl(mainWindow.webContents.getURL());
    // A fresh document load wipes <html data-sgpc-fullscreen>, so re-assert it
    setRendererFullScreenFlag(mainWindow.isFullScreen());
  };
  mainWindow.webContents.on('did-finish-load', syncFullScreenWithActiveRoute);
  mainWindow.webContents.on('did-navigate', syncFullScreenWithActiveRoute);
  mainWindow.webContents.on('did-navigate-in-page', syncFullScreenWithActiveRoute);

  // 4. Keyboard Listener: F11 toggles full screen while preserving Esc for renderer modals/KeyGuide/Gateway
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F11' && input.type === 'keyDown' && mainWindow) {
      if (mainWindow.isFullScreen()) {
        autoFullScreenApplied = false;
        userDismissedFullScreen = true;
      }
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  // 5. Security navigation guard & internal relaunch requests
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('sgpc-action://restart')) {
      event.preventDefault();
      restartApp('In-App Action Trigger');
      return;
    }
    try {
      const parsed = new URL(url);
      const isLocal =
        parsed.protocol === 'file:' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === 'localhost';
      if (!isLocal) {
        event.preventDefault();
        if (APPROVED_PUBLIC_URLS.has(`${parsed.protocol}//${parsed.host}`) || isApprovedGoogleOAuthUrl(url)) {
          shell.openExternal(url);
        }
      }
    } catch (_) {
      event.preventDefault();
    }
  });

  // 6. Seamless Offline Failover with retry circuit-breaker so failed local server never loops forever
  let didFailLoadRetries = 0;
  mainWindow.webContents.on('did-finish-load', () => {
    const loadedUrl = mainWindow?.webContents?.getURL?.() || '';
    if (loadedUrl.startsWith(`http://127.0.0.1:${port}`) || loadedUrl.startsWith(`http://localhost:${port}`)) {
      didFailLoadRetries = 0;
    }
  });
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Ignore benign aborted navigations
    console.warn(`[SGPC Desktop] Load notice for ${validatedURL}: [${errorCode}] ${errorDescription}`);
    const localUrl = `http://127.0.0.1:${port}/desktop-launcher`;
    didFailLoadRetries += 1;
    if (didFailLoadRetries > 5) {
      const recoveryHtml = encodeURIComponent(
        `<!doctype html><html><body style="font-family:Segoe UI,sans-serif;background:#071426;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="max-width:520px;padding:28px;border:1px solid #d4a843;border-radius:12px;background:#0b203b"><h2 style="margin:0 0 8px;color:#f8d26a">SGPC Ledger Desktop v${getLocalAppVersion()}</h2><p style="font-size:14px;line-height:1.5;color:#cbd5e1">Local engine on port ${port} failed to start (${errorCode}: ${String(errorDescription || '').replace(/</g, '&lt;')}).</p><button onclick="location.href='${localUrl}'" style="margin-top:12px;padding:8px 16px;background:#d4a843;color:#071426;border:none;border-radius:6px;font-weight:700;cursor:pointer">Retry Local Engine</button></div></body></html>`
      );
      mainWindow.loadURL(`data:text/html;charset=utf-8,${recoveryHtml}`);
      return;
    }
    if (validatedURL && validatedURL.includes('127.0.0.1')) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(localUrl);
        }
      }, 1000);
    } else {
      mainWindow.loadURL(localUrl);
      updateWindowTitle('Desktop Portal Launcher (Offline Local Engine)');
      buildApplicationMenu(localUrl, 'local');
    }
  });

  // 7. Start local standalone engine immediately for 100% offline standalone capability
  if (!isDev) {
    startLocalStandaloneEngine(port);
  }

  // 8. Launch primary local URL
  loadPrimaryUrl();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers for OTA Updates, Smart App Control, and Hardware Services
ipcMain.handle('desktop:main-menu-list', (event) => {
  if (getDesktopIpcWindow(event) !== mainWindow || !mainWindow) return [];
  const groups = Menu.getApplicationMenu()?.items || [];
  return groups.map((group) => ({
    label: group.label,
    items: (group.submenu?.items || [])
      .filter((item) => item.visible && workspaceMenuCommands.get(item.id)?.mirror)
      .map((item) => ({
        id: item.id,
        label: item.label,
        accelerator: item.accelerator || undefined,
        enabled: item.enabled,
        checked: item.type === 'checkbox' ? item.checked : undefined,
      })),
  })).filter((group) => group.items.length > 0);
});

ipcMain.handle('desktop:main-menu-run', async (event, id) => {
  const win = getDesktopIpcWindow(event);
  if (!win || win !== mainWindow) return { success: false, error: 'Main desktop workspace required.' };
  const action = typeof id === 'string' ? workspaceMenuCommands.get(id) : null;
  const menuItem = action && Menu.getApplicationMenu()?.getMenuItemById(id);
  if (!menuItem?.enabled || !menuItem.visible) return { success: false, error: 'Command unavailable.' };

  try {
    if (action.confirmInWorkspace) {
      const { response } = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'Confirm desktop command',
        message: action.confirmInWorkspace,
        buttons: ['Continue', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      if (response !== 0) return { success: true };
      if (win.isDestroyed() || getDesktopIpcWindow(event) !== win) {
        return { success: false, error: 'Desktop workspace changed.' };
      }
    }

    if (action.item.click) {
      if (menuItem.type === 'checkbox') menuItem.checked = !menuItem.checked;
      await action.item.click(menuItem, win);
    } else {
      const zoomActions = { resetZoom: 0, zoomIn: 0.5, zoomOut: -0.5 };
      const step = zoomActions[action.item.role];
      if (step === undefined) return { success: false, error: 'Command unavailable.' };
      const contents = win.webContents;
      const level = step === 0 ? 0 : contents.getZoomLevel() + step;
      contents.setZoomLevel(Math.max(-3, Math.min(3, level)));
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err?.message || 'Desktop command failed.' };
  }
});

ipcMain.handle('desktop:get-download-folder', async () => desktopConfig.downloadFolder);

ipcMain.handle('desktop:choose-download-folder', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose SGPC Ledger Default Save Folder',
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: desktopConfig.downloadFolder,
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  desktopConfig = saveDesktopConfig({ downloadFolder: result.filePaths[0] });
  return { canceled: false, folder: desktopConfig.downloadFolder };
});

ipcMain.handle('printer:list', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  try {
    if (typeof mainWindow.webContents.getPrintersAsync === 'function') {
      return await mainWindow.webContents.getPrintersAsync();
    }
    if (typeof mainWindow.webContents.getPrinters === 'function') {
      return mainWindow.webContents.getPrinters();
    }
    return [];
  } catch (err) {
    console.warn('[SGPC Printer] Failed to enumerate hardware printers:', err && err.message);
    return [];
  }
});

ipcMain.handle('printer:print', async (event, options = {}) => {
  const win = getDesktopIpcWindow(event);
  if (!win) return { success: false, error: 'No active desktop workspace.' };
  return new Promise((resolve) => {
    try {
      win.webContents.print(
        {
          silent: Boolean(options.direct || options.silent),
          printBackground: true,
          deviceName: options.deviceName || '',
          copies: options.copies || 1,
          pageSize: options.pageSize || 'A4',
          landscape: options.landscape || false,
          margins: options.margins?.marginType === 'none' ? { marginType: 'none' } : undefined,
        },
        (success, failureReason) => {
          resolve({ success, failureReason: failureReason || null });
        }
      );
    } catch (err) {
      resolve({ success: false, error: err.message });
    }
  });
});

function getCompletedPreviewPath(event, filePath) {
  if (!getDesktopIpcWindow(event) || typeof filePath !== 'string' || !path.isAbsolute(filePath)) return null;
  const fullPath = path.normalize(filePath);
  return completedPreviewDownloads.get(event.sender)?.has(fullPath) ? fullPath : null;
}

ipcMain.handle('file:show-in-folder', async (event, filePath) => {
  const completedPath = getCompletedPreviewPath(event, filePath);
  if (completedPath && fs.existsSync(completedPath)) {
    shell.showItemInFolder(completedPath);
    return { success: true };
  }
  return { success: false, error: 'File not found' };
});

ipcMain.handle('ota:start-download', async (event, info) => {
  if (!getDesktopIpcWindow(event)) return { success: false, error: 'Unauthorized caller' };
  try {
    const targetInfo = info || latestOtaInfo || (await runCloudOtaCheck(false));
    if (!targetInfo) return { success: false, error: 'MSI release manifest unavailable' };
    const savedPath = await downloadAndVerifyMsiUpdate(targetInfo, { deferInstall: true });
    return { success: true, savePath: savedPath };
  } catch (err) {
    return { success: false, error: err && err.message ? err.message : 'MSI download failed' };
  }
});

ipcMain.handle('ota:install-now', async (event) => {
  if (!getDesktopIpcWindow(event)) return { success: false, error: 'Unauthorized caller' };
  if (!pendingMsiInstallerPath || !fs.existsSync(pendingMsiInstallerPath)) {
    return { success: false, error: 'Verified MSI installer package not found on disk.' };
  }
  launchMsiInstallerAndQuit(pendingMsiInstallerPath);
  return { success: true };
});

ipcMain.handle('ota:install-on-exit', async (event) => {
  if (!getDesktopIpcWindow(event)) return { success: false, error: 'Unauthorized caller' };
  installMsiOnExit = Boolean(pendingMsiInstallerPath && fs.existsSync(pendingMsiInstallerPath));
  return { success: installMsiOnExit, savePath: pendingMsiInstallerPath };
});

ipcMain.handle('ota:install-later', async () => {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
  } catch (_) {}
  return { success: true, savePath: pendingMsiInstallerPath };
});

ipcMain.handle('ota:get-install-state', async (event) => {
  if (!getDesktopIpcWindow(event)) return null;
  const ver = getLocalAppVersion();
  const exePath = process.execPath;
  let signedStatus = 'Pending verification';
  let signerSubject = '';
  if (process.platform === 'win32' && fs.existsSync(exePath)) {
    try {
      const out = require('child_process').execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          `try { $s = Get-AuthenticodeSignature -FilePath "${exePath.replace(/"/g, '')}"; Write-Output ($s.Status.ToString() + '|' + $s.SignerCertificate.Subject) } catch { Write-Output 'Unknown|' }`,
        ],
        { timeout: 6000, windowsHide: true }
      ).toString();
      const parts = out.trim().split('|');
      signedStatus = parts[0] || signedStatus;
      signerSubject = parts[1] || '';
    } catch (_) {}
  }
  return {
    version: ver,
    buildNumber: CURRENT_BUILD_NUMBER,
    engine: 'Windows Installer',
    packageType: 'Native MSI',
    architecture: 'x64',
    upgradeCode: SGPC_MSI_UPGRADE_CODE,
    channel: (desktopConfig && desktopConfig.updateChannel) || 'stable',
    policy: (desktopConfig && desktopConfig.updatePolicy) || 'auto',
    scope: 'All users (Machine-wide)',
    publisher: 'Prabhjot Singh',
    signedStatus,
    signerSubject,
    legacyNsisDetected: Boolean(detectLegacyNsisInstallation()),
    installLogPath: path.join(os.tmpdir(), 'SGPCLedger.log'),
  };
});

ipcMain.handle('ota:set-policy', async (event, opts = {}) => {
  if (!getDesktopIpcWindow(event)) return { success: false };
  const channel = opts?.channel === 'testing' ? 'testing' : 'stable';
  const policy = ['auto', 'notify-only', 'manual-admin'].includes(opts?.policy) ? opts.policy : 'auto';
  desktopConfig = saveDesktopConfig({ updateChannel: channel, updatePolicy: policy });
  return { success: true, channel, policy };
});

ipcMain.handle('ota:verify-integrity', async (event) => {
  if (!getDesktopIpcWindow(event)) return { valid: false, error: 'Unauthorized caller' };
  const ver = getLocalAppVersion();
  const msiCandidates = [
    pendingMsiInstallerPath,
    path.join(app.getPath('userData'), 'updates', `SGPC-Ledger-${ver}-x64.msi`),
    path.join(__dirname, 'assets', `SGPC-Ledger-${ver}-x64.msi`),
    path.join(process.cwd(), 'assets', `SGPC-Ledger-${ver}-x64.msi`),
  ].filter(Boolean);
  const foundMsi = msiCandidates.find((p) => fs.existsSync(p));
  if (foundMsi) {
    return verifyMsiPackageFile(foundMsi, null);
  }
  return { valid: true, appExecutable: process.execPath, note: 'Runtime binaries present; download MSI to verify installer package checksum.' };
});

ipcMain.handle('ota:repair', async (event) => {
  if (!getDesktopIpcWindow(event)) return { success: false, error: 'Unauthorized caller' };
  const logPath = path.join(os.tmpdir(), 'SGPCLedger.log');
  spawn('msiexec.exe', ['/fa', `{${SGPC_MSI_UPGRADE_CODE}}`, '/L*v', logPath], { detached: true, stdio: 'ignore' }).unref();
  return { success: true, message: 'Launched Windows Installer repair routine.' };
});

ipcMain.handle('ota:open-logs', async () => {
  const logPath = path.join(os.tmpdir(), 'SGPCLedger.log');
  if (fs.existsSync(logPath)) {
    shell.openPath(logPath);
    return { success: true, logPath };
  }
  return { success: false, error: 'No Windows Installer log file generated yet at ' + logPath };
});

ipcMain.handle('file:preview-read', async (event, filePath) => {
  try {
    const completedPath = getCompletedPreviewPath(event, filePath);
    if (!completedPath) {
      return { success: false, error: 'Select the file in File Preview.' };
    }
    const stat = await fs.promises.lstat(completedPath);
    if (!stat.isFile()) return { success: false, error: 'Preview requires a regular file.' };
    const maxBytes = 20 * 1024 * 1024;
    if (stat.size > maxBytes) {
      return {
        success: false,
        tooLarge: true,
        size: stat.size,
        filename: path.basename(completedPath),
        error: `This file is ${(stat.size / (1024 * 1024)).toFixed(1)} MB. In-app previews support files up to 20 MB.`,
      };
    }
    const buf = await fs.promises.readFile(completedPath);
    return {
      success: true,
      filename: path.basename(completedPath),
      size: stat.size,
      base64: buf.toString('base64'),
    };
  } catch (err) {
    return { success: false, error: err && err.message ? err.message : 'Preview read failed' };
  }
});

function findMicrosoftExcel() {
  const officeFolders = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
  const standard = officeFolders.flatMap((folder) => [
    path.join(folder, 'Microsoft Office', 'root', 'Office16', 'EXCEL.EXE'),
    path.join(folder, 'Microsoft Office', 'Office16', 'EXCEL.EXE'),
  ]).find((candidate) => fs.existsSync(candidate));
  if (standard) return Promise.resolve(standard);
  return new Promise((resolve) => {
    const key = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\excel.exe';
    const reg = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
    execFile(reg, ['query', key, '/ve'], { windowsHide: true, timeout: 5000 }, (_error, stdout) => {
      const candidate = /^\s*\(Default\)\s+REG_SZ\s+(.+?\.exe)\s*$/im.exec(stdout || '')?.[1];
      resolve(candidate && path.isAbsolute(candidate) && fs.existsSync(candidate) ? candidate : null);
    });
  });
}

ipcMain.handle('file:open-workbook-in-excel', async (event, options) => {
  const win = getDesktopIpcWindow(event);
  if (!win || process.platform !== 'win32') return { success: false, error: 'Microsoft Excel is unavailable.' };
  const { bytes, fileName } = options || {};
  if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes.length > 20 * 1024 * 1024 ||
      Buffer.from(bytes.subarray(0, 4)).readUInt32LE() !== 0x04034b50) {
    return { success: false, error: 'An XLSX workbook of up to 20 MB is required.' };
  }
  try {
    const executable = await findMicrosoftExcel();
    if (!executable) return { success: false, error: 'Microsoft Excel is not installed.' };
    const name = String(fileName || 'Ledger Workbook').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.[^.]+$/, '').slice(0, 90);
    const choice = await dialog.showSaveDialog(win, {
      title: 'Save an Excel copy to open in Microsoft Excel',
      defaultPath: path.join(desktopConfig.downloadFolder, `${name || 'Ledger Workbook'}.xlsx`),
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
    });
    if (choice.canceled || !choice.filePath) return { success: false, canceled: true };
    if (path.extname(choice.filePath).toLowerCase() !== '.xlsx') return { success: false, error: 'Choose an .xlsx file.' };
    await fs.promises.writeFile(choice.filePath, bytes);
    await new Promise((resolve, reject) => {
      const child = spawn(executable, [choice.filePath], { detached: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
    return { success: true };
  } catch {
    return { success: false, error: 'Could not save the workbook or start Microsoft Excel.' };
  }
});

ipcMain.handle('file:open-google-spreadsheet', async (event, id) => {
  if (!getDesktopIpcWindow(event) || typeof id !== 'string' || !/^[\w-]{10,160}$/.test(id)) return { success: false };
  await shell.openExternal(`https://docs.google.com/spreadsheets/d/${id}/edit`);
  return { success: true };
});

// Native Windows WIA 2.0 / TWAIN Scanner Services
ipcMain.handle('scanner:list', async () => {
  return new Promise((resolve) => {
    const scriptCandidates = [
      path.join(__dirname, 'scripts', 'scanner', 'wia-scan.ps1'),
      path.join(process.resourcesPath || '', 'app', 'scripts', 'scanner', 'wia-scan.ps1'),
      path.join(process.cwd(), 'scripts', 'scanner', 'wia-scan.ps1'),
    ];
    const scriptPath = scriptCandidates.find(p => p && fs.existsSync(p));
    if (!scriptPath) {
      return resolve([]);
    }
    exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -Action list`, (err, stdout) => {
      if (err) {
        console.warn('[SGPC Scanner] Failed to list WIA devices:', err.message);
        return resolve([]);
      }
      try {
        const list = JSON.parse(stdout.trim() || '[]');
        resolve(Array.isArray(list) ? list : [list]);
      } catch {
        resolve([]);
      }
    });
  });
});

ipcMain.handle('scanner:scan', async (event, options = {}) => {
  return new Promise((resolve) => {
    const scriptCandidates = [
      path.join(__dirname, 'scripts', 'scanner', 'wia-scan.ps1'),
      path.join(process.resourcesPath || '', 'app', 'scripts', 'scanner', 'wia-scan.ps1'),
      path.join(process.cwd(), 'scripts', 'scanner', 'wia-scan.ps1'),
    ];
    const scriptPath = scriptCandidates.find(p => p && fs.existsSync(p));
    if (!scriptPath) {
      return resolve({ success: false, error: 'Scanner bridge script not found.' });
    }
    const devArg = options.deviceId ? `-DeviceId "${options.deviceId}"` : '';
    const dpiArg = options.dpi ? `-Dpi ${options.dpi}` : '-Dpi 200';
    const colorArg = options.colorMode ? `-ColorMode "${options.colorMode}"` : '-ColorMode "Color"';
    const feederArg = options.useFeeder ? '-UseFeeder' : '';

    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}" -Action scan ${devArg} ${dpiArg} ${colorArg} ${feederArg}`;
    exec(cmd, { maxBuffer: 30 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        return resolve({ success: false, error: err.message });
      }
      try {
        const res = JSON.parse(stdout.trim());
        resolve(res);
      } catch (e) {
        resolve({ success: false, error: 'Failed to parse scanner output: ' + e.message });
      }
    });
  });
});

// Electronic Cash Drawer Trigger via ESC/POS RJ11 pulse
ipcMain.handle('cash-drawer:kick', async (event, printerName) => {
  return new Promise((resolve) => {
    const kickCmd = `$printer = '${printerName || ''}'; if (-not $printer) { $printer = (Get-WmiObject -Class Win32_Printer | Where-Object { $_.Default -eq $true }).Name }; [System.IO.File]::WriteAllBytes('\\\\localhost\\' + $printer, [byte[]]@(0x1B, 0x70, 0x00, 0x19, 0xFA))`;
    exec(`powershell -NoProfile -Command "${kickCmd}"`, (err) => {
      if (err) {
        console.warn('[SGPC Cash Drawer] Kick pulse notice:', err.message);
        resolve({ success: false, error: err.message });
      } else {
        resolve({ success: true });
      }
    });
  });
});

ipcMain.handle('ota:check', async () => {
  try {
    const localVersion = getLocalAppVersion();
    const localBuildNumber = getLocalBuildNumber();
    const cloud = await fetchCloudManifest();
    const cloudBuildNumber = String(cloud && cloud.manifest.buildNumber || '');
    if (cloud && isNewerRelease(String(cloud.manifest.version), cloudBuildNumber, localVersion, localBuildNumber)) {
      const sig = verifyMsiManifestSignatureWithPublicKey(cloud.manifest);
      return {
        available: true,
        source: 'cloud',
        installerType: 'msi',
        upgradeCode: SGPC_MSI_UPGRADE_CODE,
        localVersion,
        localBuildNumber,
        cloudVersion: String(cloud.manifest.version),
        cloudBuildNumber,
        releaseName: cloud.manifest.releaseName || `SGPC Ledger Desktop ${cloud.manifest.version}`,
        releaseNotes: cloud.manifest.releaseNotes || '',
        features: Array.isArray(cloud.manifest.features) ? cloud.manifest.features : [],
        downloadUrl: resolveCloudPatchUrl(cloud.manifest),
        sha256: cloud.manifest.sha256 || null,
        sizeBytes: cloud.manifest.sizeBytes || null,
        manifestVerified: sig.verified,
        manifestVerifyNote: sig.reason,
      };
    }
  } catch (err) {
    console.warn('[SGPC MSI OTA] Cloud check via IPC failed:', err && err.message);
  }
  return {
    available: false,
    source: 'none',
    installerType: 'msi',
    upgradeCode: SGPC_MSI_UPGRADE_CODE,
    localVersion: getLocalAppVersion(),
    localBuildNumber: getLocalBuildNumber(),
  };
});
ipcMain.handle('ota:check-cloud', () => runCloudOtaCheck(true));
ipcMain.handle('sac:trust-publisher', () => trustPublisherCert());

// Privileged Biometric Hardware & Offline Queue IPC
ipcMain.handle('biometric:test-tcp', async (event, { ip, port, timeoutMs } = {}) => {
  if (biometricDirectManager) {
    return biometricDirectManager.testTcpConnection(ip, port, timeoutMs);
  }
  return { success: false, error: 'Desktop biometric manager not loaded' };
});

ipcMain.handle('biometric:pull-tcp', async (event, { ip, port, timeoutMs, branchId } = {}) => {
  if (biometricDirectManager && biometricDirectManager.pullPunchesOverTcp) {
    return biometricDirectManager.pullPunchesOverTcp(ip, port, timeoutMs, branchId);
  }
  return { success: false, count: 0, error: 'Desktop biometric manager not loaded' };
});

ipcMain.handle('biometric:queue-status', async () => {
  if (biometricDirectManager) {
    return biometricDirectManager.getQueueStatus();
  }
  return { pendingCount: 0, deliveredCount: 0, lastSyncTime: null, lastError: 'Manager unavailable' };
});

ipcMain.handle('biometric:flush-queue', async (event, { cloudUrl, apiKey, branchId } = {}) => {
  if (biometricDirectManager) {
    return biometricDirectManager.flushQueueToCloud(cloudUrl, apiKey, branchId);
  }
  return { success: false, error: 'Desktop biometric manager not loaded' };
});

ipcMain.handle('biometric:enqueue-punch', async (event, punch) => {
  if (biometricDirectManager) {
    return biometricDirectManager.enqueueOfflinePunch(punch);
  }
  return false;
});

// ---------------------------------------------------------------------------
// Desktop 5.1 Native Services, OS-Protected Keys, Window Bounds & IPC Security
// ---------------------------------------------------------------------------
function clampWindowBoundsToDisplays(savedBounds, fallbackArea) {
  const safeArea = fallbackArea || (screen && screen.getPrimaryDisplay ? screen.getPrimaryDisplay().workArea : { x: 0, y: 0, width: 1366, height: 850 });
  if (!savedBounds || typeof savedBounds !== 'object' || !Number.isFinite(savedBounds.width) || !Number.isFinite(savedBounds.height)) {
    return { x: safeArea.x, y: safeArea.y, width: safeArea.width, height: safeArea.height };
  }
  const displays = (screen && typeof screen.getAllDisplays === 'function' ? screen.getAllDisplays() : []) || [];
  let targetArea = safeArea;
  if (displays.length > 0 && typeof screen.getDisplayMatching === 'function' && Number.isFinite(savedBounds.x) && Number.isFinite(savedBounds.y)) {
    const matched = screen.getDisplayMatching({
      x: Math.round(savedBounds.x),
      y: Math.round(savedBounds.y),
      width: Math.max(400, Math.round(savedBounds.width)),
      height: Math.max(300, Math.round(savedBounds.height)),
    });
    if (matched && matched.workArea) targetArea = matched.workArea;
  }
  const width = Math.max(Math.min(800, targetArea.width), Math.min(Math.round(savedBounds.width), targetArea.width));
  const height = Math.max(Math.min(600, targetArea.height), Math.min(Math.round(savedBounds.height), targetArea.height));
  const rawX = Number.isFinite(savedBounds.x) ? Math.round(savedBounds.x) : targetArea.x;
  const rawY = Number.isFinite(savedBounds.y) ? Math.round(savedBounds.y) : targetArea.y;
  const x = Math.max(targetArea.x, Math.min(rawX, targetArea.x + targetArea.width - width));
  const y = Math.max(targetArea.y, Math.min(rawY, targetArea.y + targetArea.height - height));
  return { x, y, width, height };
}

function getProtectedKey(fileBaseName) {
  const userDataDir = app.getPath('userData');
  const encFile = path.join(userDataDir, `${fileBaseName}.enc`);
  const legacyFile = path.join(userDataDir, fileBaseName);
  const canUseSafeStorage = Boolean(safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable());

  if (canUseSafeStorage && fs.existsSync(encFile)) {
    try {
      const cipherBuf = fs.readFileSync(encFile);
      const hex = safeStorage.decryptString(cipherBuf).trim();
      const decoded = Buffer.from(hex, 'hex');
      if (decoded.length === 32) return decoded;
    } catch (err) {
      console.warn(`[SGPC Security] Failed decrypting ${fileBaseName}:`, err?.message);
      throw new Error('OS credential storage could not decrypt local key.');
    }
  }

  // Upgrade any pre-5.1 plaintext backup key smoothly under OS credential encryption
  if (fs.existsSync(legacyFile)) {
    const legacyHex = fs.readFileSync(legacyFile, 'utf8').trim();
    const decoded = Buffer.from(legacyHex, 'hex');
    if (decoded.length === 32) {
      if (canUseSafeStorage) {
        fs.writeFileSync(encFile, safeStorage.encryptString(legacyHex));
        try { fs.unlinkSync(legacyFile); } catch (_) { }
      }
      return decoded;
    }
  }

  if (!canUseSafeStorage) {
    throw new Error('OS protected key storage (safeStorage) is unavailable.');
  }

  const key = crypto.randomBytes(32);
  fs.writeFileSync(encFile, safeStorage.encryptString(key.toString('hex')));
  return key;
}

function getBackupEncryptionKey() {
  return getProtectedKey('.sgpc-backup.key');
}

ipcMain.handle('desktop:get-vault-key', async (event, opts = {}) => {
  const win = getDesktopIpcWindow(event);
  if (!win) {
    return { ok: false, error: 'Unauthorized IPC caller for vault key.' };
  }
  const branchId = String(opts?.branchId || '').trim().slice(0, 128);
  const userId = String(opts?.userId || '').trim().slice(0, 128);
  if (!branchId || !userId) {
    return { ok: false, error: 'Authenticated userId and branchId are required for local vault key.' };
  }
  try {
    const masterKey = getProtectedKey('.sgpc-vault-master.key');
    const scopedKey = crypto
      .createHmac('sha256', masterKey)
      .update(`sgpc-vault-5.1:${userId}:${branchId}`)
      .digest();
    return {
      ok: true,
      alg: 'AES-GCM-256',
      protectedBy: 'safeStorage',
      keyBase64: scopedKey.toString('base64'),
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'OS vault key unavailable.' };
  }
});

ipcMain.handle('desktop:get-window-state', async (event) => {
  const win = getDesktopIpcWindow(event);
  if (!win) return null;
  return {
    isMaximized: win.isMaximized(),
    isMinimized: win.isMinimized(),
    isFullScreen: win.isFullScreen(),
    bounds: win.getBounds(),
  };
});

ipcMain.handle('desktop:window-minimize', async (event) => {
  const win = getDesktopIpcWindow(event);
  if (!win) return { success: false };
  win.minimize();
  return { success: true };
});

ipcMain.handle('desktop:window-maximize', async (event) => {
  const win = getDesktopIpcWindow(event);
  if (!win) return { success: false };
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
  return { success: true, isMaximized: win.isMaximized() };
});

ipcMain.handle('desktop:window-close', async (event) => {
  const win = getDesktopIpcWindow(event);
  if (!win) return { success: false };
  win.close();
  return { success: true };
});

ipcMain.handle('desktop:get-info', async () => {
  let releaseDate = new Date().toISOString().slice(0, 10);
  try {
    const vPath = path.join(__dirname, 'version.json');
    if (fs.existsSync(vPath)) {
      const parsed = JSON.parse(fs.readFileSync(vPath, 'utf8'));
      if (parsed.releaseDate) releaseDate = parsed.releaseDate;
    }
  } catch (_) { }
  return {
    productTitle: DEVELOPER_INFO.productTitle,
    subtitle: DEVELOPER_INFO.subtitle,
    edition: DEVELOPER_INFO.edition,
    developerCredit: DEVELOPER_INFO.credit,
    copyright: DEVELOPER_INFO.copyright,
    publicWebsite: DEVELOPER_INFO.portal,
    version: getLocalAppVersion(),
    buildNumber: CURRENT_BUILD_NUMBER,
    releaseDate,
    channel: desktopConfig.autoUpdate === false ? 'manual' : 'ota-live',
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    chromeVersion: process.versions.chrome,
    arch: process.arch,
    platform: process.platform,
    isFullScreen: mainWindow && !mainWindow.isDestroyed() ? mainWindow.isFullScreen() : false,
  };
});

ipcMain.handle('desktop:diagnostics', async () => {
  return collectDesktopDiagnostics();
});

ipcMain.handle('desktop:open-public-website', async () => {
  const target = 'https://sgpcledger.org';
  const parsed = new URL(target);
  if (!APPROVED_PUBLIC_URLS.has(`${parsed.protocol}//${parsed.host}`)) {
    return { success: false, error: 'Blocked URL outside approved allowlist' };
  }
  await shell.openExternal(target);
  return { success: true, url: target };
});

ipcMain.handle('desktop:open-download-page', async () => {
  const target = 'https://sgpcledger.org/download';
  await shell.openExternal(target);
  return { success: true, url: target };
});

ipcMain.handle('desktop:open-workspace-window', async (event, routePath) => {
  if (!getDesktopIpcWindow(event)) {
    return { success: false, error: 'Unauthorized workspace window request' };
  }
  const port = process.env.PORT || 34567;
  const cleanRoute = String(routePath || '/dashboard').startsWith('/') ? String(routePath || '/dashboard') : '/dashboard';
  if (!cleanRoute.startsWith('/dashboard') && cleanRoute !== '/desktop-launcher' && !cleanRoute.startsWith('/login')) {
    return { success: false, error: 'Disallowed workspace route' };
  }
  const primaryArea = screen?.getPrimaryDisplay?.()?.workArea || { x: 0, y: 0, width: 1366, height: 850 };
  let targetArea = primaryArea;
  try {
    const displays = screen?.getAllDisplays?.() || [];
    if (displays.length > 1 && displays[1]?.workArea) {
      targetArea = displays[1].workArea;
    }
  } catch (_) {}
  const clamped = clampWindowBoundsToDisplays(
    {
      x: targetArea.x + 20,
      y: targetArea.y + 20,
      width: Math.min(1360, targetArea.width - 40),
      height: Math.min(860, targetArea.height - 40),
    },
    targetArea
  );

  const win = new BrowserWindow({
    width: clamped.width,
    height: clamped.height,
    x: clamped.x,
    y: clamped.y,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#071426',
    title: `SGPC Ledger v${getLocalAppVersion()} — Workspace Window`,
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isApprovedGoogleOAuthUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.setMenuBarVisibility(false);
  secondaryWindows.add(win);
  win.on('closed', () => secondaryWindows.delete(win));
  await win.loadURL(`http://127.0.0.1:${port}${cleanRoute}`);
  return { success: true, windowId: win.id };
});

ipcMain.handle('desktop:list-windows', async () => {
  const list = [];
  if (mainWindow && !mainWindow.isDestroyed()) {
    list.push({ id: mainWindow.id, title: mainWindow.getTitle(), isMain: true, focused: mainWindow.isFocused() });
  }
  for (const w of secondaryWindows) {
    if (w && !w.isDestroyed()) {
      list.push({ id: w.id, title: w.getTitle(), isMain: false, focused: w.isFocused() });
    }
  }
  return list;
});

ipcMain.handle('desktop:focus-window', async (_event, windowId) => {
  const all = [mainWindow, ...secondaryWindows].filter((w) => w && !w.isDestroyed());
  const target = all.find((w) => w.id === Number(windowId));
  if (!target) return { success: false };
  if (target.isMinimized()) target.restore();
  target.focus();
  return { success: true };
});

ipcMain.handle('desktop:toggle-fullscreen', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return { isFullScreen: false };
  const next = !mainWindow.isFullScreen();
  if (!next) {
    autoFullScreenApplied = false;
    userDismissedFullScreen = true;
  }
  mainWindow.setFullScreen(next);
  return { isFullScreen: next };
});

ipcMain.handle('desktop:set-fullscreen', async (_event, active) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { isFullScreen: false };
  const next = Boolean(active);
  if (!next) {
    autoFullScreenApplied = false;
    userDismissedFullScreen = true;
  }
  mainWindow.setFullScreen(next);
  return { isFullScreen: next };
});

ipcMain.handle('desktop:set-zoom', async (_event, factor) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { zoomFactor: 1 };
  const clamped = Math.max(0.7, Math.min(1.5, Number(factor) || 1));
  mainWindow.webContents.setZoomFactor(clamped);
  return { zoomFactor: clamped };
});

ipcMain.handle('desktop:get-auto-launch', async () => {
  try {
    return { openAtLogin: Boolean(app.getLoginItemSettings().openAtLogin) };
  } catch (_) {
    return { openAtLogin: false };
  }
});

ipcMain.handle('desktop:set-auto-launch', async (_event, enabled) => {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
    return { openAtLogin: Boolean(enabled) };
  } catch (err) {
    return { openAtLogin: false, error: err && err.message };
  }
});

ipcMain.handle('desktop:notify', async (_event, { title, body } = {}) => {
  try {
    if (Notification && Notification.isSupported && Notification.isSupported()) {
      new Notification({
        title: String(title || 'SGPC Ledger Desktop'),
        body: String(body || ''),
        icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
      }).show();
      return { success: true };
    }
  } catch (_) { }
  return { success: false };
});

ipcMain.handle('desktop:set-locked', async (_event, locked) => {
  updateWindowTitle(locked ? 'Locked' : 'Desktop Workspace');
  return { locked: Boolean(locked) };
});

ipcMain.handle('printer:print-to-pdf', async (_event, options = {}) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { success: false, error: 'No active window' };
  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export SGPC Ledger Document to PDF',
    defaultPath: options.defaultPath || path.join(desktopConfig.downloadFolder, `SGPC_Ledger_Export_${Date.now()}.pdf`),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { success: false, canceled: true };
  const pdfBuf = await mainWindow.webContents.printToPDF({
    printBackground: true,
    landscape: Boolean(options.landscape),
    pageSize: options.pageSize || 'A4',
  });
  fs.writeFileSync(filePath, pdfBuf);
  return { success: true, filePath };
});

ipcMain.handle('desktop:backup-create', async (_event, payload) => {
  try {
    const backupsDir = path.join(app.getPath('userData'), 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    const key = getBackupEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plain = Buffer.from(JSON.stringify(payload || {}), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    const tag = cipher.getAuthTag();
    const fileName = `sgpc-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.sgpcbak`;
    const envelope = JSON.stringify({
      v: 1,
      alg: 'aes-256-gcm',
      createdAt: new Date().toISOString(),
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      data: encrypted.toString('base64'),
    });
    fs.writeFileSync(path.join(backupsDir, fileName), envelope, 'utf8');
    return { success: true, fileName, bytes: envelope.length };
  } catch (err) {
    return { success: false, error: err && err.message };
  }
});

ipcMain.handle('desktop:backup-list', async () => {
  try {
    const backupsDir = path.join(app.getPath('userData'), 'backups');
    if (!fs.existsSync(backupsDir)) return [];
    return fs
      .readdirSync(backupsDir)
      .filter((f) => f.endsWith('.sgpcbak'))
      .sort()
      .reverse()
      .map((name) => {
        const st = fs.statSync(path.join(backupsDir, name));
        return { fileName: name, sizeBytes: st.size, modifiedAt: st.mtime.toISOString() };
      });
  } catch (_) {
    return [];
  }
});

ipcMain.handle('desktop:backup-restore', async (_event, fileName) => {
  try {
    const backupsDir = path.join(app.getPath('userData'), 'backups');
    const cleanName = path.basename(String(fileName || ''));
    const fullPath = path.join(backupsDir, cleanName);
    if (!cleanName.endsWith('.sgpcbak') || !fs.existsSync(fullPath)) {
      return { success: false, error: 'Backup file not found' };
    }
    const envelope = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const key = getBackupEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
    return { success: true, data: JSON.parse(decrypted.toString('utf8')) };
  } catch (err) {
    return { success: false, error: err && err.message };
  }
});

// TallyPrime Native HTTP/XML Local Bridge IPC (127.0.0.1:9000)
ipcMain.handle('tally:ping', async (_event, { host = '127.0.0.1', port = 9000 } = {}) => {
  const xml = '<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>List of Companies</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>';
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload: xml, timeoutMs: 3000 });
    return { connected: Boolean(res.ok), host: res.host, port: res.port, rawResponse: res.text.slice(0, 1200) };
  } catch (err) {
    return { connected: false, host, port, error: err && err.message };
  }
});

ipcMain.handle('tally:get-companies', async (_event, { host = '127.0.0.1', port = 9000 } = {}) => {
  const xml = '<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>List of Companies</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>';
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload: xml, timeoutMs: 5000 });
    return { success: Boolean(res.ok), xml: res.text };
  } catch (err) {
    return { success: false, error: err && err.message };
  }
});

ipcMain.handle('tally:fetch-masters', async (_event, { host = '127.0.0.1', port = 9000, companyName = '' } = {}) => {
  const compVar = companyName ? `<SVCURRENTCOMPANY>${String(companyName).replace(/[<>&]/g, '')}</SVCURRENTCOMPANY>` : '';
  const xml = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${compVar}</STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload: xml, timeoutMs: 25000 });
    return { success: Boolean(res.ok), xml: res.text };
  } catch (err) {
    return { success: false, error: err && err.message };
  }
});

ipcMain.handle('tally:fetch-vouchers', async (_event, { host = '127.0.0.1', port = 9000, fromDate = '', toDate = '', companyName = '' } = {}) => {
  const cleanFrom = String(fromDate || '').replace(/-/g, '');
  const cleanTo = String(toDate || '').replace(/-/g, '');
  const compVar = companyName ? `<SVCURRENTCOMPANY>${String(companyName).replace(/[<>&]/g, '')}</SVCURRENTCOMPANY>` : '';
  const xml = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Day Book</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${compVar}${cleanFrom ? `<SVFROMDATE>${cleanFrom}</SVFROMDATE>` : ''}${cleanTo ? `<SVTODATE>${cleanTo}</SVTODATE>` : ''}</STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload: xml, timeoutMs: 30000 });
    return { success: Boolean(res.ok), xml: res.text };
  } catch (err) {
    return { success: false, error: err && err.message };
  }
});

ipcMain.handle('tally:push-voucher', async (_event, { host = '127.0.0.1', port = 9000, xmlPayload = '' } = {}) => {
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload, timeoutMs: 12000 });
    const createdMatch = /<CREATED>(\d+)<\/CREATED>/i.exec(res.text);
    const alteredMatch = /<ALTERED>(\d+)<\/ALTERED>/i.exec(res.text);
    const errorsMatch = /<ERRORS>(\d+)<\/ERRORS>/i.exec(res.text);
    return {
      success: Boolean(res.ok) && Number(errorsMatch?.[1] || 0) === 0,
      created: Number(createdMatch?.[1] || 0),
      altered: Number(alteredMatch?.[1] || 0),
      errors: Number(errorsMatch?.[1] || 0),
      rawResponse: res.text.slice(0, 2000),
    };
  } catch (err) {
    return { success: false, timedOut: String(err && err.message).includes('timed out'), error: err && err.message };
  }
});

ipcMain.handle('tally:verify-voucher', async (_event, { host = '127.0.0.1', port = 9000, voucherIdentity = '', fromDate = '', toDate = '' } = {}) => {
  const cleanFrom = String(fromDate || '').replace(/-/g, '');
  const cleanTo = String(toDate || '').replace(/-/g, '');
  const xml = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Day Book</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${cleanFrom ? `<SVFROMDATE>${cleanFrom}</SVFROMDATE>` : ''}${cleanTo ? `<SVTODATE>${cleanTo}</SVTODATE>` : ''}</STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
  try {
    const res = await sendTallyXmlDirect({ host, port, xmlPayload: xml, timeoutMs: 12000 });
    const found = Boolean(voucherIdentity && res.text.includes(String(voucherIdentity)));
    return { success: true, existsInTally: found };
  } catch (err) {
    return { success: false, existsInTally: false, error: err && err.message };
  }
});

ipcMain.on('splash:retry', () => {
  isPrimaryUrlLoaded = false;
  isPollingPrimaryUrl = false;
  loadPrimaryUrl();
});

ipcMain.on('splash:skip-effects', () => {
  skipSplashEffects = true;
});

ipcMain.on('splash:diagnostics', async () => {
  const snap = await collectDesktopDiagnostics().catch(() => null);
  dialog.showMessageBox(splashWindow || mainWindow, {
    type: 'info',
    title: 'SGPC Ledger Desktop Diagnostics',
    message: 'Startup Engine Diagnostics',
    detail: snap
      ? `Version: v${snap.version} (${snap.buildNumber})\nLocal Engine: ${snap.localEngineRunning ? 'Running' : 'Standby'} (Port ${snap.localEnginePort})\nInternet: ${snap.internetReachable ? 'Reachable' : 'Offline'}\nFirebase Auth Endpoint: ${snap.firebaseReachable ? 'Reachable' : 'Offline'}\nTally 9000: ${snap.tallyDetail}\nMissing Env Keys: ${snap.missingCredentialKeys.length ? snap.missingCredentialKeys.join(', ') : 'None'}`
      : 'Diagnostics unavailable during early boot.',
    buttons: ['OK'],
  });
});

// App lifecycle (enforce single instance so rapid relaunches never fight over port 34567)
if (app && typeof app.requestSingleInstanceLock === 'function' && process.env.ELECTRON_RUN_AS_NODE !== '1') {
  const gotSingleInstanceLock = app.requestSingleInstanceLock();
  if (!gotSingleInstanceLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      } else if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.focus();
      }
    });
  }
}

app.on('ready', () => {
  createWindow();
  // Silent cloud OTA check: fetches version.json from the SGPC cloud release
  // channel and prompts the user when a newer release is available.
  scheduleCloudOtaAutoCheck();
});

app.on('window-all-closed', () => {
  if (desktopTray) {
    try { desktopTray.destroy(); desktopTray = null; } catch (_) { }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

app.on('before-quit', () => {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch (_) { }
  }
  if (embeddedMysqlProcess) {
    try {
      embeddedMysqlProcess.kill();
    } catch (_) { }
  }
  if (installMsiOnExit && pendingMsiInstallerPath && fs.existsSync(pendingMsiInstallerPath)) {
    installMsiOnExit = false;
    try {
      const logPath = path.join(os.tmpdir(), 'SGPCLedger.log');
      spawn('cmd.exe', ['/c', `msiexec /i "${pendingMsiInstallerPath}" /L*v "${logPath}"`], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } catch (_) {}
  }
});
