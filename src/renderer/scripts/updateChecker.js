const RELEASES_API = 'https://api.github.com/repos/LightnigFast/Project-Lightning/releases/latest';

export function isNewerVersion(latest, current) {
  const parse = (v) =>
    String(v || '0')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const a = parse(latest);
  const b = parse(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

export async function checkForUpdates(currentVersion, fetchFn = fetch) {
  const res = await fetchFn(RELEASES_API, {
    headers: { Accept: 'application/vnd.github+json' }
  });
  if (!res.ok) {
    throw new Error(`Update check failed: HTTP ${res.status}`);
  }
  const release = await res.json();
  const latestVersion = release.tag_name || '';
  return {
    updateAvailable: isNewerVersion(latestVersion, currentVersion),
    latestVersion,
    releaseUrl: release.html_url || '',
    assets: Array.isArray(release.assets) ? release.assets : []
  };
}
