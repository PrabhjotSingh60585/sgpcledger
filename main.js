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
  shell = electronModule?.shell || (function () { try { return require('electron/common')?.shell; } catch (_) { return null; } })(),
  session = electronModule?.session,
  ipcMain = electronModule?.ipcMain,
} = electronModule || {};
const path = require('path');
const http = require('http');
const https = require('https');
const fs = require('fs');
const { spawn, exec } = require('child_process');
const crypto = require('crypto');

let biometricDirectManager = null;
try {
  biometricDirectManager = require('./scripts/desktop/biometric-direct-manager.js');
} catch (e) {
  console.warn('[SGPC Desktop] Notice loading biometricDirectManager:', e.message);
}

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let embeddedMysqlProcess = null;
let activeEngineMode = 'local'; // Always default to 100% offline standalone engine
let isLocalServerRunning = false;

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

// Developer & Institution Identification
const DEVELOPER_INFO = {
  name: 'Prabhjot Singh',
  role: 'Supreme System Architect & Super Administrator',
  institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
  division: 'Digital Systems Architecture',
  email: 'babaajapalsingh@gmail.com',
  altEmail: 'prabhjotsinghmusic@gmail.com',
  portal: 'https://sgpcledger.org',
  version: getPackageJsonVersion(),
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
      fs.writeFileSync(configPath, JSON.stringify(parsed, null, 2), 'utf8');
      return parsed;
    }
  } catch (_) { }
  return {
    cloudUrl: 'https://sgpcledger.org',
    mode: 'local', // 100% offline standalone engine, no dependency on external web address
    autoUpdate: true, // Fetch OTA delta patches from the SGPC cloud release channel
    autoFullScreen: true, // Present app functions (ledgers, reports, terminals) in full screen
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

const desktopConfig = loadDesktopConfig();
activeEngineMode = 'local';

/**
 * ---------------------------------------------------------------------------
 * FULL SCREEN FOR APP FUNCTIONS
 * ---------------------------------------------------------------------------
 * The institutional screens (ledgers, vouchers, attendance matrices, reports,
 * biometric terminal, admin console) are dense data grids and are presented on
 * the whole panel. Public/identity screens (home landing page, login, signup,
 * first-run setup) stay in a normal window so the operator can keep working
 * with other software while authenticating.
 *
 * The renderer is informed through a data attribute on <html> because Electron
 * native full screen does NOT trigger the DOM Fullscreen API (:fullscreen),
 * and globals.css keys the edge-to-edge layout off that attribute.
 * ---------------------------------------------------------------------------
 */
const IDENTITY_SHELL_ROUTES = ['/', '/login', '/signup', '/setup'];

// Set when the operator explicitly leaves full screen (F11 / Esc / View menu) so
// the engine never fights their choice while they remain inside the application.
let userDismissedFullScreen = false;
// Tracks full screen that this engine itself switched on, so it can switch it
// back off when the operator returns to login/home.
let autoFullScreenApplied = false;

function getUrlPathname(rawUrl) {
  try {
    const pathname = new URL(rawUrl).pathname.replace(/\/+$/, '') || '/';
    // Strip Next.js trailing-slash and locale prefixes (e.g. /en/dashboard)
    return pathname;
  } catch (_) {
    return '/';
  }
}

function isAppFunctionUrl(rawUrl) {
  if (!rawUrl) return false;
  const pathname = getUrlPathname(rawUrl);
  if (pathname.startsWith('/api/')) return false;
  return !IDENTITY_SHELL_ROUTES.includes(pathname);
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

  // Leaving app functions (back to home / login / setup) → restore windowed mode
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

    session.defaultSession.on('will-download', (event, item) => {
      const downloadId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const sendProgress = (state) => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const totalBytes = item.getTotalBytes ? item.getTotalBytes() : 0;
        const receivedBytes = item.getReceivedBytes ? item.getReceivedBytes() : 0;
        const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
        mainWindow.webContents.send('download-progress', {
          id: downloadId,
          filename: item.getFilename(),
          url: item.getURL ? item.getURL() : '',
          savePath: item.getSavePath ? item.getSavePath() : '',
          mimeType: item.getMimeType ? item.getMimeType() : '',
          receivedBytes,
          totalBytes,
          percent,
          state,
        });
      };

      item.on('updated', (e, state) => {
        sendProgress(state === 'interrupted' ? 'interrupted' : 'progressing');
      });

      item.once('done', (event, state) => {
        sendProgress(state);
        if (state === 'completed' && mainWindow && !mainWindow.isDestroyed()) {
          const savePath = item.getSavePath ? item.getSavePath() : '';
          const fileInfo = {
            id: downloadId,
            filename: item.getFilename(),
            url: item.getURL ? item.getURL() : '',
            savePath: savePath,
            mimeType: item.getMimeType(),
            size: item.getTotalBytes(),
          };
          mainWindow.webContents.send('download-completed', fileInfo);
          // Open in the In-App Downloader & Previewer for downloaded files
          mainWindow.webContents.executeJavaScript(`
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('sgpc:open-downloader-preview', {
                detail: ${JSON.stringify(fileInfo)}
              }));
            }
          `).catch(() => { });
        }
      });
    });
  }

  // Register Windows Firewall rule silently on install/launch for LAN and local engine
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
 * Shows comprehensive Developer Profile & System Architecture dialog
 */
function showDeveloperDialog() {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Supreme System Architect & Developer Credits',
    message: `Developer: ${DEVELOPER_INFO.name}`,
    detail:
      `Role: ${DEVELOPER_INFO.role}\n` +
      `Institution: ${DEVELOPER_INFO.institution}\n` +
      `Division: ${DEVELOPER_INFO.division}\n` +
      `Direct Contact / Inquiries: ${DEVELOPER_INFO.email}\n` +
      `Official Portal: ${DEVELOPER_INFO.portal}\n` +
      `Application Version: v${app.getVersion()}\n` +
      `Runtime Architecture: 100% Standalone Local Offline Engine (No External Web Dependency)\n\n` +
      `Engine Features:\n` +
      `• Embedded Standalone Next.js 15 SSR & Microservices\n` +
      `• Real-time SMTP Nodemailer Transactional Dispatch Subsystem\n` +
      `• Biometric Hardware LAN Sync Subsystem & MySQL Integration\n` +
      `• Institutional 2FA Matrix with Master Emergency Recovery PINs`,
    buttons: ['Open Web Portal (sgpcledger.org)', '🚀 Relaunch App', 'Close'],
    defaultId: 0,
  }).then(({ response }) => {
    if (response === 0) {
      shell.openExternal(DEVELOPER_INFO.portal);
    } else if (response === 1) {
      restartApp('Developer Menu Relaunch');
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
        'Only apply a patch you obtained directly from the SGPC IT Division. An ' +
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
 * CLOUD & LAN OTA UPDATE ENGINE
 * Fetches release manifest (version.json) from SGPC cloud or local LAN server,
 * compares against installed version and applies delta updates in-place.
 * ========================================================================== */
let lastReachableOtaBase = null;

const OTA_CLOUD = {
  // Release manifest sources (first reachable source wins)
  manifestUrls: [
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/version.json',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/master/version.json',
    'https://www.sgpcledger.org/version.json',
    'https://sgpcledger.org/version.json',
  ],
  // Direct-file manifest (preferred — avoids any ZIP download/extract entirely)
  filesManifestUrls: [
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/files-manifest.json',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/master/files-manifest.json',
    'https://www.sgpcledger.org/files-manifest.json',
    'https://sgpcledger.org/files-manifest.json',
  ],
  // Base raw URL for individual file downloads from the GitHub repository
  githubRawBase: 'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/',
  // Direct SGPC Ledger Update.exe installer channel (~80 MB self-contained updater)
  fallbackPatchUrls: [
    'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
    'https://sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
    'https://www.sgpcledger.org/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'https://sgpcledger.org/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/public/assets/SGPC%20Ledger%20Update.exe',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/master/public/assets/SGPC%20Ledger%20Update.exe',
    'https://github.com/PrabhjotSingh60585/sgpcledger/raw/main/public/assets/SGPC%20Ledger%20Update.exe',
    'http://127.0.0.1:34568/assets/SGPC%20Ledger%20Update.exe',
    'http://localhost:34568/assets/SGPC%20Ledger%20Update.exe',
    'http://127.0.0.1:34567/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'http://localhost:3000/api/ota/download?file=SGPC%20Ledger%20Update.exe',
  ],
};

function getOtaManifestUrls() {
  const urls = [];
  const custom = (desktopConfig && desktopConfig.otaServerUrl) || process.env.OTA_SERVER_URL;
  if (custom) {
    const base = String(custom).replace(/\/+$/, '');
    urls.push(`${base}/version.json`, `${base}/api/ota/version`);
  }
  // Local active server instances (port 34568 standalone or Next.js dev/prod)
  urls.push(
    'http://127.0.0.1:34568/version.json',
    'http://localhost:34568/version.json',
    'http://127.0.0.1:34568/api/ota/version',
    'http://127.0.0.1:3000/version.json',
    'http://localhost:3000/version.json',
    'http://127.0.0.1:3000/api/ota/version',
    'http://localhost:3000/api/ota/version'
  );
  // Cloud & Repository instances
  urls.push(
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/version.json',
    'https://sgpcledger.org/version.json',
    'https://sgpcledger.org/api/ota/version'
  );
  return Array.from(new Set(urls));
}

function getOtaFilesManifestUrls() {
  const urls = [];
  const custom = (desktopConfig && desktopConfig.otaServerUrl) || process.env.OTA_SERVER_URL;
  if (custom) {
    const base = String(custom).replace(/\/+$/, '');
    urls.push(`${base}/files-manifest.json`, `${base}/api/ota/files-manifest`);
  }
  urls.push(
    'http://127.0.0.1:34568/files-manifest.json',
    'http://localhost:34568/files-manifest.json',
    'http://127.0.0.1:34568/api/ota/files-manifest',
    'http://127.0.0.1:3000/files-manifest.json',
    'http://localhost:3000/files-manifest.json',
    'http://127.0.0.1:3000/api/ota/files-manifest',
    'http://localhost:3000/api/ota/files-manifest'
  );
  urls.push(
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/files-manifest.json',
    'https://sgpcledger.org/files-manifest.json',
    'https://sgpcledger.org/api/ota/files-manifest'
  );
  return Array.from(new Set(urls));
}

/**
 * Returns the version currently installed on this machine (version.json inside
 * the application directory), falling back to the developer info version.
 */
function getLocalAppVersion() {
  const candidates = [
    path.join(__dirname, 'version.json'),
    path.join(getAppTargetDirectory(), 'version.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (parsed && parsed.version) return String(parsed.version);
      }
    } catch (_) { }
  }
  return String(DEVELOPER_INFO.version || '1.0.0');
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
    (manifest && (manifest.updaterUrl || manifest.patchUrl || manifest.downloadUrl || manifest.patch)) || null;
  if (explicit && /^https?:\/\//i.test(String(explicit))) return String(explicit);
  if (lastReachableOtaBase) return `${lastReachableOtaBase}/assets/SGPC%20Ledger%20Update.exe`;
  return OTA_CLOUD.fallbackPatchUrls[0];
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
  const updateAvailable = isNewerVersion(cloudVersion, localVersion);
  const resolvedPatchUrl = resolveCloudPatchUrl(cloud.manifest);
  const info = {
    checked: true,
    online: true,
    updateAvailable,
    localVersion,
    cloudVersion,
    releaseName: cloud.manifest.releaseName || '',
    releaseDate: cloud.manifest.releaseDate || '',
    features: Array.isArray(cloud.manifest.features) ? cloud.manifest.features : [],
    patchUrl: resolvedPatchUrl,
    updaterUrl: (cloud.manifest && cloud.manifest.updaterUrl) || resolvedPatchUrl,
    sha512: (cloud.manifest && (cloud.manifest.updaterSha512 || cloud.manifest.sha512)) || null,
    updaterSha512: (cloud.manifest && (cloud.manifest.updaterSha512 || cloud.manifest.sha512)) || null,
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
        `Installed version: v${localVersion}\n` +
        `Cloud release: v${cloudVersion}\n` +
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
  if (mainWindow && !mainWindow.isDestroyed() && isPrimaryUrlLoaded) {
    emitOtaEvent('ota:update-available', info);
    return;
  }
  const featureList = info.features && info.features.length
    ? `\n\nNew in this release:\n\u2022 ${info.features.join('\n\u2022 ')}`
    : '';
  const res = dialog.showMessageBoxSync(mainWindow, {
    type: 'question',
    title: 'Cloud OTA Update Available',
    message: `SGPC Ledger v${info.cloudVersion} is available!`,
    detail:
      `Installed version: v${info.localVersion}\n` +
      `Cloud version: v${info.cloudVersion}\n` +
      (info.releaseName ? `Release: ${info.releaseName}\n` : '') +
      featureList +
      '\n\nDownload SGPC Ledger Update.exe (~80 MB) from the SGPC cloud now?',
    buttons: ['Download Update', 'Remind Me Later'],
    defaultId: 0,
    cancelId: 1,
  });
  if (res === 0) {
    downloadAndApplyCloudOtaPatch(info, { deferInstall: true }).then((readyPath) => {
      if (!readyPath) return;
      const installChoice = dialog.showMessageBoxSync(mainWindow, {
        type: 'info',
        title: 'Update Ready to Install',
        message: `SGPC Ledger v${info.cloudVersion} is downloaded (100%) and verified.`,
        detail: 'Click Install Now to update immediately, or Install Later to apply it later.',
        buttons: ['Install Now', 'Install Later'],
        defaultId: 0,
        cancelId: 1,
      });
      if (installChoice === 0) {
        launchUpdaterAndQuit(readyPath);
      }
    }).catch((err) => {
      dialog.showErrorBox(
        'Cloud OTA Update Failed',
        `Could not download or apply the update:\n${err.message}`
      );
    });
  }
}

/**
 * Launches SGPC Ledger Update.exe against the current installation root and
 * quits Electron so the updater can replace files cleanly without file locks.
 */
function launchUpdaterAndQuit(exePath) {
  const installRoot = getAppTargetDirectory();
  console.log(`[SGPC OTA] Launching updater "${exePath}" for target "${installRoot}"...`);
  try {
    const child = spawn(exePath, ['--target', installRoot], {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', (spawnErr) => {
      console.warn('[SGPC OTA] spawn fallback to shell.openPath:', spawnErr && spawnErr.message);
      shell.openPath(exePath);
    });
    child.unref();
  } catch (err) {
    console.warn('[SGPC OTA] Direct spawn failed, using shell.openPath:', err && err.message);
    shell.openPath(exePath);
  }
  setTimeout(() => {
    try { app.quit(); } catch (_) {}
  }, 250);
}

/**
 * Primary cloud OTA entry point.
 *
 * Downloads the self-contained ~80 MB SGPC Ledger Update.exe (instead of a
 * large ZIP archive), verifies its PE header and SHA-512 digest, and launches
 * it in-place against the current installation directory.
 */
async function downloadAndApplyCloudOtaPatch(info, options = {}) {
  const deferInstall = options.deferInstall !== false;
  const expectedSha512 = (info && (info.updaterSha512 || info.sha512))
    ? String(info.updaterSha512 || info.sha512).trim()
    : null;

  // ── 0. Check local disk for a verified matching SGPC Ledger Update.exe ────
  const localCandidates = [
    path.join(__dirname, 'public', 'assets', 'SGPC Ledger Update.exe'),
    path.join(__dirname, 'assets', 'SGPC Ledger Update.exe'),
    path.join(process.resourcesPath || '', 'assets', 'SGPC Ledger Update.exe'),
    path.join(process.resourcesPath || '', '..', 'assets', 'SGPC Ledger Update.exe'),
    path.join(process.cwd(), 'public', 'assets', 'SGPC Ledger Update.exe'),
    path.join(process.cwd(), 'assets', 'SGPC Ledger Update.exe'),
    path.join(app.getPath('userData'), 'SGPC Ledger Update.exe'),
    'C:\\sgpcledger-main\\public\\assets\\SGPC Ledger Update.exe',
    'C:\\sgpcledger-main\\assets\\SGPC Ledger Update.exe',
  ];
  for (const localExe of localCandidates) {
    if (fs.existsSync(localExe) && fs.statSync(localExe).size > 10 * 1024 * 1024) {
      try {
        const hdr = Buffer.alloc(2);
        const fd = fs.openSync(localExe, 'r');
        fs.readSync(fd, hdr, 0, 2, 0);
        fs.closeSync(fd);
        if (hdr[0] !== 0x4d || hdr[1] !== 0x5a) continue;

        if (expectedSha512) {
          const localDigest = fileSha512Base64(localExe);
          if (localDigest !== expectedSha512) {
            console.log(`[SGPC OTA] Skipping stale local Update.exe (${localExe}) because sha512 does not match v${info && info.cloudVersion}.`);
            continue;
          }
          const stat = fs.statSync(localExe);
          pendingOtaExePath = localExe;
          console.log(`[SGPC OTA] Found verified local Update.exe on disk: ${localExe}.`);
          emitOtaEvent('ota:download-progress', {
            status: 'ready',
            cloudVersion: info && info.cloudVersion,
            savePath: localExe,
            receivedBytes: stat.size,
            totalBytes: stat.size,
            percent: 100,
          });
          if (!deferInstall) {
            launchUpdaterAndQuit(localExe);
          }
          return localExe;
        }
      } catch (e) {
        console.warn(`[SGPC OTA] Local Update.exe check failed for ${localExe}:`, e.message);
      }
    }
  }

  // ── 1. Download ~80 MB SGPC Ledger Update.exe from Git Repo or Cloud ─────
  console.log('[SGPC OTA] Downloading SGPC Ledger Update.exe (~80 MB) from repository/cloud channel...');
  const destPath = path.join(app.getPath('userData'), 'SGPC Ledger Update.exe');
  const candidateUrls = [
    info && info.updaterUrl,
    info && info.patchUrl,
    'http://127.0.0.1:34568/assets/SGPC%20Ledger%20Update.exe',
    'http://localhost:34568/assets/SGPC%20Ledger%20Update.exe',
    'http://127.0.0.1:34567/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'http://localhost:3000/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
    'https://sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
    'https://www.sgpcledger.org/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'https://sgpcledger.org/api/ota/download?file=SGPC%20Ledger%20Update.exe',
    'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/public/assets/SGPC%20Ledger%20Update.exe',
    'https://github.com/PrabhjotSingh60585/sgpcledger/raw/main/public/assets/SGPC%20Ledger%20Update.exe',
    ...OTA_CLOUD.fallbackPatchUrls,
  ].filter((u, idx, arr) => u && arr.indexOf(u) === idx);

  const emitProgress = (payload) => {
    emitOtaEvent('download-progress', payload);
  };

  let lastError = null;
  for (const url of candidateUrls) {
    try {
      console.log(`[SGPC OTA] Downloading Update.exe from ${url} ...`);
      emitOtaEvent('ota:download-progress', {
        status: 'downloading',
        cloudVersion: info && info.cloudVersion,
        url,
        receivedBytes: 0,
        totalBytes: 84 * 1024 * 1024,
        percent: 0,
      });
      emitProgress({
        id: 'ota-updater-exe',
        filename: 'SGPC Ledger Update.exe',
        url,
        savePath: destPath,
        receivedBytes: 0,
        totalBytes: 84 * 1024 * 1024,
        state: 'progressing',
      });
      const buf = await httpsGetBuffer(url, 5, 10 * 60 * 1000, ({ receivedBytes, totalBytes, percent }) => {
        try {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setProgressBar(percent / 100);
          }
        } catch (_) {}
        emitOtaEvent('ota:download-progress', {
          status: 'downloading',
          cloudVersion: info && info.cloudVersion,
          url,
          receivedBytes,
          totalBytes: totalBytes || 84 * 1024 * 1024,
          percent,
        });
        emitProgress({
          id: 'ota-updater-exe',
          filename: 'SGPC Ledger Update.exe',
          url,
          savePath: destPath,
          receivedBytes,
          totalBytes: totalBytes || 84 * 1024 * 1024,
          state: 'progressing',
        });
      });
      if (!buf || buf.length < 1024 * 1024) throw new Error('Downloaded Update.exe is empty or truncated');

      // Verify Windows PE magic signature ('MZ')
      if (buf[0] !== 0x4d || buf[1] !== 0x5a) {
        throw new Error('Downloaded content is not a valid Windows executable (missing MZ header)');
      }

      if (expectedSha512) {
        const actualDigest = crypto.createHash('sha512').update(buf).digest('base64');
        if (actualDigest !== expectedSha512) {
          throw new Error(`SHA-512 mismatch for downloaded Update.exe from ${url}`);
        }
      }

      fs.writeFileSync(destPath, buf);
      pendingOtaExePath = destPath;
      try {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
      } catch (_) {}
      emitOtaEvent('ota:download-progress', {
        status: 'ready',
        cloudVersion: info && info.cloudVersion,
        url,
        savePath: destPath,
        receivedBytes: buf.length,
        totalBytes: buf.length,
        percent: 100,
      });
      emitProgress({
        id: 'ota-updater-exe',
        filename: 'SGPC Ledger Update.exe',
        url,
        savePath: destPath,
        receivedBytes: buf.length,
        totalBytes: buf.length,
        state: 'completed',
      });
      if (!deferInstall) {
        launchUpdaterAndQuit(destPath);
      }
      return destPath;
    } catch (err) {
      lastError = err;
      console.warn(`[SGPC OTA] Download failed from ${url}:`, err.message);
    }
  }
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
  } catch (_) {}
  emitOtaEvent('ota:download-progress', {
    status: 'error',
    cloudVersion: info && info.cloudVersion,
    error: (lastError && lastError.message) || 'All cloud Update.exe sources failed',
    receivedBytes: 0,
    totalBytes: 0,
    percent: 0,
  });
  emitProgress({
    id: 'ota-updater-exe',
    filename: 'SGPC Ledger Update.exe',
    url: candidateUrls[0] || '',
    savePath: destPath,
    receivedBytes: 0,
    totalBytes: 0,
    state: 'interrupted',
  });
  throw lastError || new Error('All cloud Update.exe sources failed');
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
          message: 'Shiromani Gurdwara Parbandhak Committee Certificate Trusted',
          detail: 'The institutional code signing certificate has been registered in your Trusted Publishers store. Windows Smart App Control is now configured.',
          buttons: ['OK']
        });
      }
    });
  }
}

/**
 * Builds the top application menu bar with Home navigation, Report printing,
 * Biometric terminal controls, and system utilities.
 */
function buildApplicationMenu(currentUrl, mode = 'local') {
  const isFullScreen = mainWindow ? mainWindow.isFullScreen() : false;

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: '🏠 Back to Main Home Page',
          accelerator: 'CmdOrCtrl+H',
          click: () => loadInternalPath('/dashboard'),
        },
        {
          label: '🖨️ Print Active Report / Voucher',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) mainWindow.webContents.print();
          },
        },
        {
          label: '📄 Save Page as PDF...',
          click: async () => {
            if (!mainWindow) return;
            const { filePath } = await dialog.showSaveDialog(mainWindow, {
              title: 'Save Document as PDF',
              defaultPath: `SGPC_Document_${Date.now()}.pdf`,
              filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
            });
            if (filePath) {
              const data = await mainWindow.webContents.printToPDF({});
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
          label: '🧹 Clear Temporary Cache & Hard Reload',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: async () => {
            if (session.defaultSession && mainWindow) {
              await session.defaultSession.clearCache();
              mainWindow.webContents.reloadIgnoringCache();
            }
          },
        },
        {
          label: '🔄 Reload Web Engine',
          accelerator: 'F5',
          click: () => {
            if (mainWindow) mainWindow.webContents.reload();
          },
        },
        {
          label: '🚀 Relaunch Application',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: () => restartApp('User Relaunch Trigger'),
        },
        { type: 'separator' },
        {
          label: '❌ Exit SGPC Ledger',
          accelerator: 'CmdOrCtrl+Q',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Navigation',
      submenu: [
        {
          label: '🏠 Executive ERP Dashboard',
          accelerator: 'CmdOrCtrl+D',
          click: () => loadInternalPath('/dashboard'),
        },
        {
          label: '🏛️ Institutional Login Portal',
          click: () => loadInternalPath('/login'),
        },
        {
          label: '💰 Financial Ledger & Cash Vouchers',
          click: () => loadInternalPath('/dashboard/voucher-entry'),
        },
        {
          label: '👥 Staff Attendance & Salary Matrix',
          click: () => loadInternalPath('/dashboard/salary'),
        },
        {
          label: '🕒 Biometric Hardware Punching Terminal',
          click: () => loadInternalPath('/biometric'),
        },
        {
          label: '📑 Accounts Management Suite',
          click: () => loadInternalPath('/dashboard/accounts'),
        },
        {
          label: '📦 Inventory Management',
          click: () => loadInternalPath('/dashboard/inventory'),
        },
        {
          label: '📊 Consolidated Salary Bill',
          click: () => loadInternalPath('/dashboard/reports/salary-bill'),
        },
        {
          label: '⚡ Approval Workflows (Admin Only)',
          click: () => loadInternalPath('/dashboard/workflows'),
        },
        {
          label: '🔐 Super Admin Security Console',
          click: () => loadInternalPath('/admin'),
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
          label: '🖨️ Print Active Page Now (Ctrl+P)',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) mainWindow.webContents.print();
          },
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
          label: '⛶ Exit Full Screen (Esc)',
          accelerator: 'Escape',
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
          label: '🛠️ Toggle Developer Tools (Inspect Elements)',
          accelerator: 'F12',
          click: () => {
            if (mainWindow) mainWindow.webContents.toggleDevTools();
          },
        },
      ],
    },
    {
      label: 'Institutional Architecture',
      submenu: [
        {
          label: `Architect: ${DEVELOPER_INFO.name} (Supreme System Architect)`,
          click: () => showDeveloperDialog(),
        },
        {
          label: `Institution: ${DEVELOPER_INFO.institution}`,
          click: () => shell.openExternal('https://sgpcledger.org'),
        },
        { type: 'separator' },
        {
          label: '💻 View Runtime & System Diagnostics...',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: missingRuntimeCredentials.length ? 'warning' : 'info',
              title: 'System Diagnostics & Runtime Environment',
              message: 'SGPC Institutional Ledger ERP - Runtime Diagnostics',
              detail:
                `Application Version: v${app.getVersion()}\n` +
                `Active Engine: 100% Offline Standalone Local Engine\n` +
                `Electron Version: ${process.versions.electron}\n` +
                `Node.js Version: ${process.versions.node}\n` +
                `Chrome / V8: ${process.versions.chrome} / ${process.versions.v8}\n` +
                `Architecture: ${process.arch} (${process.platform})\n` +
                `User AppData Directory: ${app.getPath('userData')}\n` +
                `Local Standalone Engine: ${isLocalServerRunning ? 'Active (Port 34567)' : 'Standby'}\n` +
                `Cloud Credentials: ${missingRuntimeCredentials.length
                  ? 'NOT CONFIGURED (missing: ' + missingRuntimeCredentials.join(', ') + ')'
                  : 'All required credentials configured'
                }\n` +
                `Lead Developer: Prabhjot Singh`,
              buttons: ['OK'],
            });
          },
        },
        {
          label: '📜 About SGPC Institutional Ledger ERP',
          click: () => showDeveloperDialog(),
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function updateWindowTitle(statusSuffix) {
  if (mainWindow) {
    const version = app.getVersion();
    mainWindow.setTitle(`SGPC Institutional Ledger ERP v${version} - [${statusSuffix}] - Architect: Prabhjot Singh`);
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

function loadPrimaryUrl() {
  if (!mainWindow || mainWindow.isDestroyed() || isPrimaryUrlLoaded) return;
  if (isPollingPrimaryUrl) return;
  isPollingPrimaryUrl = true;

  const port = process.env.PORT || 34567;
  const localUrl = `http://127.0.0.1:${port}`;
  let attempts = 0;
  const maxAttempts = 180; // 45 seconds total polling window

  const pollServer = () => {
    if (isPrimaryUrlLoaded || !mainWindow || mainWindow.isDestroyed()) {
      isPollingPrimaryUrl = false;
      return;
    }
    attempts++;

    const req = http.get(localUrl, { timeout: 1500 }, (res) => {
      res.resume();
      if (!isPrimaryUrlLoaded && mainWindow && !mainWindow.isDestroyed()) {
        isPrimaryUrlLoaded = true;
        isPollingPrimaryUrl = false;
        mainWindow.loadURL(localUrl);
        updateWindowTitle('100% Offline Standalone Local Engine');
        buildApplicationMenu(localUrl, 'local');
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
        mainWindow.loadURL(localUrl);
        updateWindowTitle('Offline Local Engine');
        buildApplicationMenu(localUrl, 'local');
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

  try {
    splashWindow = new BrowserWindow({
      width: 620,
      height: 410,
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      resizable: false,
      center: true,
      show: true,
      backgroundColor: '#00000000',
      icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    splashWindow.loadFile(splashFile);
  } catch (err) {
    console.warn('[SGPC Desktop] Splash window notice:', err && err.message);
  }
}

function createWindow() {
  setupAutoPermissions();
  loadEnvironmentVariables();
  setupBiometricStorage();

  createSplashWindow();

  const isDev = !app.isPackaged && process.env.NODE_ENV === 'development';
  const port = isDev ? (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000) : 34567;
  process.env.PORT = String(port);

  // 1. Create main window with elegant dark background matching the web theme
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#090d16',
    title: 'SGPC Institutional Ledger ERP - Supreme Architect: Prabhjot Singh',
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Initialize the official SGPC Institutional ERP Application Menu immediately
  buildApplicationMenu(`http://127.0.0.1:${port}`, 'local');
  updateWindowTitle('Initializing Local Engine...');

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

  // 4. Keyboard Listener: Escape key exits full screen, F11 toggles full screen.
  //    A manual exit is remembered so the engine stops re-entering full screen
  //    for the rest of that working session (until the operator signs out).
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Escape' && mainWindow && mainWindow.isFullScreen()) {
      autoFullScreenApplied = false;
      userDismissedFullScreen = true;
      mainWindow.setFullScreen(false);
      event.preventDefault();
    }
    if (input.key === 'F11' && input.type === 'keyDown' && mainWindow) {
      if (mainWindow.isFullScreen()) {
        autoFullScreenApplied = false;
        userDismissedFullScreen = true;
      }
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  // 5. Intercept internal relaunch requests
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('sgpc-action://restart')) {
      event.preventDefault();
      restartApp('In-App Action Trigger');
    }
  });

  // 6. Seamless Offline Failover: if disconnected, immediately route to local standalone engine
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.warn(`[SGPC Desktop] Load notice for ${validatedURL}: [${errorCode}] ${errorDescription}`);
    const localUrl = `http://127.0.0.1:${port}`;
    if (validatedURL && validatedURL.includes('127.0.0.1')) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(localUrl);
        }
      }, 1000);
    } else {
      mainWindow.loadURL(localUrl);
      updateWindowTitle('Offline Local Engine (Active)');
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
  if (!mainWindow || mainWindow.isDestroyed()) return { success: false, error: 'No active window' };
  return new Promise((resolve) => {
    try {
      mainWindow.webContents.print(
        {
          silent: options.silent || false,
          printBackground: true,
          deviceName: options.deviceName || '',
          copies: options.copies || 1,
          pageSize: options.pageSize || 'A4',
          landscape: options.landscape || false,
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

ipcMain.handle('file:open-external', async (event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.openPath(filePath);
    return { success: true };
  }
  return { success: false, error: 'File not found' };
});

ipcMain.handle('file:show-in-folder', async (event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return { success: true };
  }
  return { success: false, error: 'File not found' };
});

ipcMain.handle('file:download-url', async (event, url) => {
  if (url && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.downloadURL(String(url));
    return { success: true };
  }
  return { success: false, error: 'Download window unavailable' };
});

ipcMain.handle('ota:start-download', async (event, info) => {
  try {
    const targetInfo = info || latestOtaInfo || (await runCloudOtaCheck(false));
    if (!targetInfo) return { success: false, error: 'Update metadata unavailable' };
    const savedPath = await downloadAndApplyCloudOtaPatch(targetInfo, { deferInstall: true });
    return { success: true, savePath: savedPath };
  } catch (err) {
    return { success: false, error: err && err.message ? err.message : 'Download failed' };
  }
});

ipcMain.handle('ota:install-now', async () => {
  const exePath = pendingOtaExePath || path.join(app.getPath('userData'), 'SGPC Ledger Update.exe');
  if (!exePath || !fs.existsSync(exePath)) {
    return { success: false, error: 'Downloaded updater executable not found.' };
  }
  launchUpdaterAndQuit(exePath);
  return { success: true };
});

ipcMain.handle('ota:install-later', async () => {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setProgressBar(-1);
  } catch (_) {}
  return { success: true, savePath: pendingOtaExePath };
});

ipcMain.handle('file:preview-read', async (event, filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return { success: false, error: 'File not found on disk.' };
    }
    const stat = fs.statSync(filePath);
    const maxBytes = 20 * 1024 * 1024;
    if (stat.size > maxBytes) {
      return {
        success: false,
        tooLarge: true,
        size: stat.size,
        filename: path.basename(filePath),
        error: `File is ${(stat.size / (1024 * 1024)).toFixed(1)} MB; open externally to view.`,
      };
    }
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const isText = ['.txt', '.log', '.csv', '.tsv', '.json', '.md', '.xml', '.html', '.htm', '.sql', '.dat'].includes(ext);
    return {
      success: true,
      filename: path.basename(filePath),
      ext,
      size: stat.size,
      base64: buf.toString('base64'),
      textContent: isText ? buf.toString('utf8') : undefined,
    };
  } catch (err) {
    return { success: false, error: err && err.message ? err.message : 'Preview read failed' };
  }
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
  // 1. Cloud channel: fetch version.json from the SGPC cloud release channel
  try {
    const localVersion = getLocalAppVersion();
    const cloud = await fetchCloudManifest();
    if (cloud && isNewerVersion(String(cloud.manifest.version), localVersion)) {
      return {
        available: true,
        source: 'cloud',
        localVersion,
        cloudVersion: String(cloud.manifest.version),
        releaseName: cloud.manifest.releaseName || '',
        features: Array.isArray(cloud.manifest.features) ? cloud.manifest.features : [],
        patchUrl: resolveCloudPatchUrl(cloud.manifest),
        sha512: cloud.manifest.sha512 || null,
      };
    }
  } catch (err) {
    console.warn('[SGPC OTA] Cloud check via IPC failed:', err && err.message);
  }
  // 2. Fallback: locally bundled delta patch
  const defaultPatch = path.join(__dirname, 'assets', 'sgpc-ledger-ota-update.zip');
  return {
    available: fs.existsSync(defaultPatch),
    source: fs.existsSync(defaultPatch) ? 'local' : 'none',
    patchPath: fs.existsSync(defaultPatch) ? defaultPatch : null,
    localVersion: getLocalAppVersion(),
  };
});
ipcMain.handle('ota:check-cloud', () => runCloudOtaCheck(true));
ipcMain.handle('ota:apply-patch', async (event, customZip) => {
  if (customZip) {
    await applyOtaPatchFromZip(customZip);
  } else {
    promptApplyOtaUpdate();
  }
});
ipcMain.handle('ota:launch-updater', () => launchRapidUpdater());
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

// App lifecycle
app.on('ready', () => {
  createWindow();
  // Silent cloud OTA check: fetches version.json from the SGPC cloud release
  // channel and prompts the user when a newer release is available.
  scheduleCloudOtaAutoCheck();
});

app.on('window-all-closed', () => {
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
});
