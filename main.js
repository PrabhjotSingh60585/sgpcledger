const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWindow;
let splashWindow;

function checkServerReady(port, callback) {
  let attempts = 0;
  const maxAttempts = 70; // 70 * 400ms = 28 seconds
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

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 450,
    height: 350,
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

function createWindow() {
  createSplashWindow();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    title: 'SGPC Institutional Ledger',
    icon: path.join(__dirname, 'build', 'sgpc-ledger.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  const isDev = process.env.NODE_ENV === 'development';
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : (isDev ? 3000 : 34567);

  if (isDev) {
    checkServerReady(port, (err) => {
      if (err) console.warn('Dev server warning:', err.message);
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      mainWindow.loadURL(`http://127.0.0.1:${port}`);
      mainWindow.show();
    });
  } else {
    // Production standalone Next.js server startup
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

    if (!fs.existsSync(serverPath)) {
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      dialog.showErrorBox(
        'SGPC Ledger Installation Error',
        `Server core files missing.\nExpected path: ${serverPath}\nPlease reinstall the application.`
      );
      return;
    }

    try {
      require(serverPath);
    } catch (err) {
      console.error('Failed to start Next.js standalone server:', err);
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      dialog.showErrorBox(
        'SGPC Ledger Startup Error',
        `The internal accounting engine could not start.\nError: ${err.message}\n${err.stack || ''}`
      );
      return;
    }

    checkServerReady(port, (err) => {
      if (err) {
        console.error('Server check failed:', err);
      }
      mainWindow.loadURL(`http://127.0.0.1:${port}`);
      
      setTimeout(() => {
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        mainWindow.show();
        mainWindow.focus();
      }, 500);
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
