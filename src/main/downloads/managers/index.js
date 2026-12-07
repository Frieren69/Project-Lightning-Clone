const path = require('path');
const { detectDownloadProvider } = require('../../download-providers');
const { resolveCatbox } = require('./catbox-manager');
const { resolveGofile } = require('./gofile-manager');
const { resolveBuzzheavier } = require('./buzzheavier-manager');
const { resolveRootz, resolveMegadb, resolveAnkergames } = require('./hoster-fallbacks');
const { resolveTorrent } = require('./torrent-manager');

function inferFilenameFromUrl(rawUrl, fallback = 'download.bin') {
  try {
    const parsed = new URL(rawUrl);
    const base = path.basename(parsed.pathname);
    return base && base !== '/' ? decodeURIComponent(base) : fallback;
  } catch {
    return fallback;
  }
}

async function resolveDownloadTarget(rawUrl) {
  const provider = detectDownloadProvider(rawUrl);

  switch (provider) {
    case 'torrent':
      return resolveTorrent(rawUrl);
    case 'catbox':
      return resolveCatbox(rawUrl);
    case 'gofile':
      return resolveGofile(rawUrl);
    case 'buzzheavier':
      return resolveBuzzheavier(rawUrl);
    case 'rootz':
      return resolveRootz(rawUrl);
    case 'megadb':
      return resolveMegadb(rawUrl);
    case 'ankergames':
      return resolveAnkergames(rawUrl);
    default:
      return {
        provider,
        directUrl: rawUrl,
        headers: {},
        filename: inferFilenameFromUrl(rawUrl)
      };
  }
}

module.exports = {
  resolveDownloadTarget,
  inferFilenameFromUrl
};
