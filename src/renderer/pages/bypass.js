import { isSupabaseConfigured, querySupabaseTable } from '../scripts/supabaseClient.js';

const BYPASS_TILES = [
  {
    id: 'bp-ubi-sample',
    label: 'UBISOFT',
    category: 'Ubisoft',
    accent: 'rgba(217, 119, 6, 0.28)',
    watermark: 'UBISOFT',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7a5 5 0 1 0 5 5c0-1.5-.8-2.5-2-2.5S13 10.5 13 12a1 1 0 1 1-2 0"/></svg>',
    notes: 'Verify game files match required build version and configure your Bypass Catalog URL in Settings → Download Sources.'
  },
  {
    id: 'bp-ea-sample',
    label: 'EA',
    category: 'EA',
    accent: 'rgba(239, 68, 68, 0.26)',
    watermark: 'EA',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="#ef4444"/><text x="12" y="16" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">EA</text></svg>',
    notes: 'Place required runtime files alongside the main game executable.'
  },
  {
    id: 'bp-rstar-sample',
    label: 'Rockstar',
    category: 'Rockstar Games',
    accent: 'rgba(245, 158, 11, 0.28)',
    watermark: 'ROCKSTAR',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none"><rect x="2" y="2" width="20" height="20" rx="5" fill="#f59e0b"/><text x="12" y="16" text-anchor="middle" font-size="12" font-weight="900" fill="#111">R★</text></svg>',
    notes: 'Block launcher auto-update in firewall if prompted.'
  },
  {
    id: 'bp-denuvo-sample',
    label: 'DENUVO',
    category: 'Denuvo',
    accent: 'rgba(226, 232, 240, 0.18)',
    watermark: 'DENUVO',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2 4 6v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V6l-8-4z"/></svg>',
    notes: 'Configure a Bypass Catalog JSON URL in Settings → Download Sources to list available entries.'
  },
  {
    id: 'bp-ps-sample',
    label: 'PlayStation',
    category: 'PlayStation',
    accent: 'rgba(59, 130, 246, 0.26)',
    watermark: 'PLAYSTATION',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 4v15l5-1.8M6 15.5c-2 .8-2.5 2.2-.5 2.8 2 .6 4.5-.2 6.5-1M14 14.5c2.2-.8 4.5-.5 5.5.4 1 .9-.2 2.1-2.5 2.6"/></svg>',
    notes: 'Disable overlay conflicts before launching.'
  },
  {
    id: 'bp-other-sample',
    label: 'Other',
    category: 'Other',
    accent: 'rgba(139, 92, 246, 0.26)',
    watermark: 'OTHER',
    svg: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="8" width="18" height="10" rx="5"/><path d="M8 11v4M6 13h4M15 12h.01M17 14h.01"/></svg>',
    notes: 'Custom or community-configured catalog entries.'
  }
];

let selectedBypassId = BYPASS_TILES[0].id;

function inferEntryCategory(entry) {
  const explicit = String(entry.category || entry.platform || entry.publisher || '').trim();
  if (explicit) return explicit;
  const hay = `${entry.title || entry.name || ''} ${entry.pageUrl || ''} ${entry.url || ''}`.toLowerCase();
  if (hay.includes('ubisoft')) return 'Ubisoft';
  if (hay.includes('electronic arts') || /\bea\b/.test(hay)) return 'EA';
  if (hay.includes('rockstar')) return 'Rockstar Games';
  if (hay.includes('denuvo')) return 'Denuvo';
  if (hay.includes('playstation') || hay.includes('ps4') || hay.includes('ps5')) return 'PlayStation';
  return 'Other';
}

function getEntriesForTile(tile, items) {
  const catLower = tile.category.toLowerCase();
  const matched = items.filter((entry) => {
    const ec = inferEntryCategory(entry).toLowerCase();
    return ec.includes(catLower) || (tile.id === 'bp-other-sample' && ec === 'other');
  });
  return matched;
}

export async function renderBypassPage(container, { navigate }) {
  await window.api.ejecutarAsync('bypass:coversRoot');
  let remoteItems = [];
  let catalogConfigured = false;
  let catalogError = '';

  try {
    const cfg = await window.api.ejecutarAsync('storage:load');
    const url = String(cfg?.bypassCatalogUrl || '').trim();
    const seen = new Set();
    const pushUnique = (items) => {
      for (const entry of items || []) {
        const key = `${String(entry.title || entry.name || '').toLowerCase()}::${inferEntryCategory(entry).toLowerCase()}`;
        if (key !== '::' && !seen.has(key)) {
          seen.add(key);
          remoteItems.push(entry);
        }
      }
    };

    if (url) {
      catalogConfigured = true;
      try {
        let remote;
        try {
          remote = await window.api.ejecutarAsync('fixes:fetchCatalog', { url });
        } catch (ipcErr) {
          const res = await fetch(url);
          if (!res.ok) throw new Error(ipcErr?.message || `HTTP ${res.status}`);
          remote = await res.json();
        }
        const items = Array.isArray(remote)
          ? remote
          : (remote?.downloads || remote?.games || remote?.items || []);
        if (Array.isArray(items)) pushUnique(items);
      } catch (err) {
        catalogError = err?.message || 'Failed to load Bypass Catalog URL';
      }
    }

    if (isSupabaseConfigured()) {
      catalogConfigured = true;
      for (const tableName of ['bypass_games', 'bypasses', 'bypass', 'games']) {
        try {
          const rows = await querySupabaseTable(tableName, { limit: 500 });
          if (Array.isArray(rows) && rows.length > 0) {
            pushUnique(rows);
            break;
          }
        } catch {
          // Try next candidate table name
        }
      }
    }
  } catch (err) {
    catalogError = err?.message || 'Failed to load Bypass catalog';
  }

  // If the currently selected category has 0 items, auto-select the first category that has items
  const currentTile = BYPASS_TILES.find((t) => t.id === selectedBypassId) || BYPASS_TILES[0];
  if (remoteItems.length > 0 && getEntriesForTile(currentTile, remoteItems).length === 0) {
    const firstWithItems = BYPASS_TILES.find((t) => getEntriesForTile(t, remoteItems).length > 0);
    if (firstWithItems) selectedBypassId = firstWithItems.id;
  }

  container.innerHTML = '';
  const stage = document.createElement('section');
  stage.className = 'bp-stage bp-stage-hub';

  const backdrop = document.createElement('div');
  backdrop.className = 'bp-backdrop';

  const topRow = document.createElement('div');
  topRow.className = 'bp-top-row';

  const watermark = document.createElement('div');
  watermark.className = 'bp-watermark';

  const tilesWrap = document.createElement('div');
  tilesWrap.className = 'bp-tiles';

  const gridWrap = document.createElement('div');
  gridWrap.className = 'bp-grid-wrap';

  function renderSelectedCategory() {
    const activeTile = BYPASS_TILES.find((t) => t.id === selectedBypassId) || BYPASS_TILES[0];
    backdrop.style.setProperty('--bp-accent', activeTile.accent);
    watermark.textContent = activeTile.watermark;

    for (const btn of tilesWrap.querySelectorAll('.bp-tile')) {
      btn.classList.toggle('active', btn.dataset.tileId === activeTile.id);
    }

    const list = getEntriesForTile(activeTile, remoteItems);

    gridWrap.innerHTML = '';
    if (catalogError) {
      const errBox = document.createElement('div');
      errBox.className = 'feedback-banner feedback-error';
      errBox.style.display = 'block';
      errBox.style.marginBottom = '14px';
      errBox.textContent = `Could not load Bypass Catalog URL (${catalogError}).`;
      gridWrap.appendChild(errBox);
    }
    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bp-empty-inline';
      empty.innerHTML = `
        <strong>${activeTile.category}</strong> — ${activeTile.notes}
        ${!catalogConfigured ? '<div class="game-meta" style="margin-top:6px;">Set a Bypass Catalog JSON URL in Settings → Download Sources to populate the poster grid.</div>' : ''}
      `;
      gridWrap.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'bp-poster-grid';

    for (const entry of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'bp-poster-card';

      const imgSrc = entry['header-image'] || entry.image || entry.cover_url || entry.poster;
      const safeGameId = String(entry.id || entry.appid || entry.title || entry.name || 'item').replace(/[^a-zA-Z0-9._-]/g, '_');
      if (imgSrc) {
        const img = document.createElement('img');
        img.className = 'poster-img';
        img.alt = entry.title || entry.name || 'Game';
        img.addEventListener('error', () => img.remove());
        window.api.ejecutarAsync('bypass:getGameCover', { gameId: safeGameId })
          .then((cachedPath) => {
            if (cachedPath) {
              img.src = `file:///${cachedPath.replace(/\\/g, '/')}`;
            } else {
              img.addEventListener('load', () => {
                window.api.ejecutarAsync('bypass:cacheGameCover', { gameId: safeGameId, url: imgSrc }).catch(() => {});
              }, { once: true });
              img.src = imgSrc;
            }
          })
          .catch(() => {
            img.src = imgSrc;
          });
        card.appendChild(img);
      }

      const scrim = document.createElement('div');
      scrim.className = 'poster-scrim';

      const label = document.createElement('div');
      label.className = 'bp-poster-label';
      label.textContent = entry.title || entry.name || 'Untitled';

      card.append(scrim, label);
      card.addEventListener('click', () => {
        navigate('bypass-detail', {
          item: {
            id: entry.id || activeTile.id,
            title: entry.title || entry.name || activeTile.category,
            category: activeTile.category,
            notes: entry.notes || activeTile.notes,
            catalogConfigured,
            entries: [entry]
          }
        });
      });
      grid.appendChild(card);
    }
    gridWrap.appendChild(grid);
  }

  for (const item of BYPASS_TILES) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'bp-tile';
    tile.dataset.tileId = item.id;
    tile.innerHTML = `<span class="bp-tile-icon">${item.svg}</span><span class="bp-tile-label">${item.label}</span>`;

    tile.addEventListener('click', () => {
      selectedBypassId = item.id;
      renderSelectedCategory();
    });
    tilesWrap.appendChild(tile);
  }

  topRow.append(watermark, tilesWrap);
  stage.append(backdrop, topRow, gridWrap);
  container.appendChild(stage);
  renderSelectedCategory();
}
