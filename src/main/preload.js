const { contextBridge, ipcRenderer } = require('electron');
const path = require('path');

function getArgValue(prefix) {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}

const fromGameShortcut = getArgValue('--from-game-shortcut=') === 'true';
const launchGameId = getArgValue('--launch-game-id=');
const appVersion = getArgValue('--app-version=') || '5.1.0';

const allowedPushChannels = new Set([
  'window:maximized-changed',
  'lightning:url',
  'network:status-changed',
  'mando-nativo-status',
  'mando-nativo-input',
  'fix:download-progress',
  'downloads:progress'
]);

contextBridge.exposeInMainWorld('api', {
  ejecutar(fnName, ...args) {
    ipcRenderer.send('accion-sistema', fnName, ...args);
  },
  ejecutarAsync(channel, payload) {
    return ipcRenderer.invoke(channel, payload);
  },
  send(channel, ...args) {
    ipcRenderer.send(channel, ...args);
  },
  on(channel, callback) {
    if (!allowedPushChannels.has(channel) || typeof callback !== 'function') {
      return () => {};
    }
    const listener = (_event, ...args) => callback(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
});

contextBridge.exposeInMainWorld('appLaunchContext', {
  fromGameShortcut,
  launchGameId
});

contextBridge.exposeInMainWorld('appConfig', {
  version: appVersion,
  platform: process.platform,
  getVersion: () => ipcRenderer.sendSync('get-app-version'),
  instalarActualizacion: (data) => ipcRenderer.send('descargar-e-instalar', data)
});

contextBridge.exposeInMainWorld('nodeFs', {
  existsSync: (p) => ipcRenderer.sendSync('fs-exists-sync', p),
  mkdirSync: (p, opts) => ipcRenderer.sendSync('fs-mkdir-sync', p, opts),
  readdirSync: (p) => ipcRenderer.sendSync('fs-readdir-sync', p),
  readFileSync: (p, enc) => ipcRenderer.sendSync('fs-readfile-sync', p, enc),
  statSync: (p) => ipcRenderer.sendSync('fs-stat-sync', p)
});

contextBridge.exposeInMainWorld('nodePath', {
  join: (...parts) => path.join(...parts),
  parse: (p) => path.parse(p),
  basename: (p, ext) => path.basename(p, ext),
  dirname: (p) => path.dirname(p),
  extname: (p) => path.extname(p)
});
