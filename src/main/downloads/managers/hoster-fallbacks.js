const path = require('path');

function extractFilenameFromDisposition(disposition) {
  if (!disposition) return '';
  const utf8Match = String(disposition).match(/filename\*\s*=\s*(?:UTF-8'')?([^;\s]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/^"(.*)"$/, '$1'));
    } catch {
      return utf8Match[1].replace(/^"(.*)"$/, '$1');
    }
  }
  const plainMatch = String(disposition).match(/filename\s*=\s*"?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || '';
}

async function resolveWithProbe(provider, rawUrl, fetchFn = fetch) {
  const parsed = new URL(rawUrl);
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Referer: parsed.origin
  };

  let directUrl = rawUrl;
  let filename = path.basename(parsed.pathname) || `${provider}-download.bin`;

  try {
    const res = await fetchFn(rawUrl, { method: 'HEAD', headers, redirect: 'follow' });
    if (res?.url) {
      directUrl = res.url;
    }
    const disp = res?.headers?.get?.('content-disposition');
    const fromDisp = extractFilenameFromDisposition(disp);
    if (fromDisp) {
      filename = fromDisp;
    } else if (res?.url) {
      const resolvedPathName = path.basename(new URL(res.url).pathname);
      if (resolvedPathName) filename = resolvedPathName;
    }
  } catch {
    // Fall back to direct URL if HEAD probe is blocked or offline
  }

  return {
    provider,
    directUrl,
    headers: { Referer: parsed.origin },
    filename
  };
}

function extractRootzShortId(rawUrl) {
  try {
    const parts = new URL(String(rawUrl || '').trim()).pathname.split('/').filter(Boolean);
    return parts.length >= 2 && parts[0] === 'd' ? parts[1] : '';
  } catch {
    return '';
  }
}

async function resolveRootz(rawUrl, fetchFn = fetch) {
  const shortId = extractRootzShortId(rawUrl);
  if (shortId) {
    try {
      const apiRes = await fetchFn(`https://rootz.so/api/files/download-by-short/${encodeURIComponent(shortId)}`, {
        headers: { Accept: 'application/json', Referer: 'https://rootz.so' }
      });
      if (apiRes?.ok) {
        const json = await apiRes.json();
        if (json?.success && json?.data?.url) {
          return {
            provider: 'rootz',
            directUrl: String(json.data.url).trim(),
            headers: { Referer: 'https://rootz.so' },
            filename: String(json.data.fileName || '').trim() || `${shortId}.bin`
          };
        }
      }
    } catch {
      // Fall back to HEAD probe below
    }
  }
  return resolveWithProbe('rootz', rawUrl, fetchFn);
}

module.exports = {
  extractFilenameFromDisposition,
  extractRootzShortId,
  resolveWithProbe,
  resolveRootz,
  resolveMegadb: (url, fetchFn) => resolveWithProbe('megadb', url, fetchFn),
  resolveAnkergames: (url, fetchFn) => resolveWithProbe('ankergames', url, fetchFn)
};
