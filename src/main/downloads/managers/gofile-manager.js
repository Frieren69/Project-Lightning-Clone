const path = require('path');

async function resolveGofile(rawUrl, { fetchFn = fetch } = {}) {
  const parsed = new URL(rawUrl);
  const match = parsed.pathname.match(/\/d\/([a-zA-Z0-9]+)/);
  if (!match) {
    return {
      provider: 'gofile',
      directUrl: rawUrl,
      headers: {},
      filename: path.basename(parsed.pathname) || 'download.bin'
    };
  }

  const contentId = match[1];
  const accRes = await fetchFn('https://api.gofile.io/accounts', { method: 'POST' });
  if (!accRes.ok) throw new Error(`Gofile account request failed: HTTP ${accRes.status}`);
  const accJson = await accRes.json();
  const token = accJson?.data?.token;
  if (!token) throw new Error('Gofile account token missing');

  const contentRes = await fetchFn(`https://api.gofile.io/contents/${contentId}?wt=4fd6sg89d7s6`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!contentRes.ok) throw new Error(`Gofile content request failed: HTTP ${contentRes.status}`);
  const contentJson = await contentRes.json();
  const children = contentJson?.data?.children || {};
  const firstFile = Object.values(children).find((c) => c && c.link);
  if (!firstFile) throw new Error('No downloadable files found in Gofile folder');

  return {
    provider: 'gofile',
    directUrl: firstFile.link,
    headers: { Cookie: `accountToken=${token}` },
    filename: firstFile.name || `${contentId}.bin`
  };
}

module.exports = { resolveGofile };
