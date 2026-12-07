const IGDB_CREDENTIALS_KEY = 'igdb-personal-credentials';
let cachedToken = null;
let tokenExpiresAt = 0;

export function getIgdbCredentials() {
  try {
    const raw = localStorage.getItem(IGDB_CREDENTIALS_KEY);
    return raw ? JSON.parse(raw) : { clientId: '', clientSecret: '' };
  } catch {
    return { clientId: '', clientSecret: '' };
  }
}

export async function getIgdbAccessToken(fetchFn = fetch) {
  const { clientId, clientSecret } = getIgdbCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('IGDB credentials are not configured in Settings');
  }
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return { token: cachedToken, clientId };
  }

  const url = `https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(
    clientId
  )}&client_secret=${encodeURIComponent(clientSecret)}&grant_type=client_credentials`;

  const res = await fetchFn(url, { method: 'POST' });
  if (!res.ok) throw new Error(`Twitch OAuth failed: HTTP ${res.status}`);
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + Math.max(0, (data.expires_in || 3600) - 60) * 1000;
  return { token: cachedToken, clientId };
}

export async function searchIgdbGames(query, fetchFn = fetch) {
  const { token, clientId } = await getIgdbAccessToken(fetchFn);
  const res = await fetchFn('https://api.igdb.com/v4/games', {
    method: 'POST',
    headers: {
      'Client-ID': clientId,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'text/plain'
    },
    body: `search "${String(query).replace(/"/g, '')}"; fields name,cover.url,summary; limit 10;`
  });
  if (!res.ok) throw new Error(`IGDB query failed: HTTP ${res.status}`);
  return res.json();
}
