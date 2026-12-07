const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const pkg = require('../../package.json');
const { StorageService } = require('./storage-service');
const { I18nService } = require('./i18n-service');
const { NetworkStatusService } = require('./network-status');
const { SystemService } = require('../services/SystemService');
const { BibliotecaDB } = require('./biblioteca-db');
const { registrarBibliotecaIPC } = require('./biblioteca-ipc');
const { DownloadManager } = require('./download-manager');
const { scanInstallFolder } = require('./extract-worker');
const { getCoversRoot, registrarBypassIPC } = require('./bypass-ipc');
const { registrarFixesIPC } = require('./fixes-ipc');
const { registrarLightningToolsIPC } = require('./lightningtools-ipc');
const { createTray } = require('./tray');
const { startHidWorker } = require('./hid-input-worker');

if (process.platform === 'linux') {
  process.env.ELECTRON_DISABLE_SANDBOX = '1';
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('disable-dev-shm-usage');
}

const isSmokeTest = process.argv.includes('--smoke-test');
let mainWindow = null;
let isRendererReady = false;
const pendingLightningUrls = [];
let storageService = null;
let i18nService = null;
let networkService = null;
let systemService = null;
let bibliotecaDb = null;
let downloadManager = null;
let tray = null;
let hidWorker = null;
let isQuitting = false;

function extractLightningUrlFromArgs(argv = []) {
  return argv.find((arg) => typeof arg === 'string' && arg.startsWith('lightning://')) || null;
}

function registerLightningProtocolClient() {
  if (!app.isDefaultProtocolClient('lightning')) {
    app.setAsDefaultProtocolClient('lightning');
  }
}

function processLightningUrl(url) {
  if (!url) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('lightning:url', url);
  }
}

function flushLightningQueue() {
  if (!isRendererReady) return;
  while (pendingLightningUrls.length > 0) {
    const url = pendingLightningUrls.shift();
    processLightningUrl(url);
  }
}

function parseLaunchShortcutContext(argv = []) {
  const rawUrl = extractLightningUrlFromArgs(argv);
  if (!rawUrl) {
    return { fromGameShortcut: false, launchGameId: '' };
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'launch-game') {
      const gameId = parsed.searchParams.get('id') || parsed.searchParams.get('gameId') || '';
      return { fromGameShortcut: true, launchGameId: gameId };
    }
  } catch {
    // Ignore malformed protocol URL
  }
  return { fromGameShortcut: false, launchGameId: '' };
}

function createWindow() {
  const { fromGameShortcut, launchGameId } = parseLaunchShortcutContext(process.argv);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1280,
    minHeight: 720,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0b0e14',
    show: !isSmokeTest,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      additionalArguments: [
        `--from-game-shortcut=${fromGameShortcut}`,
        `--launch-game-id=${launchGameId}`,
        `--app-version=${pkg.version}`
      ]
    }
  });

  mainWindow.on('maximize', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', false);
    }
  });

  mainWindow.on('close', (event) => {
    if (
      !isQuitting &&
      !isSmokeTest &&
      process.platform === 'win32' &&
      storageService?.load('minimizeToTray') !== false
    ) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    isRendererReady = false;
  });

  if (app.isPackaged) {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const isDevToolsShortcut =
        input.key === 'F12' ||
        ((input.control || input.meta) && input.shift && ['I', 'C', 'J'].includes(input.key.toUpperCase()));
      if (isDevToolsShortcut) {
        event.preventDefault();
      }
    });
    mainWindow.webContents.on('context-menu', (event) => {
      event.preventDefault();
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error(`Renderer failed to load (${errorCode}): ${errorDescription}`);
    if (isSmokeTest) app.exit(1);
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/window/index.html'));
}

function registerCoreIPC() {
  ipcMain.on('accion-sistema', (_event, action, ...args) => {
    if (systemService) {
      systemService.dispatch(action, ...args);
    }
  });

  ipcMain.on('renderer:ready', () => {
    isRendererReady = true;
    flushLightningQueue();
    if (isSmokeTest) {
      console.log('SMOKE_TEST_OK');
      setTimeout(() => app.quit(), 150);
    }
  });

  ipcMain.handle('app:get-version', () => pkg.version);

  ipcMain.on('get-app-version', (event) => {
    event.returnValue = pkg.version;
  });

  ipcMain.on('descargar-e-instalar', (_event, data = {}) => {
    const targetUrl = data?.url || data?.releaseUrl;
    if (typeof targetUrl === 'string' && /^https?:\/\//i.test(targetUrl)) {
      shell.openExternal(targetUrl);
    }
  });

  ipcMain.on('fs-exists-sync', (event, p) => {
    try { event.returnValue = typeof p === 'string' && fs.existsSync(p); } catch { event.returnValue = false; }
  });
  ipcMain.on('fs-mkdir-sync', (event, p, opts) => {
    try { fs.mkdirSync(p, opts); event.returnValue = true; } catch { event.returnValue = false; }
  });
  ipcMain.on('fs-readdir-sync', (event, p) => {
    try { event.returnValue = fs.readdirSync(p); } catch { event.returnValue = []; }
  });
  ipcMain.on('fs-readfile-sync', (event, p, enc) => {
    try { event.returnValue = fs.readFileSync(p, enc); } catch { event.returnValue = null; }
  });
  ipcMain.on('fs-stat-sync', (event, p) => {
    try {
      const st = fs.statSync(p);
      event.returnValue = { size: st.size, isFile: st.isFile(), isDirectory: st.isDirectory(), mtimeMs: st.mtimeMs };
    } catch {
      event.returnValue = null;
    }
  });

  ipcMain.handle('app:getDefaultDownloadPath', () => {
    return storageService.load('downloadPath') || path.join(app.getPath('userData'), 'downloads');
  });

  ipcMain.handle('app:getPlatform', () => process.platform);

  ipcMain.handle('app:openExternal', (_event, url) => {
    return systemService.openExternalUrl(url, ['https:', 'http:']);
  });

  ipcMain.handle('onlinefix:download', (_event, { url, uri, uris, destinationDir, gameTitle } = {}) => {
    const targetUrl = url || uri || (Array.isArray(uris) ? uris[0] : null);
    if (!targetUrl) {
      throw new Error('Download URL is required');
    }
    return downloadManager.start({
      url: targetUrl,
      title: gameTitle || 'Online-Fix',
      destDir: destinationDir || storageService.load('downloadPath') || ''
    });
  });
  ipcMain.handle('app:get-window-state', () => ({
    isMaximized: mainWindow ? mainWindow.isMaximized() : false
  }));

  ipcMain.handle('storage:load', (_event, payload) => {
    const key = typeof payload === 'string' ? payload : payload?.key;
    return storageService.load(key);
  });

  ipcMain.handle('storage:save', (_event, payload) => {
    if (payload && typeof payload === 'object' && 'key' in payload) {
      return storageService.save(payload.key, payload.value);
    }
    return storageService.save(payload);
  });

  ipcMain.handle('i18n:get-state', () => i18nService.getState());

  ipcMain.handle('i18n:change-language', (_event, payload) => {
    const lang = typeof payload === 'string' ? payload : payload?.language;
    const state = i18nService.setLanguage(lang);
    storageService.save('language', state.language);
    return state;
  });

  ipcMain.handle('network:check', () => networkService.check());

  ipcMain.handle('network:start-monitoring', () => {
    networkService.startMonitoring();
    return { monitoring: true };
  });

  ipcMain.handle('network:stop-monitoring', () => {
    networkService.stopMonitoring();
    return { monitoring: false };
  });

  ipcMain.handle('dialog:openDirectory', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      ...options
    });
    return result.canceled ? null : result.filePaths[0] || null;
  });

  ipcMain.handle('dialog:openFile', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      ...options
    });
    return result.canceled ? null : result.filePaths[0] || null;
  });

  ipcMain.handle('dialog:openImage', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
      ...options
    });
    return result.canceled ? null : result.filePaths[0] || null;
  });

  ipcMain.handle('downloads:list', () => downloadManager.list());

  ipcMain.handle('downloads:validate', (_event, payload) => {
    const url = typeof payload === 'string' ? payload : payload?.url;
    return downloadManager.validate(url);
  });

  ipcMain.handle('downloads:start', (_event, payload = {}) => {
    const configuredDir = storageService.load('downloadPath');
    return downloadManager.start({
      ...payload,
      destDir: payload.destDir || configuredDir || ''
    });
  });

  ipcMain.handle('downloads:pause', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return downloadManager.pause(id);
  });

  ipcMain.handle('downloads:resume', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return downloadManager.resume(id);
  });

  ipcMain.handle('downloads:stop', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return { stopped: downloadManager.stop(id) };
  });

  ipcMain.handle('downloads:scanInstallFolder', (_event, payload) => {
    const dirPath = typeof payload === 'string' ? payload : payload?.path;
    return scanInstallFolder(dirPath);
  });
}

const initialUrl = extractLightningUrlFromArgs(process.argv);
if (initialUrl) {
  pendingLightningUrls.push(initialUrl);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const url = extractLightningUrlFromArgs(argv);
    if (url) {
      pendingLightningUrls.push(url);
      flushLightningQueue();
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    const configPath = path.join(userDataDir, 'config.json');
    const dbPath = path.join(userDataDir, 'biblioteca.db');

    storageService = new StorageService(configPath);
    const savedLang = storageService.load('language') || 'en';
    i18nService = new I18nService(path.join(__dirname, '../locales'), savedLang);
    networkService = new NetworkStatusService();
    systemService = new SystemService({
      shell,
      getMainWindow: () => mainWindow
    });
    bibliotecaDb = new BibliotecaDB(dbPath);
    downloadManager = new DownloadManager({
      defaultDownloadDir: path.join(userDataDir, 'downloads'),
      onProgress: (snapshot) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('downloads:progress', snapshot);
        }
      }
    });

    networkService.onChange((status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('network:status-changed', status);
      }
    });

    registerLightningProtocolClient();
    registerCoreIPC();
    registrarBibliotecaIPC({ ipcMain, db: bibliotecaDb, systemService });
    registrarBypassIPC({
      ipcMain,
      coversRoot: getCoversRoot({ userData: userDataDir })
    });
    registrarFixesIPC({
      ipcMain,
      tempDir: path.join(userDataDir, 'temp-fixes'),
      sendProgress: (progress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('fix:download-progress', progress);
        }
      }
    });
    registrarLightningToolsIPC({ ipcMain, storageService });
    createWindow();
    if (!isSmokeTest) {
      networkService.startMonitoring();
      tray = createTray({
        getMainWindow: () => mainWindow,
        onNavigate: (page) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('lightning:url', `lightning://navigate?page=${page}`);
          }
        },
        onQuit: () => {
          isQuitting = true;
          app.quit();
        }
      });
      hidWorker = startHidWorker({
        onStatus: (status) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('mando-nativo-status', status);
          }
        },
        onInput: (input) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('mando-nativo-input', input);
          }
        }
      });
    }
  });
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  if (networkService) {
    networkService.stopMonitoring();
  }
  if (hidWorker) {
    hidWorker.terminate().catch(() => {});
  }
  if (tray) {
    tray.destroy();
  }
  if (bibliotecaDb) {
    bibliotecaDb.close();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
