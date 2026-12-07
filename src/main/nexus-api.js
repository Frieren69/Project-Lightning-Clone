const NEXUS_MIRRORS = [
  'https://nexus-images.pages.dev/api',
  'https://nexus-images-2.pages.dev/api',
  'https://nexus-worker-mirror.pages.dev/api'
];

const RETRY_STATUS_CODES = new Set([402, 403, 404, 405, 408, 425, 429]);

function isRetryableStatus(status) {
  return RETRY_STATUS_CODES.has(status) || status >= 500;
}

function looksLikeQuotaLimit(text = '') {
  const lower = text.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('exceeded')
  );
}

async function fetchNexusApi(endpoint, { mirrors = NEXUS_MIRRORS, fetchFn = fetch, ...fetchOptions } = {}) {
  const cleanEndpoint = String(endpoint || '').replace(/^\/+/, '');
  let lastError = null;

  for (const base of mirrors) {
    const url = `${base.replace(/\/+$/, '')}/${cleanEndpoint}`;
    try {
      const response = await fetchFn(url, fetchOptions);
      if (!response.ok) {
        if (isRetryableStatus(response.status)) {
          lastError = new Error(`Mirror ${base} returned HTTP ${response.status}`);
          continue;
        }
        throw new Error(`HTTP ${response.status} from ${url}`);
      }

      const bodyText = await response.text();
      if (looksLikeQuotaLimit(bodyText)) {
        lastError = new Error(`Mirror ${base} quota limit reached`);
        continue;
      }

      return { url, bodyText, status: response.status };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All Nexus mirrors failed');
}

async function fetchNexusJson(endpoint, options = {}) {
  const { bodyText } = await fetchNexusApi(endpoint, options);
  return JSON.parse(bodyText);
}

module.exports = {
  NEXUS_MIRRORS,
  fetchNexusApi,
  fetchNexusJson,
  isRetryableStatus,
  looksLikeQuotaLimit
};
