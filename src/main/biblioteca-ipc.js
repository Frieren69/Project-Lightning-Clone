const fs = require('fs');
const os = require('os');
const path = require('path');

function registrarBibliotecaIPC({ ipcMain, db, systemService }) {
  ipcMain.handle('biblioteca:listGames', (_event, filter = {}) => {
    return db.listGames(filter);
  });

  ipcMain.handle('biblioteca:getGame', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return db.getGame(id);
  });

  ipcMain.handle('biblioteca:addGame', (_event, payload) => {
    return db.addGame(payload || {});
  });

  ipcMain.handle('biblioteca:updateGame', (_event, payload = {}) => {
    const { id, patch } = payload;
    return db.updateGame(id, patch);
  });

  ipcMain.handle('biblioteca:deleteGame', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return { deleted: db.deleteGame(id) };
  });

  ipcMain.handle('biblioteca:iniciarSesion', (_event, payload) => {
    const juegoId = typeof payload === 'object' ? payload?.juegoId : payload;
    return db.startSession(juegoId);
  });

  ipcMain.handle('biblioteca:cerrarSesion', (_event, payload) => {
    const sessionId = typeof payload === 'object' ? payload?.sessionId : payload;
    const durationSeconds = typeof payload === 'object' ? payload?.durationSeconds : null;
    return db.endSession(sessionId, durationSeconds);
  });

  ipcMain.handle('biblioteca:launchJuego', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    const game = db.getGame(id);
    if (!game) {
      return { ok: false, error: 'Game not found' };
    }
    if (!game.ruta_ejecutable) {
      return { ok: false, error: 'No executable configured for this game' };
    }

    let session = null;
    const launchResult = systemService.launchExecutable(game.ruta_ejecutable, game.install_path, {
      onExit: ({ durationSeconds }) => {
        if (session?.sessionId) {
          db.endSession(session.sessionId, durationSeconds);
        }
      }
    });
    if (!launchResult.ok) {
      return launchResult;
    }

    session = db.startSession(game.id);
    return {
      ok: true,
      pid: launchResult.pid,
      session,
      game: db.getGame(game.id)
    };
  });

  ipcMain.handle('biblioteca:listCategories', () => db.listCategories());

  ipcMain.handle('biblioteca:createCategory', (_event, payload) => {
    const nombre = typeof payload === 'object' ? payload?.nombre : payload;
    return db.createCategory(nombre);
  });

  ipcMain.handle('biblioteca:deleteCategory', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return { deleted: db.deleteCategory(id) };
  });

  ipcMain.handle('biblioteca:assignCategory', (_event, { juegoId, categoriaId } = {}) => {
    return db.assignGameCategory(juegoId, categoriaId);
  });

  ipcMain.handle('biblioteca:removeCategory', (_event, { juegoId, categoriaId } = {}) => {
    return db.removeGameCategory(juegoId, categoriaId);
  });

  ipcMain.handle('biblioteca:listSources', () => db.listSources());

  ipcMain.handle('biblioteca:addSource', (_event, payload = {}) => {
    return db.addSource(payload);
  });

  ipcMain.handle('biblioteca:deleteSource', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    return { deleted: db.deleteSource(id) };
  });

  ipcMain.handle('biblioteca:getPreference', (_event, payload) => {
    const key = typeof payload === 'object' ? payload?.key : payload;
    const defaultValue = typeof payload === 'object' ? payload?.defaultValue ?? null : null;
    return db.getPreference(key, defaultValue);
  });

  ipcMain.handle('biblioteca:setPreference', (_event, { key, value } = {}) => {
    return db.setPreference(key, value);
  });

  ipcMain.handle('biblioteca:getStats', () => db.getStats());

  ipcMain.handle('biblioteca:verifyDownloadPath', (_event, payload) => {
    const targetPath = typeof payload === 'object' ? payload?.path : payload;
    if (typeof targetPath !== 'string' || !targetPath.trim()) {
      return { valid: false, error: 'Path is empty' };
    }
    try {
      const exists = fs.existsSync(targetPath);
      if (!exists) return { valid: false, error: 'Directory does not exist' };
      fs.accessSync(targetPath, fs.constants.W_OK);
      return { valid: true };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  });

  ipcMain.handle('biblioteca:getJuegoPorIGDB', (_event, payload) => {
    const igdbId = typeof payload === 'object' ? payload?.igdbId : payload;
    return db.getGameByIgdbId(igdbId);
  });

  ipcMain.handle('biblioteca:deleteInstallFiles', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    const game = db.getGame(id);
    if (!game) return { ok: false, error: 'Game not found' };
    if (game.install_path && fs.existsSync(game.install_path)) {
      fs.rmSync(game.install_path, { recursive: true, force: true });
    }
    const updated = db.updateGame(game.id, {
      instalado: false,
      install_path: null,
      ruta_ejecutable: null
    });
    return { ok: true, game: updated };
  });

  ipcMain.handle('biblioteca:createLauncherShortcut', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    const game = db.getGame(id);
    if (!game) return { ok: false, error: 'Game not found' };
    const safeName = String(game.titulo || `game-${game.id}`).replace(/[<>:"/\\|?*\x00-\x1F]/g, '').trim() || `game-${game.id}`;
    const desktopDir = path.join(os.homedir(), 'Desktop');
    fs.mkdirSync(desktopDir, { recursive: true });
    if (process.platform === 'win32') {
      const shortcutPath = path.join(desktopDir, `${safeName}.url`);
      fs.writeFileSync(shortcutPath, `[InternetShortcut]\nURL=lightning://launch-game?id=${game.id}\n`, 'utf8');
      return { ok: true, shortcutPath };
    }
    const desktopFilePath = path.join(desktopDir, `${safeName}.desktop`);
    fs.writeFileSync(
      desktopFilePath,
      `[Desktop Entry]\nType=Application\nName=${safeName}\nExec=xdg-open lightning://launch-game?id=${game.id}\n`,
      'utf8'
    );
    return { ok: true, shortcutPath: desktopFilePath };
  });

  ipcMain.handle('biblioteca:restoreJuegoMedia', (_event, payload) => {
    const id = typeof payload === 'object' ? payload?.id : payload;
    const game = db.getGame(id);
    if (!game) return { ok: false, error: 'Game not found' };
    return { ok: Boolean(game.cover_url), coverUrl: game.cover_url || null };
  });

  ipcMain.handle('biblioteca:getCachedFuentes', () => db.listSources());

  ipcMain.handle('biblioteca:refreshStaleFuentesCache', () => ({
    ok: true,
    sources: db.listSources()
  }));
}

module.exports = {
  registrarBibliotecaIPC
};
