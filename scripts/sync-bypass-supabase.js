#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    }
  }
  return args;
}

async function loadItems({ filePath, url }) {
  let rawJson;
  if (filePath) {
    const resolved = path.resolve(filePath);
    rawJson = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } else if (url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch source JSON: HTTP ${res.status}`);
    rawJson = await res.json();
  } else {
    throw new Error('Provide either --file <path.json> or --url <https://...>');
  }

  const list = Array.isArray(rawJson)
    ? rawJson
    : (rawJson?.items || rawJson?.downloads || rawJson?.games || []);
  if (!Array.isArray(list)) {
    throw new Error('Source JSON must be an array or an object with items/downloads/games');
  }

  return list
    .filter((entry) => entry && (entry.title || entry.name))
    .map((entry) => ({
      title: String(entry.title || entry.name).trim(),
      category: String(entry.category || entry.platform || entry.publisher || 'Other').trim(),
      image: String(entry.image || entry['header-image'] || entry.cover_url || entry.poster || '').trim() || null,
      url: String(entry.url || (Array.isArray(entry.uris) ? entry.uris[0] : '') || '').trim() || null,
      notes: String(entry.notes || entry.description || '').trim() || null
    }));
}

async function syncToSupabase({ supabaseUrl, supabaseKey, table = 'bypass_games', rows }) {
  const baseUrl = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!baseUrl || !supabaseKey) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY (service_role or anon with insert policy) are required');
  }
  if (rows.length === 0) {
    return { inserted: 0 };
  }

  const endpoint = `${baseUrl}/rest/v1/${encodeURIComponent(table)}`;
  const BATCH_SIZE = 100;
  let inserted = 0;

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(batch)
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Supabase insert failed (HTTP ${res.status}): ${detail}`);
    }
    inserted += batch.length;
  }

  return { inserted };
}

async function main() {
  const args = parseArgs(process.argv);
  const supabaseUrl = args['supabase-url'] || process.env.SUPABASE_URL;
  const supabaseKey = args['supabase-key'] || process.env.SUPABASE_KEY;
  const table = args.table || 'bypass_games';

  const rows = await loadItems({ filePath: args.file, url: args.url });
  const result = await syncToSupabase({ supabaseUrl, supabaseKey, table, rows });
  console.log(`Synced ${result.inserted} rows into ${table}.`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = {
  loadItems,
  syncToSupabase
};
