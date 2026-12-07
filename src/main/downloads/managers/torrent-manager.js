function parseMagnetUri(magnetUrl) {
  if (typeof magnetUrl !== 'string' || !magnetUrl.startsWith('magnet:?')) {
    throw new Error('Invalid magnet URI');
  }
  const query = new URLSearchParams(magnetUrl.slice('magnet:?'.length));
  const xt = query.get('xt') || '';
  const dn = query.get('dn') || 'torrent-download';
  const trackers = query.getAll('tr');
  const hashMatch = xt.match(/urn:btih:([a-zA-Z0-9]+)/i);
  if (!hashMatch) {
    throw new Error('Magnet URI missing btih infohash');
  }
  return {
    infoHash: hashMatch[1].toLowerCase(),
    displayName: dn,
    trackers
  };
}

async function resolveTorrent(rawUrl) {
  const meta = rawUrl.startsWith('magnet:?') ? parseMagnetUri(rawUrl) : { displayName: 'torrent-file' };
  throw new Error(
    `Torrent engine native addon (lightning-torrent-engine.node) is not bundled in clean-room build (${meta.displayName})`
  );
}

module.exports = {
  parseMagnetUri,
  resolveTorrent
};
