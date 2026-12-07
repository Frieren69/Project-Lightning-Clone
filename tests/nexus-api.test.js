const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchNexusJson } = require('../src/main/nexus-api');

test('fetchNexusJson retries on 429 and quota-limit responses and succeeds on fallback mirror', async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (calls.length === 1) {
      return { ok: false, status: 429, text: async () => 'Too many requests' };
    }
    if (calls.length === 2) {
      return { ok: true, status: 200, text: async () => 'Worker quota exceeded' };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ games: [1, 2, 3] }) };
  };

  const data = await fetchNexusJson('/catalog', {
    mirrors: ['https://m1.test/api', 'https://m2.test/api', 'https://m3.test/api'],
    fetchFn: fakeFetch
  });

  assert.deepEqual(data, { games: [1, 2, 3] });
  assert.equal(calls.length, 3);
  assert.equal(calls[2], 'https://m3.test/api/catalog');
});
