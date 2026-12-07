const path = require('path');

async function resolveCatbox(rawUrl) {
  const parsed = new URL(rawUrl);
  return {
    provider: 'catbox',
    directUrl: rawUrl,
    headers: {},
    filename: path.basename(parsed.pathname) || 'catbox-file.bin'
  };
}

module.exports = { resolveCatbox };
