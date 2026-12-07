function detectDownloadProvider(rawUrl) {
  if (typeof rawUrl !== 'string') return 'gofile';
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('magnet:') || lower.endsWith('.torrent')) {
    return 'torrent';
  }

  let hostname = '';
  try {
    const parsed = new URL(trimmed);
    hostname = parsed.hostname.toLowerCase();
  } catch {
    return 'gofile';
  }

  if (hostname === 'rootz.so' || hostname.endsWith('.rootz.so')) {
    return 'rootz';
  }

  if (
    hostname === 'buzzheavier.com' ||
    hostname.endsWith('.buzzheavier.com') ||
    hostname === 'bzzhr.co' ||
    hostname.endsWith('.bzzhr.co') ||
    hostname === 'bzzhr.to' ||
    hostname.endsWith('.bzzhr.to') ||
    hostname === 'fuckingfast.net' ||
    hostname.endsWith('.fuckingfast.net')
  ) {
    return 'buzzheavier';
  }

  if (
    hostname === 'megadb.net' ||
    hostname.endsWith('.megadb.net') ||
    hostname === 'megadb.xyz' ||
    hostname.endsWith('.megadb.xyz')
  ) {
    return 'megadb';
  }

  if (hostname === 'ankergames.net' || hostname.endsWith('.ankergames.net')) {
    return 'ankergames';
  }

  if (
    hostname === 'catbox.moe' ||
    hostname === 'files.catbox.moe' ||
    hostname.endsWith('.catbox.moe')
  ) {
    return 'catbox';
  }

  return 'gofile';
}

module.exports = {
  detectDownloadProvider
};
