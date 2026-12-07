const fs = require('fs');
const path = require('path');

function getCoversRoot({
  platform = process.platform,
  localAppData = process.env.LOCALAPPDATA,
  userData = ''
} = {}) {
  if (platform === 'win32' && localAppData) {
    return path.join(localAppData, 'Project_Lightning', 'gamesImages');
  }
  return path.join(userData, 'gamesImages');
}

function getGameCover(coversRoot, gameId) {
  if (!gameId) return null;
  const gameDir = path.join(coversRoot, String(gameId));
  if (!fs.existsSync(gameDir)) return null;
  const candidates = fs.readdirSync(gameDir).filter((name) =>
    /^(nexus_cover|library_600x900)\.(png|jpe?g|webp)$/i.test(name)
  );
  if (candidates.length === 0) return null;
  return path.join(gameDir, candidates[0]);
}

async function cacheGameCover(coversRoot, { gameId, filename = 'nexus_cover.jpg', buffer = null, url = null, fetchFn = fetch }) {
  if (!gameId) throw new Error('gameId is required');
  const gameDir = path.join(coversRoot, String(gameId));
  fs.mkdirSync(gameDir, { recursive: true });

  let data = buffer;
  if (!data && url) {
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`Failed to fetch cover: HTTP ${res.status}`);
    data = Buffer.from(await res.arrayBuffer());
  }
  if (!data || data.length === 0) {
    throw new Error('Cover image data is empty');
  }

  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const targetPath = path.join(gameDir, safeName);
  fs.writeFileSync(targetPath, data);
  return targetPath;
}

function registrarBypassIPC({ ipcMain, coversRoot }) {
  ipcMain.handle('bypass:coversRoot', () => coversRoot);

  ipcMain.handle('bypass:getGameCover', (_event, payload) => {
    const gameId = typeof payload === 'object' ? payload?.gameId : payload;
    return getGameCover(coversRoot, gameId);
  });

  ipcMain.handle('bypass:cacheGameCover', async (_event, payload = {}) => {
    const buffer = payload.base64 ? Buffer.from(payload.base64, 'base64') : null;
    const savedPath = await cacheGameCover(coversRoot, {
      gameId: payload.gameId,
      filename: payload.filename || 'nexus_cover.jpg',
      buffer,
      url: payload.url
    });
    return { path: savedPath };
  });
}

module.exports = {
  getCoversRoot,
  getGameCover,
  cacheGameCover,
  registrarBypassIPC
};
