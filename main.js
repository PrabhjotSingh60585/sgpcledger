const { app, BrowserWindow, dialog, Menu, shell, session } = require('electron');
const path = require('path');
const http = require('http');
const https = require('https');
const fs = require('fs');
const { spawn, exec } = require('child_process');

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let activeEngineMode = 'auto'; // 'auto' | 'cloud' | 'local'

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
    mode: 'auto', // 'auto' (try cloud first with offline fallback), 'local' (force local server), 'cloud'
    autoUpdate: true,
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

    // Set download behavior and print defaults
    session.defaultSession.on('will-download', (event, item) => {
      // Allow automatic downloads of receipts, excel reports, audit PDFs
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
 * Test whether the local Next.js standalone engine is answering HTTP requests
 */
function checkServerReady(port, callback) {
  let attempts = 0;
  const maxAttempts = 75; // 75 * 400ms = 30 seconds
  const check = () => {
    attempts++;
    const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
      if (res.statusCode === 200 || res.statusCode === 302 || res.statusCode === 307 || res.statusCode === 404) {
        callback(null);
      } else {
        if (attempts < maxAttempts) {
          setTimeout(check, 400);
        } else {
          callback(new Error(`Server returned unexpected HTTP ${res.statusCode}`));
        }
      }
    });

    req.on('error', (err) => {
      if (attempts < maxAttempts) {
        setTimeout(check, 400);
      } else {
        callback(new Error(`Connection timeout: ${err.message}`));
      }
    });
  };
  check();
}

/**
 * Test whether cloud hosted URL is reachable with a short timeout
 */
function checkCloudReachable(url, timeoutMs = 3500) {
  return new Promise((resolve) => {
    try {
      const parsedUrl = new URL(url);
      const client = parsedUrl.protocol === 'https:' ? https : http;
      const req = client.get(
        url,
        {
          headers: { 'User-Agent': 'SGPCLedgerDesktop/1.0' },
          timeout: timeoutMs,
        },
        (res) => {
          if (res.statusCode >= 200 && res.statusCode < 500) {
            resolve(true);
          } else {
            resolve(false);
          }
        }
      );
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
      req.on('error', () => {
        resolve(false);
      });
    } catch (_) {
      resolve(false);
    }
  });
}

/**
 * Check for newer releases on GitHub (OTA Update Option)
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
                  title: 'SGPC Ledger Update Available 🚀',
                  message: `New Release Detected: ${latestVersion} (Current: v${currentVersion})`,
                  detail:
                    release.body ||
                    'An updated version of SGPC Ledger is available with the latest features, security rules, and biometric synchronization.',
                  buttons: ['View Release & Download', 'Later'],
                  defaultId: 0,
                })
                .then(({ response }) => {
                  if (response === 0 && release.html_url) {
                    shell.openExternal(release.html_url);
                  }
                });
            } else if (notifyIfUpToDate) {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Up To Date',
                message: `You are running the latest version of SGPC Ledger (v${currentVersion}).`,
                buttons: ['OK'],
              });
            }
          }
        } catch (_) {}
      });
    })
    .on('error', () => {});
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 360,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const splashFile = path.join(__dirname, 'build', 'splash.html');
  if (fs.existsSync(splashFile)) {
    splashWindow.loadFile(splashFile);
  }
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function buildApplicationMenu(currentUrl, mode) {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Print Document / Receipt',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) mainWindow.webContents.print();
          },
        },
        { type: 'separator' },
        {
          label: 'Exit SGPC Ledger',
          accelerator: 'CmdOrCtrl+Q',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Cloud & Offline Modes',
      submenu: [
        {
          label: '🟢 Live Cloud Mode (Instant Updates)',
          type: 'checkbox',
          checked: mode === 'cloud',
          click: async () => {
            activeEngineMode = 'cloud';
            saveDesktopConfig({ mode: 'cloud' });
            if (mainWindow) {
              mainWindow.loadURL(desktopConfig.cloudUrl || 'https://sgpcledger.org');
              updateWindowTitle('Live Cloud');
            }
          },
        },
        {
          label: '⚡ Local Offline Mode (Standalone Engine)',
          type: 'checkbox',
          checked: mode === 'local',
          click: () => {
            activeEngineMode = 'local';
            saveDesktopConfig({ mode: 'local' });
            if (mainWindow) {
              const port = process.env.PORT || 34567;
              mainWindow.loadURL(`http://127.0.0.1:${port}`);
              updateWindowTitle('Offline Local');
            }
          },
        },
        {
          label: '🔄 Auto-Switch (Cloud Online / Offline Local)',
          type: 'checkbox',
          checked: mode === 'auto',
          click: async () => {
            activeEngineMode = 'auto';
            saveDesktopConfig({ mode: 'auto' });
            determineAndLoadTargetUrl(process.env.PORT || 34567);
          },
        },
        { type: 'separator' },
        {
          label: '⚙️ Configure Cloud URL...',
          click: async () => {
            // Prompt to customize URL
            dialog
              .showMessageBox(mainWindow, {
                type: 'question',
                title: 'Cloud URL Configuration',
                message: `Current Cloud Endpoint: ${desktopConfig.cloudUrl || 'https://sgpcledger.org'}`,
                detail: 'To point to a different deployment, edit desktop-config.json in your user settings.',
                buttons: ['Open Config Folder', 'OK'],
              })
              .then(({ response }) => {
                if (response === 0) {
                  shell.showItemInFolder(configPath);
                }
              });
          },
        },
      ],
    },
    {
      label: 'Updates & Sync',
      submenu: [
        {
          label: '🔄 Refresh & Fetch Cloud Updates',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            if (mainWindow) mainWindow.webContents.reload();
          },
        },
        {
          label: '🚀 Check for Desktop Releases (OTA)',
          click: () => checkForAppUpdates(true),
        },
        {
          label: '🧹 Clear Offline Cache & Reload',
          click: async () => {
            if (session.defaultSession && mainWindow) {
              await session.defaultSession.clearCache();
              await session.defaultSession.clearStorageData({
                storages: ['serviceworkers', 'cachestorage'],
              });
              mainWindow.webContents.reload();
            }
          },
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', accelerator: 'F5' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen', accelerator: 'F11' },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function updateWindowTitle(statusSuffix) {
  if (mainWindow) {
    const version = app.getVersion();
    mainWindow.setTitle(`SGPC Institutional Ledger ERP v${version} - [${statusSuffix}]`);
  }
}

async function determineAndLoadTargetUrl(port) {
  const localUrl = `http://127.0.0.1:${port}`;
  const cloudUrl = desktopConfig.cloudUrl || 'https://sgpcledger.org';

  if (activeEngineMode === 'local') {
    mainWindow.loadURL(localUrl);
    updateWindowTitle('Offline Local Engine');
    buildApplicationMenu(localUrl, 'local');
    return;
  }

  if (activeEngineMode === 'cloud') {
    mainWindow.loadURL(cloudUrl);
    updateWindowTitle('Live Cloud');
    buildApplicationMenu(cloudUrl, 'cloud');
    return;
  }

  // Auto Mode: check if cloud is responsive
  const isCloudAlive = await checkCloudReachable(cloudUrl, 3000);
  if (isCloudAlive) {
    mainWindow.loadURL(cloudUrl);
    updateWindowTitle('Live Cloud • Auto Updates');
    buildApplicationMenu(cloudUrl, 'auto');
  } else {
    mainWindow.loadURL(localUrl);
    updateWindowTitle('Offline Mode • Local Standalone Engine');
    buildApplicationMenu(localUrl, 'auto');
  }
}

function createWindow() {
  createSplashWindow();
  setupAutoPermissions();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    title: 'SGPC Institutional Ledger ERP',
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  const isDev = process.env.NODE_ENV === 'development';
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : isDev ? 3000 : 34567;

  // Seamless failover: if cloud disconnects, automatically switch to local engine
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && validatedURL.startsWith('http') && !validatedURL.includes('127.0.0.1')) {
      console.warn(`Cloud endpoint unreachable (${errorDescription}). Falling back to local offline engine...`);
      const localUrl = `http://127.0.0.1:${port}`;
      mainWindow.loadURL(localUrl);
      updateWindowTitle('Offline Fallback Mode');
    }
  });

  if (isDev) {
    checkServerReady(port, (err) => {
      if (err) console.warn('Dev server notice:', err.message);
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      mainWindow.loadURL(`http://127.0.0.1:${port}`);
      mainWindow.show();
      buildApplicationMenu(`http://127.0.0.1:${port}`, 'local');
    });
  } else {
    // -------------------------------------------------------------
    // Production: Always start local Next.js standalone engine in background
    // -------------------------------------------------------------
    const standaloneDir = path.join(__dirname, '.next', 'standalone');
    const directServer = path.join(standaloneDir, 'server.js');
    const nestedServer = path.join(standaloneDir, 'sgpcledger', 'server.js');
    const serverPath = fs.existsSync(directServer) ? directServer : nestedServer;

    process.env.PORT = String(port);
    process.env.HOSTNAME = '127.0.0.1';
    process.env.NODE_ENV = 'production';

    // Switch current working directory to standalone directory
    try {
      const execDir = path.dirname(serverPath);
      if (fs.existsSync(execDir)) {
        process.chdir(execDir);
      }
    } catch (e) {
      console.error('Error setting working directory:', e);
    }

    if (fs.existsSync(serverPath)) {
      try {
        require(serverPath);
        console.log(`SGPC Embedded Engine initialized on http://127.0.0.1:${port}`);
      } catch (err) {
        console.error('Next.js standalone engine direct startup notice:', err);
      }
    } else {
      console.warn(`Standalone server.js not found at ${serverPath}. Checking fallback...`);
    }

    checkServerReady(port, async (err) => {
      if (err) {
        console.warn('Local engine check notice:', err.message);
      }

      await determineAndLoadTargetUrl(port);

      setTimeout(() => {
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        mainWindow.show();
        mainWindow.focus();

        // Check for OTA desktop updates in the background
        if (desktopConfig.autoUpdate !== false) {
          setTimeout(() => checkForAppUpdates(false), 5000);
        }
      }, 600);
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', createWindow);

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
