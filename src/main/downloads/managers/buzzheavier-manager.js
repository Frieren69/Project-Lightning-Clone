const path = require('path');

async function resolveBuzzheavier(rawUrl, { fetchFn = fetch } = {}) {
  const cleanUrl = rawUrl.replace(/\/+$/, '');
  const downloadEndpoint = cleanUrl.endsWith('/download') ? cleanUrl : `${cleanUrl}/download`;

  const res = await fetchFn(downloadEndpoint, {
    method: 'GET',
    redirect: 'manual',
    headers: { 'HX-Request': 'true', Referer: cleanUrl }
  });

  const hxRedirect = res.headers.get('hx-redirect') || res.headers.get('location');
  if (hxRedirect) {
    const absolute = new URL(hxRedirect, cleanUrl).toString();
    return {
      provider: 'buzzheavier',
      directUrl: absolute,
      headers: { Referer: cleanUrl },
      filename: path.basename(new URL(absolute).pathname) || 'buzzheavier.bin'
    };
  }

  throw new Error('Buzzheavier direct link requires browser cookie verification');
}

module.exports = { resolveBuzzheavier };
