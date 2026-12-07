const SUPABASE_STORAGE_KEY = 'supabase-credentials';

export function getSupabaseConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(SUPABASE_STORAGE_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw);
    return {
      url: String(parsed.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(parsed.anonKey || '').trim()
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function isSupabaseConfigured(storage = globalThis.localStorage) {
  const { url, anonKey } = getSupabaseConfig(storage);
  return Boolean(url && anonKey);
}

export async function querySupabaseTable(table, { select = '*', limit = 50, fetchFn = fetch, storage = globalThis.localStorage } = {}) {
  const { url, anonKey } = getSupabaseConfig(storage);
  if (!url || !anonKey) {
    throw new Error('Supabase URL and anon key are not configured in Settings');
  }
  const endpoint = `${url}/rest/v1/${encodeURIComponent(table)}?select=${encodeURIComponent(select)}&limit=${Number(limit) || 50}`;
  const res = await fetchFn(endpoint, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json'
    }
  });
  if (!res.ok) {
    throw new Error(`Supabase query failed: HTTP ${res.status}`);
  }
  return res.json();
}
