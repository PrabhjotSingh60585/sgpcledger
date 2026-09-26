const { app, BrowserWindow, dialog, Menu, shell, session, ipcMain } = require('electron');
const path = require('path');
const http = require('http');
const https = require('https');
const fs = require('fs');
const { spawn, exec } = require('child_process');

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let activeEngineMode = 'local'; // 'local' (offline standalone) | 'cloud' | 'auto'
let isLocalServerRunning = false;
let showTradingViewPill = false;

// Developer & Institution Identification
const DEVELOPER_INFO = {
  name: 'Prabhjot Singh',
  role: 'Supreme System Architect & Super Administrator',
  institution: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
  division: 'SGPC IT & Digital Systems Architecture',
  email: 'babaajapalsingh@gmail.com',
  portal: 'https://sgpcledger.org',
  version: '1.0.1',
};

// Persistent configuration path in user application data
const configPath = path.join(app.getPath('userData'), 'desktop-config.json');

function loadDesktopConfig() {
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed.cloudUrl && parsed.cloudUrl.includes('vercel.app')) {
        parsed.cloudUrl = 'https://sgpcledger.org';
        fs.writeFileSync(configPath, JSON.stringify(parsed, null, 2), 'utf8');
      }
      return parsed;
    }
  } catch (_) {}
  return {
    cloudUrl: 'https://sgpcledger.org',
    mode: 'local', // Default to 100% offline standalone engine, no dependency on sgpcledger.org
    autoUpdate: false,
    showTradingViewPill: false,
  };
}

function saveDesktopConfig(newConfig) {
  try {
    const current = loadDesktopConfig();
    const merged = { ...current, ...newConfig };
    fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  } catch (err) {
    console.warn('Failed to save desktop config:', err);
    return newConfig;
  }
}

const desktopConfig = loadDesktopConfig();
activeEngineMode = desktopConfig.mode || 'local';
showTradingViewPill = desktopConfig.showTradingViewPill === true;

/**
 * Automatically loads .env.local and sets up working environment for Standalone Next.js
 */
function loadEnvironmentVariables() {
  const userDataDir = app.getPath('userData');
  process.env.SGPC_USER_DATA_DIR = userDataDir;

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
    } catch (_) {}
  }

  // Institutional fallbacks
  if (!process.env.FIREBASE_PROJECT_ID) process.env.FIREBASE_PROJECT_ID = 'studio-2642813347-1f8c4';
  if (!process.env.FIREBASE_CLIENT_EMAIL) process.env.FIREBASE_CLIENT_EMAIL = 'firebase-adminsdk-fbsvc@studio-2642813347-1f8c4.iam.gserviceaccount.com';
  if (!process.env.GMAIL_USER) process.env.GMAIL_USER = 'babaajapalsingh@gmail.com';
  if (!process.env.GMAIL_APP_PASSWORD) process.env.GMAIL_APP_PASSWORD = 'wnibrxpulzqwfbnw';
  if (!process.env.SMTP_HOST) process.env.SMTP_HOST = 'smtp.gmail.com';
  if (!process.env.SMTP_PORT) process.env.SMTP_PORT = '587';
  if (!process.env.SGPC_NOREPLY_EMAIL) process.env.SGPC_NOREPLY_EMAIL = 'babaajapalsingh@gmail.com';
  if (!process.env.SGPC_FROM_NAME) process.env.SGPC_FROM_NAME = 'SGPC LEDGER';
  if (!process.env.NEXT_PUBLIC_APP_URL) process.env.NEXT_PUBLIC_APP_URL = 'https://sgpcledger.org';
}

/**
 * Initializes and synchronizes biometric database & configuration
 */
function setupBiometricStorage() {
  const userDataDir = app.getPath('userData');
  const userBioConfig = path.join(userDataDir, 'biometric.config.json');
  const userBioDb = path.join(userDataDir, 'local_biometric_db.json');

  const bundledBioConfig = path.join(__dirname, 'biometric.config.json');
  const bundledBioDb = path.join(__dirname, 'local_biometric_db.json');

  // Copy bundled config to user AppData if missing
  if (!fs.existsSync(userBioConfig)) {
    if (fs.existsSync(bundledBioConfig)) {
      try { fs.copyFileSync(bundledBioConfig, userBioConfig); } catch (_) {}
    } else {
      const defaultBio = {
        apiEnabled: true,
        apiKey: "SGPC_LOCAL_BIO_SECRET_2025",
        allowedIPs: ["127.0.0.1", "192.168.", "10."],
        machine: { ip: "192.168.018.198", port: 5005 },
        mysql: { host: "127.0.0.1", user: "root", password: "", database: "sgpc ledger", port: 3306, table: "AttendanceLogs" }
      };
      try { fs.writeFileSync(userBioConfig, JSON.stringify(defaultBio, null, 2), 'utf8'); } catch (_) {}
    }
  }

  // Copy bundled or update db in user AppData if bundled has more records
  if (!fs.existsSync(userBioDb)) {
    if (fs.existsSync(bundledBioDb)) {
      try { fs.copyFileSync(bundledBioDb, userBioDb); } catch (_) {}
    } else {
      try { fs.writeFileSync(userBioDb, JSON.stringify({ punches: [] }, null, 2), 'utf8'); } catch (_) {}
    }
  } else if (fs.existsSync(bundledBioDb)) {
    try {
      const bundled = JSON.parse(fs.readFileSync(bundledBioDb, 'utf8'));
      const user = JSON.parse(fs.readFileSync(userBioDb, 'utf8'));
      if ((bundled.punches?.length || 0) > (user.punches?.length || 0)) {
        fs.copyFileSync(bundledBioDb, userBioDb);
      }
    } catch (_) {}
  }

  // Auto-start MySQL if XAMPP is installed and port 3306 not yet listening
  try {
    const xamppStart = 'C:\\xampp\\mysql_start.bat';
    if (fs.existsSync(xamppStart)) {
      const net = require('net');
      const testSocket = new net.Socket();
      testSocket.setTimeout(500);
      testSocket.on('connect', () => { testSocket.destroy(); });
      testSocket.on('error', () => {
        testSocket.destroy();
        const cp = require('child_process');
        cp.spawn('cmd.exe', ['/c', 'cd /d C:\\xampp && mysql_start.bat'], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        }).unref();
      });
      testSocket.connect(3306, '127.0.0.1');
    }
  } catch (_) {}

  // Also ensure standalone directory has access to biometric configs
  const standaloneDir = path.join(__dirname, '.next', 'standalone');
  if (fs.existsSync(standaloneDir)) {
    const standaloneBioConfig = path.join(standaloneDir, 'biometric.config.json');
    const standaloneBioDb = path.join(standaloneDir, 'local_biometric_db.json');
    if (!fs.existsSync(standaloneBioConfig) && fs.existsSync(userBioConfig)) {
      try { fs.copyFileSync(userBioConfig, standaloneBioConfig); } catch (_) {}
    }
    if (fs.existsSync(userBioDb)) {
      try { fs.copyFileSync(userBioDb, standaloneBioDb); } catch (_) {}
    }
  }
}

/**
 * Configure automatic permissions acceptance so user is never prompted at install/runtime
 */
function setupAutoPermissions() {
  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      // Auto-grant all browser permissions (notifications, camera/scanner, microphone, media, clipboard, printing)
      callback(true);
    });

    session.defaultSession.setPermissionCheckHandler(() => true);

    session.defaultSession.on('will-download', (event, item) => {
      item.once('done', (event, state) => {
        if (state === 'completed' && mainWindow) {
          mainWindow.webContents.send('download-completed', item.getFilename());
        }
      });
    });
  }

  // Register Windows Firewall rule silently on install/launch for LAN biometric clocks
  if (process.platform === 'win32') {
    try {
      const execPath = process.execPath;
      if (execPath && !execPath.includes('electron.exe')) {
        exec(
          `netsh advfirewall firewall add rule name="SGPC Ledger Biometric Local Service" dir=in action=allow program="${execPath}" enable=yes`,
          () => {}
        );
      }
    } catch (_) {}
  }
}

/**
 * Over-The-Air TradingView-Style Application Restart
 */
async function restartAppTradingViewStyle(reason = 'OTA Update Applied') {
  console.log(`[SGPC Desktop] Executing Instant OTA Restart: ${reason}`);
  try {
    if (session.defaultSession) {
      await session.defaultSession.clearCache();
      await session.defaultSession.clearStorageData();
    }
  } catch (_) {}
  app.relaunch();
  app.exit(0);
}

/**
 * Injects a TradingView-style floating update/restart pill into the active web document
 */
function injectTradingViewUpdateBanner() {
  if (!mainWindow || !showTradingViewPill) return;

  const script = `
    (function() {
      if (document.getElementById('sgpc-tv-update-pill')) return;

      const style = document.createElement('style');
      style.textContent = \`
        @keyframes sgpcPulseDot {
          0%, 100% { transform: scale(1); opacity: 1; box-shadow: 0 0 10px #10b981; }
          50% { transform: scale(1.3); opacity: 0.8; box-shadow: 0 0 16px #34d399; }
        }
        #sgpc-tv-update-pill {
          position: fixed;
          bottom: 18px;
          right: 22px;
          z-index: 2147483647;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 16px;
          background: rgba(10, 15, 29, 0.92);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 9999px;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 16px rgba(56, 189, 248, 0.2);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          user-select: none;
          transition: transform 0.2s ease, opacity 0.2s ease;
        }
        #sgpc-tv-update-pill:hover {
          transform: translateY(-2px);
          box-shadow: 0 16px 42px rgba(0, 0, 0, 0.65), 0 0 22px rgba(56, 189, 248, 0.35);
        }
        .sgpc-pill-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #10b981;
          animation: sgpcPulseDot 2s infinite ease-in-out;
        }
        .sgpc-pill-text {
          font-size: 12px;
          font-weight: 600;
          color: #f1f5f9;
          letter-spacing: 0.3px;
        }
        .sgpc-pill-dev {
          font-size: 10px;
          color: #94a3b8;
          border-left: 1px solid rgba(255,255,255,0.15);
          padding-left: 8px;
        }
        .sgpc-restart-btn {
          background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%);
          color: #ffffff !important;
          border: none;
          outline: none;
          border-radius: 9999px;
          padding: 5px 13px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 5px;
          box-shadow: 0 3px 10px rgba(37, 99, 235, 0.45);
          transition: all 0.15s ease;
        }
        .sgpc-restart-btn:hover {
          background: linear-gradient(135deg, #0369a1 0%, #1d4ed8 100%);
          transform: scale(1.04);
        }
        .sgpc-restart-btn:active {
          transform: scale(0.96);
        }
        .sgpc-pill-close {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 15px;
          cursor: pointer;
          padding: 0 2px;
          line-height: 1;
        }
        .sgpc-pill-close:hover {
          color: #ffffff;
        }
      \`;
      document.head.appendChild(style);

      const pill = document.createElement('div');
      pill.id = 'sgpc-tv-update-pill';
      pill.innerHTML = \`
        <div class="sgpc-pill-dot" title="Over-The-Air Engine Active"></div>
        <div class="sgpc-pill-text">SGPC OTA Active</div>
        <div class="sgpc-pill-dev">Architect: Prabhjot Singh</div>
        <button class="sgpc-restart-btn" id="sgpc-tv-restart-trigger" title="Instant OTA System Relaunch">
          <span>🚀 Restart to Apply</span>
        </button>
        <button class="sgpc-pill-close" id="sgpc-tv-dismiss-btn" title="Dismiss Banner">✕</button>
      \`;

      document.body.appendChild(pill);

      document.getElementById('sgpc-tv-restart-trigger').addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = 'sgpc-action://restart';
      });

      document.getElementById('sgpc-tv-dismiss-btn').addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        pill.style.display = 'none';
      });
    })();
  `;

  mainWindow.webContents.executeJavaScript(script).catch(() => {});
}

/**
 * Check for newer releases or OTA updates
 */
function checkForAppUpdates(notifyIfUpToDate = false) {
  const options = {
    hostname: 'api.github.com',
    path: '/repos/PrabhjotSingh60585/sgpcledger/releases/latest',
    headers: {
      'User-Agent': 'SGPC-Ledger-Desktop-App',
    },
  };

  https
    .get(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          if (res.statusCode === 200) {
            const release = JSON.parse(data);
            const latestVersion = release.tag_name || release.name || '';
            const currentVersion = app.getVersion();

            if (latestVersion && latestVersion !== currentVersion && latestVersion !== `v${currentVersion}`) {
              dialog
                .showMessageBox(mainWindow, {
                  type: 'info',
                  title: 'SGPC Ledger OTA Update Available 🚀',
                  message: `New Release Detected: ${latestVersion} (Current: v${currentVersion})`,
                  detail:
                    release.body ||
                    'An updated version of SGPC Ledger is available with new institutional features and security enhancements. You can restart the app immediately to apply over-the-air updates or download the installer.',
                  buttons: ['🚀 Restart to Apply Update', 'Download Installer', 'Later'],
                  defaultId: 0,
                })
                .then(({ response }) => {
                  if (response === 0) {
                    restartAppTradingViewStyle('GitHub OTA Update Applied');
                  } else if (response === 1 && release.html_url) {
                    shell.openExternal(release.html_url);
                  }
                });
            } else if (notifyIfUpToDate) {
              dialog
                .showMessageBox(mainWindow, {
                  type: 'info',
                  title: 'SGPC Ledger Up To Date',
                  message: `You are running the latest version of SGPC Ledger (v${currentVersion}).`,
                  detail:
                    `Architecture: Lead Developer Prabhjot Singh (Supreme System Architect)\n` +
                    `Cloud Host: https://sgpcledger.org\n` +
                    `OTA Synchronization: Active`,
                  buttons: ['🚀 Restart App Now', 'OK'],
                })
                .then(({ response }) => {
                  if (response === 0) {
                    restartAppTradingViewStyle('Manual OTA Relaunch');
                  }
                });
            }
          }
        } catch (_) {}
      });
    })
    .on('error', () => {});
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
      `Cloud Portal: ${DEVELOPER_INFO.portal}\n` +
      `Official Email: ${DEVELOPER_INFO.email}\n` +
      `Version: v${app.getVersion()} (${DEVELOPER_INFO.version})\n\n` +
      `Core Architecture Highlights:\n` +
      `• Ultra-Fast Instant Launch Subsystem (Zero-Latency Web & Native)\n` +
      `• Fullscreen & Window Management System with Esc/F11 Controls\n` +
      `• Seamless One-Button Over-The-Air (OTA) Instant Synchronization\n` +
      `• Dual-Engine Architecture (Live Cloud + Offline Next.js Standalone)\n` +
      `• Biometric Hardware LAN Sync Subsystem & MySQL Integration\n` +
      `• Institutional 2FA Matrix with Master Emergency Recovery PINs`,
    buttons: ['Open Web Portal (sgpcledger.org)', '🚀 Relaunch App', 'Close'],
    defaultId: 0,
  }).then(({ response }) => {
    if (response === 0) {
      shell.openExternal(DEVELOPER_INFO.portal);
    } else if (response === 1) {
      restartAppTradingViewStyle('Developer Menu Relaunch');
    }
  });
}

/**
 * Builds the top application menu bar with Full Screen exit, Developer name,
 * TradingView restart, and Institutional quick navigation.
 */
function buildApplicationMenu(currentUrl, mode) {
  const isFullScreen = mainWindow ? mainWindow.isFullScreen() : false;

  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: '🖨️ Print Receipt / Voucher',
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
          label: '🚀 Instant OTA Restart & Apply',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: () => restartAppTradingViewStyle('File Menu Relaunch'),
        },
        {
          label: '🧹 Clear Offline Cache & Hard Reload',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: async () => {
            if (session.defaultSession && mainWindow) {
              await session.defaultSession.clearCache();
              await session.defaultSession.clearStorageData();
              mainWindow.webContents.reloadIgnoringCache();
            }
          },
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
      label: 'View',
      submenu: [
        {
          label: isFullScreen ? '⛶ Exit Full Screen' : '⛶ Enter Full Screen',
          accelerator: 'F11',
          click: () => {
            if (mainWindow) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen());
            }
          },
        },
        {
          label: '⛶ Exit Full Screen (Esc)',
          accelerator: 'Escape',
          enabled: isFullScreen,
          click: () => {
            if (mainWindow && mainWindow.isFullScreen()) {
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
          label: '🔄 Reload Web Engine',
          accelerator: 'F5',
          click: () => {
            if (mainWindow) mainWindow.webContents.reload();
          },
        },
        {
          label: '⚡ Hard Reload (Bypass Cache)',
          accelerator: 'CmdOrCtrl+F5',
          click: () => {
            if (mainWindow) mainWindow.webContents.reloadIgnoringCache();
          },
        },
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
      label: 'Modules',
      submenu: [
        {
          label: '🏛️ Institutional Login Portal',
          click: () => loadInternalPath('/login'),
        },
        {
          label: '📊 Executive ERP Dashboard',
          click: () => loadInternalPath('/dashboard'),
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
          label: '📑 Multi-Institutional Ledger Books',
          click: () => loadInternalPath('/dashboard/ledgers'),
        },
        {
          label: '🔐 Super Admin Security Console',
          click: () => loadInternalPath('/admin'),
        },
        {
          label: '⚙️ Biometric Hardware & Database Settings',
          click: () => loadInternalPath('/admin/biometric-config'),
        },
      ],
    },
    {
      label: 'Deployment Engine',
      submenu: [
        {
          label: '🟢 Live Institutional Cloud Engine (Instant Web Sync)',
          type: 'checkbox',
          checked: mode === 'cloud',
          click: () => {
            activeEngineMode = 'cloud';
            saveDesktopConfig({ mode: 'cloud' });
            if (mainWindow) {
              mainWindow.loadURL(desktopConfig.cloudUrl || 'https://sgpcledger.org');
              updateWindowTitle('Live Cloud');
              buildApplicationMenu(desktopConfig.cloudUrl, 'cloud');
            }
          },
        },
        {
          label: '⚡ Standalone Local Engine (127.0.0.1 Offline Standalone)',
          type: 'checkbox',
          checked: mode === 'local',
          click: () => {
            activeEngineMode = 'local';
            saveDesktopConfig({ mode: 'local' });
            if (mainWindow) {
              const port = process.env.PORT || 34567;
              mainWindow.loadURL(`http://127.0.0.1:${port}`);
              updateWindowTitle('Offline Local Engine');
              buildApplicationMenu(`http://127.0.0.1:${port}`, 'local');
            }
          },
        },
        {
          label: '🔄 Intelligent Failover Mode (Cloud Primary / Offline Standby)',
          type: 'checkbox',
          checked: mode === 'auto',
          click: () => {
            activeEngineMode = 'auto';
            saveDesktopConfig({ mode: 'auto' });
            loadPrimaryUrl();
          },
        },
        { type: 'separator' },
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
      label: 'System Updates',
      submenu: [
        {
          label: '🚀 Instant OTA Restart & Apply',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: () => restartAppTradingViewStyle('OTA Menu Trigger'),
        },
        {
          label: '🔄 Check for Over-The-Air Updates...',
          click: () => checkForAppUpdates(true),
        },
        {
          label: '💡 Toggle In-App OTA Update Indicator',
          type: 'checkbox',
          checked: showTradingViewPill,
          click: (item) => {
            showTradingViewPill = item.checked;
            saveDesktopConfig({ showTradingViewPill: item.checked });
            if (showTradingViewPill) {
              injectTradingViewUpdateBanner();
            } else if (mainWindow) {
              mainWindow.webContents.executeJavaScript(
                `const p = document.getElementById('sgpc-tv-update-pill'); if (p) p.remove();`
              ).catch(() => {});
            }
          },
        },
        { type: 'separator' },
        {
          label: '🌐 Launch Institutional Portal (sgpcledger.org)',
          click: () => shell.openExternal('https://sgpcledger.org'),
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
          label: 'ℹ️ Developer Profile & System Architecture Info...',
          click: () => showDeveloperDialog(),
        },
        {
          label: '💻 View Runtime & System Diagnostics...',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'System Diagnostics & Runtime Environment',
              message: 'SGPC Institutional Ledger ERP - Runtime Diagnostics',
              detail:
                `Application Version: v${app.getVersion()}\n` +
                `Active Mode: ${activeEngineMode}\n` +
                `Electron Version: ${process.versions.electron}\n` +
                `Node.js Version: ${process.versions.node}\n` +
                `Chrome / V8: ${process.versions.chrome} / ${process.versions.v8}\n` +
                `Architecture: ${process.arch} (${process.platform})\n` +
                `User AppData Directory: ${app.getPath('userData')}\n` +
                `Local Engine Active: ${isLocalServerRunning ? 'Yes (Port 34567)' : 'Standby'}\n` +
                `Cloud Target: ${desktopConfig.cloudUrl || 'https://sgpcledger.org'}\n` +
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
    mainWindow.setTitle(`SGPC Institutional Ledger ERP v${version} - [${statusSuffix}] - Developer: Prabhjot Singh`);
  }
}

/**
 * Helper to navigate to relative paths on active engine
 */
function loadInternalPath(relativePath) {
  if (!mainWindow) return;
  const port = process.env.PORT || 34567;
  const baseUrl = activeEngineMode === 'local' ? `http://127.0.0.1:${port}` : (desktopConfig.cloudUrl || 'https://sgpcledger.org');
  mainWindow.loadURL(`${baseUrl}${relativePath}`);
}

/**
 * Starts the local Next.js standalone engine in the background
 * Searching all production and packaged resource locations.
 */
function startLocalStandaloneEngine(port) {
  if (isLocalServerRunning) return;

  const candidates = [
    path.join(__dirname, '.next', 'standalone', 'server.js'),
    path.join(__dirname, '.next', 'standalone', 'sgpcledger', 'server.js'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone', 'server.js'),
    path.join(process.resourcesPath || '', 'app', '.next', 'standalone', 'sgpcledger', 'server.js'),
    path.join(process.resourcesPath || '', '.next', 'standalone', 'server.js'),
    path.join(process.resourcesPath || '', '.next', 'standalone', 'sgpcledger', 'server.js'),
  ];
  const serverPath = candidates.find((p) => p && fs.existsSync(p));

  if (!serverPath) {
    console.warn(`[SGPC Desktop] Standalone server.js not found in candidate paths. Skipping local engine boot.`);
    return;
  }

  process.env.PORT = String(port);
  process.env.HOSTNAME = '127.0.0.1';
  process.env.NODE_ENV = 'production';

  try {
    const execDir = path.dirname(serverPath);
    if (fs.existsSync(execDir)) {
      process.chdir(execDir);
    }
  } catch (e) {
    console.error('Error setting working directory:', e);
  }

  try {
    require(serverPath);
    isLocalServerRunning = true;
    console.log(`[SGPC Desktop] Embedded Standalone Engine initialized on http://127.0.0.1:${port}`);
  } catch (err) {
    console.warn('[SGPC Desktop] Standalone engine background startup notice:', err.message);
  }
}

/**
 * Loads the primary target URL immediately (sub-200ms) with local offline priority.
 */
function loadPrimaryUrl() {
  if (!mainWindow) return;
  const port = process.env.PORT || 34567;
  const cloudUrl = desktopConfig.cloudUrl || 'https://sgpcledger.org';
  const localUrl = `http://127.0.0.1:${port}`;

  if (activeEngineMode === 'local') {
    const checkAndLoad = (attempts = 0) => {
      http.get(localUrl, (res) => {
        if (mainWindow) {
          mainWindow.loadURL(localUrl);
          updateWindowTitle('Offline Local Engine (Active)');
          buildApplicationMenu(localUrl, 'local');
        }
      }).on('error', () => {
        if (attempts < 30) {
          setTimeout(() => checkAndLoad(attempts + 1), 150);
        } else if (mainWindow) {
          mainWindow.loadURL(localUrl);
          updateWindowTitle('Offline Local Engine');
          buildApplicationMenu(localUrl, 'local');
        }
      });
    };

    if (process.env.NODE_ENV === 'development') {
      mainWindow.loadURL(localUrl);
      updateWindowTitle('Offline Local Engine (Dev)');
      buildApplicationMenu(localUrl, 'local');
    } else {
      checkAndLoad();
    }
    return;
  }

  // In 'cloud' or 'auto' mode:
  mainWindow.loadURL(cloudUrl);
  updateWindowTitle('Live Cloud Web • Instant OTA');
  buildApplicationMenu(cloudUrl, activeEngineMode);
}

function createWindow() {
  setupAutoPermissions();
  loadEnvironmentVariables();
  setupBiometricStorage();

  const isDev = process.env.NODE_ENV === 'development';
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : isDev ? 3000 : 34567;
  process.env.PORT = String(port);

  // 1. Create main window with elegant dark background matching the web theme
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    show: false, // will show immediately on ready-to-show or within 200ms
    backgroundColor: '#090d16',
    title: 'SGPC Institutional Ledger ERP - Supreme Architect: Prabhjot Singh',
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // 2. Ultra-Fast Presentation: Show window immediately as soon as ready to paint
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
  });

  // Guarantee window is visible within 300ms even on slow displays
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
      }
    }
  }, 300);

  // 3. Dynamic Fullscreen updates: rebuild menu on fullscreen transitions
  mainWindow.on('enter-full-screen', () => {
    buildApplicationMenu(mainWindow.webContents.getURL(), activeEngineMode);
  });
  mainWindow.on('leave-full-screen', () => {
    buildApplicationMenu(mainWindow.webContents.getURL(), activeEngineMode);
  });

  // 4. Keyboard Listener: Escape key exits full screen, F11 toggles full screen
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Escape' && mainWindow && mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
      event.preventDefault();
    }
    if (input.key === 'F11' && input.type === 'keyDown' && mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  // 5. Intercept TradingView-style in-page restart links
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('sgpc-action://restart')) {
      event.preventDefault();
      restartAppTradingViewStyle('In-App Action Trigger');
    }
  });

  // 6. Seamless Offline Failover: if cloud disconnects, automatically route to local engine
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && validatedURL.startsWith('http') && !validatedURL.includes('127.0.0.1')) {
      console.warn(`[SGPC Desktop] Cloud endpoint unreachable (${errorDescription}). Seamlessly routing to local standalone engine...`);
      const localUrl = `http://127.0.0.1:${port}`;
      mainWindow.loadURL(localUrl);
      updateWindowTitle('Offline Local Engine (Active)');
      buildApplicationMenu(localUrl, 'local');
    }
  });

  // 7. Inject TradingView floating update pill once DOM is ready
  mainWindow.webContents.on('dom-ready', () => {
    injectTradingViewUpdateBanner();
  });

  // 8. Start local standalone engine immediately for 100% offline standalone capability
  if (!isDev) {
    startLocalStandaloneEngine(port);
  }

  // 9. Launch primary local URL
  loadPrimaryUrl();

  // Check for OTA updates in background 10 seconds after start if configured
  if (!isDev && desktopConfig.autoUpdate === true) {
    setTimeout(() => checkForAppUpdates(false), 10000);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// App lifecycle
app.on('ready', () => {
  createWindow();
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
    } catch (_) {}
  }
});
