const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

function verifySteamPath(steamPath) {
  if (typeof steamPath !== 'string' || !steamPath.trim()) {
    return { valid: false, error: 'Steam path is empty' };
  }
  const normalized = steamPath.trim();
  if (!fs.existsSync(normalized)) {
    return { valid: false, error: 'Directory does not exist' };
  }
  const hasSteamExe = fs.existsSync(path.join(normalized, 'steam.exe'));
  const hasConfigDir = fs.existsSync(path.join(normalized, 'config'));
  return {
    valid: true,
    hasSteamExe,
    hasConfigDir,
    pluginsDir: getPluginsDir(normalized)
  };
}

function getPluginsDir(steamPath) {
  return path.join(steamPath, 'config', 'stplug-in');
}

function listInstalledAppIds(steamPath) {
  const pluginsDir = getPluginsDir(steamPath);
  if (!fs.existsSync(pluginsDir)) return [];
  return fs
    .readdirSync(pluginsDir)
    .filter((name) => name.toLowerCase().endsWith('.lua'))
    .map((name) => path.basename(name, '.lua'));
}

function addAppId(steamPath, appId, luaContent = null) {
  const cleanId = String(appId || '').trim();
  if (!/^\d+$/.test(cleanId)) {
    throw new Error('AppID must be a numeric Steam AppID');
  }
  const pluginsDir = getPluginsDir(steamPath);
  fs.mkdirSync(pluginsDir, { recursive: true });
  const targetFile = path.join(pluginsDir, `${cleanId}.lua`);
  const content = luaContent || `addappid(${cleanId})\n`;
  fs.writeFileSync(targetFile, content, 'utf8');
  return { appId: cleanId, filePath: targetFile };
}

function importFiles(steamPath, filePaths = []) {
  const pluginsDir = getPluginsDir(steamPath);
  fs.mkdirSync(pluginsDir, { recursive: true });
  const imported = [];
  for (const src of filePaths) {
    if (typeof src === 'string' && fs.existsSync(src)) {
      const dest = path.join(pluginsDir, path.basename(src));
      fs.copyFileSync(src, dest);
      imported.push(dest);
    }
  }
  return { imported };
}

function removeAppId(steamPath, appId) {
  const cleanId = String(appId || '').trim();
  const targetFile = path.join(getPluginsDir(steamPath), `${cleanId}.lua`);
  if (fs.existsSync(targetFile)) {
    fs.unlinkSync(targetFile);
    return { removed: true };
  }
  return { removed: false };
}

function clearPlugins(steamPath) {
  const pluginsDir = getPluginsDir(steamPath);
  if (!fs.existsSync(pluginsDir)) return { cleared: 0 };
  const entries = fs.readdirSync(pluginsDir);
  let cleared = 0;
  for (const name of entries) {
    const full = path.join(pluginsDir, name);
    if (fs.statSync(full).isFile()) {
      fs.unlinkSync(full);
      cleared += 1;
    }
  }
  return { cleared };
}

function registrarLightningToolsIPC({ ipcMain, storageService }) {
  const resolveSteamPath = (explicitPath) => {
    const target = explicitPath || storageService.load('steamPath');
    if (!target) throw new Error('Steam path is not configured');
    return target;
  };

  ipcMain.handle('lightningtools:verifySteamPath', (_event, payload) => {
    const steamPath = typeof payload === 'string' ? payload : payload?.steamPath;
    return verifySteamPath(steamPath);
  });

  ipcMain.handle('lightningtools:listInstalled', (_event, payload = {}) => {
    const steamPath = payload?.steamPath || storageService.load('steamPath');
    if (!steamPath) return [];
    return listInstalledAppIds(steamPath);
  });

  ipcMain.handle('lightningtools:addAppId', (_event, payload = {}) => {
    const steamPath = resolveSteamPath(payload.steamPath);
    return addAppId(steamPath, payload.appId, payload.luaContent);
  });

  ipcMain.handle('lightningtools:importFiles', (_event, payload = {}) => {
    const steamPath = resolveSteamPath(payload.steamPath);
    return importFiles(steamPath, payload.filePaths || []);
  });

  ipcMain.handle('lightningtools:removeAppId', (_event, payload = {}) => {
    const steamPath = resolveSteamPath(payload.steamPath);
    return removeAppId(steamPath, payload.appId);
  });

  ipcMain.handle('lightningtools:clearPlugins', (_event, payload = {}) => {
    const steamPath = resolveSteamPath(payload.steamPath);
    return clearPlugins(steamPath);
  });

  ipcMain.handle('lightningtools:restartSteam', async (_event, payload = {}) => {
    const steamPath = resolveSteamPath(payload?.steamPath);
    const exeName = process.platform === 'win32' ? 'steam.exe' : 'steam';
    const steamExe = path.join(steamPath, exeName);
    if (!fs.existsSync(steamExe)) {
      throw new Error(`Could not find ${exeName} in ${steamPath}`);
    }

    if (process.platform === 'win32') {
      await new Promise((resolve) => {
        execFile('taskkill', ['/F', '/IM', 'steam.exe'], () => resolve());
      });
      await new Promise((r) => setTimeout(r, 600));
    }

    const child = spawn(steamExe, [], {
      cwd: steamPath,
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    return { restarted: true, steamExe };
  });

  ipcMain.handle('lightningtools:fetchAppMeta', async (_event, payload = {}) => {
    const cleanId = String(payload?.appId || '').trim();
    if (!/^\d+$/.test(cleanId)) return null;
    try {
      const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${cleanId}`);
      if (!res.ok) return null;
      const json = await res.json();
      const entry = json?.[cleanId];
      if (!entry?.success || !entry?.data) return null;
      const headerImage = entry.data.header_image || '';
      let portraitImage = '';
      if (headerImage) {
        portraitImage = headerImage.replace(/\/header[^/]*(\?.*)?$/i, '/library_600x900.jpg$1');
      }
      return {
        name: entry.data.name || '',
        headerImage,
        portraitImage,
        capsuleImage: entry.data.capsule_image || ''
      };
    } catch {
      return null;
    }
  });
}

module.exports = {
  verifySteamPath,
  getPluginsDir,
  listInstalledAppIds,
  addAppId,
  importFiles,
  removeAppId,
  clearPlugins,
  registrarLightningToolsIPC
};
