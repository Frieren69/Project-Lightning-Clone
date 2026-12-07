const STEAM_META_CACHE_KEY = 'lightningtools-steam-meta-cache';
let ltSort = 'recent';
let ltSearch = '';
let ltClockTimer = null;

function readMetaCache() {
  try {
    return JSON.parse(localStorage.getItem(STEAM_META_CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeMetaCache(cache) {
  try {
    localStorage.setItem(STEAM_META_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchSteamMeta(appId) {
  const cache = readMetaCache();
  if (cache[appId]?.name && cache[appId]?.headerImage !== undefined) {
    return cache[appId];
  }
  try {
    const ipcMeta = await window.api.ejecutarAsync('lightningtools:fetchAppMeta', { appId });
    if (ipcMeta?.name) {
      cache[appId] = ipcMeta;
      writeMetaCache(cache);
      return ipcMeta;
    }
  } catch {
    // Fall back to direct renderer fetch
  }
  try {
    const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}`);
    if (!res.ok) return { name: `AppID ${appId}`, headerImage: '' };
    const data = await res.json();
    const d = data?.[appId]?.data;
    if (d?.name) {
      const meta = {
        name: d.name,
        headerImage: d.header_image || '',
        portraitImage: d.header_image ? d.header_image.replace(/\/header[^/]*(\?.*)?$/i, '/library_600x900.jpg$1') : '',
        capsuleImage: d.capsule_image || ''
      };
      cache[appId] = meta;
      writeMetaCache(cache);
      return meta;
    }
  } catch {
    // Ignore offline errors
  }
  return { name: `AppID ${appId}`, headerImage: '' };
}

export async function renderLightningToolsPage(container) {
  if (ltClockTimer) {
    clearInterval(ltClockTimer);
    ltClockTimer = null;
  }

  const config = (await window.api.ejecutarAsync('storage:load')) || {};
  const steamPath = config.steamPath || '';
  const installed = steamPath
    ? await window.api.ejecutarAsync('lightningtools:listInstalled', { steamPath })
    : [];

  container.innerHTML = '';

  const topGrid = document.createElement('div');
  topGrid.className = 'lt-top-grid';

  // Left Column: IMPORT
  const leftCol = document.createElement('div');
  leftCol.className = 'lt-col';
  const importHeader = document.createElement('div');
  importHeader.style.cssText = 'font-size:11px;color:#9ca3af;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:10px;';
  importHeader.textContent = 'IMPORT';

  const dropzone = document.createElement('div');
  dropzone.className = 'lt-dropzone';
  dropzone.innerHTML = `
    <div style="font-size:20px;color:#9ca3af;">↑</div>
    <div style="font-size:13px;font-weight:600;">Drag files here</div>
    <div style="font-size:11px;color:#6b7280;">.lua · .zip · .manifest</div>
  `;
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (!steamPath) return;
    const paths = Array.from(e.dataTransfer?.files || []).map((f) => f.path).filter(Boolean);
    if (paths.length > 0) {
      await window.api.ejecutarAsync('lightningtools:importFiles', { steamPath, filePaths: paths });
      await renderLightningToolsPage(container);
    }
  });

  const browseImportBtn = document.createElement('button');
  browseImportBtn.type = 'button';
  browseImportBtn.className = 'btn-secondary btn-sm';
  browseImportBtn.textContent = 'Browse';
  browseImportBtn.addEventListener('click', async () => {
    const file = await window.api.ejecutarAsync('dialog:openFile', {
      filters: [{ name: 'Plugin Files', extensions: ['lua', 'zip', 'manifest'] }]
    });
    if (file && steamPath) {
      await window.api.ejecutarAsync('lightningtools:importFiles', { steamPath, filePaths: [file] });
      await renderLightningToolsPage(container);
    }
  });
  dropzone.appendChild(browseImportBtn);
  leftCol.append(importHeader, dropzone);

  // Center Column: Live Digital Clock
  const clockPanel = document.createElement('div');
  clockPanel.className = 'lt-col lt-clock-panel';
  const clockTime = document.createElement('div');
  clockTime.className = 'lt-clock-time';
  const clockSec = document.createElement('div');
  clockSec.className = 'lt-clock-sec';
  const clockDate = document.createElement('div');
  clockDate.className = 'lt-clock-date';

  const updateClock = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    clockTime.textContent = `${hh}:${mm}`;
    clockSec.textContent = ss;
    clockDate.textContent = now.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
  };
  updateClock();
  ltClockTimer = setInterval(() => {
    if (!document.body.contains(clockPanel)) {
      clearInterval(ltClockTimer);
      ltClockTimer = null;
      return;
    }
    updateClock();
  }, 1000);
  clockPanel.append(clockTime, clockSec, clockDate);

  // Right Column: APP ID OF STEAM
  const rightCol = document.createElement('div');
  rightCol.className = 'lt-col settings-form';
  rightCol.style.gap = '10px';

  const appIdLabel = document.createElement('div');
  appIdLabel.style.cssText = 'font-size:11px;color:#9ca3af;letter-spacing:0.08em;text-transform:uppercase;';
  appIdLabel.textContent = 'APP ID OF STEAM';

  const appIdInput = document.createElement('input');
  appIdInput.type = 'text';
  appIdInput.className = 'settings-input';
  appIdInput.placeholder = 'p.ej. 1245620';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'lt-purple-btn';
  addBtn.textContent = '+ Add';

  const helperText = document.createElement('div');
  helperText.style.cssText = 'font-size:11px;color:#6b7280;text-align:center;';
  helperText.textContent = 'Enter the Steam App ID to add a game to your library.';

  const subActions = document.createElement('div');
  subActions.className = 'settings-grid-2';

  const restartSteamBtn = document.createElement('button');
  restartSteamBtn.type = 'button';
  restartSteamBtn.className = 'btn-secondary btn-sm';
  restartSteamBtn.innerHTML = '⟳ Restart Steam';

  const steamDbBtn = document.createElement('button');
  steamDbBtn.type = 'button';
  steamDbBtn.className = 'btn-secondary btn-sm';
  steamDbBtn.textContent = 'SteamDB';
  steamDbBtn.addEventListener('click', () => window.api.ejecutar('abrirLink', 'https://steamdb.info/'));

  subActions.append(restartSteamBtn, steamDbBtn);

  const feedback = document.createElement('div');
  feedback.className = 'feedback-banner hidden';

  restartSteamBtn.addEventListener('click', async () => {
    feedback.classList.add('hidden');
    try {
      let targetSteam = steamPath;
      if (!targetSteam) {
        const dir = await window.api.ejecutarAsync('dialog:openDirectory');
        if (!dir) return;
        await window.api.ejecutarAsync('lightningtools:verifySteamPath', { steamPath: dir });
        await window.api.ejecutarAsync('storage:save', { key: 'steamPath', value: dir });
        targetSteam = dir;
      }
      restartSteamBtn.disabled = true;
      await window.api.ejecutarAsync('lightningtools:restartSteam', { steamPath: targetSteam });
      feedback.textContent = 'Steam restarted.';
      feedback.className = 'feedback-banner feedback-success';
    } catch (err) {
      feedback.textContent = err?.message || 'Failed to restart Steam';
      feedback.className = 'feedback-banner feedback-error';
    } finally {
      restartSteamBtn.disabled = false;
    }
  });

  addBtn.addEventListener('click', async () => {
    feedback.classList.add('hidden');
    try {
      if (!steamPath) throw new Error('Set your Steam folder first.');
      const res = await window.api.ejecutarAsync('lightningtools:addAppId', {
        steamPath,
        appId: appIdInput.value.trim()
      });
      feedback.textContent = `Added AppID ${res.appId}`;
      feedback.className = 'feedback-banner feedback-success';
      await renderLightningToolsPage(container);
    } catch (err) {
      feedback.textContent = err?.message || 'Failed to add AppID';
      feedback.className = 'feedback-banner feedback-error';
    }
  });

  rightCol.append(appIdLabel, appIdInput, addBtn, helperText, subActions, feedback);
  topGrid.append(leftCol, clockPanel, rightCol);
  container.appendChild(topGrid);

  // Bottom bar: count + Recent/A-Z | Reload covers + Search
  const bottomBar = document.createElement('div');
  bottomBar.className = 'of-header';
  bottomBar.style.marginBottom = '16px';

  const leftFilters = document.createElement('div');
  leftFilters.className = 'of-controls';

  const countSpan = document.createElement('span');
  countSpan.className = 'of-count';
  countSpan.textContent = `${installed.length} games`;

  const sortGroup = document.createElement('div');
  sortGroup.className = 'of-sort-group';
  const recBtn = document.createElement('button');
  recBtn.type = 'button';
  recBtn.className = `of-sort-btn${ltSort === 'recent' ? ' active' : ''}`;
  recBtn.textContent = 'Recent';

  const azBtn = document.createElement('button');
  azBtn.type = 'button';
  azBtn.className = `of-sort-btn${ltSort === 'az' ? ' active' : ''}`;
  azBtn.textContent = 'A-Z';
  sortGroup.append(recBtn, azBtn);
  leftFilters.append(countSpan, sortGroup);

  const rightFilters = document.createElement('div');
  rightFilters.className = 'of-controls';

  const reloadCoversBtn = document.createElement('button');
  reloadCoversBtn.type = 'button';
  reloadCoversBtn.className = 'btn-secondary btn-sm';
  reloadCoversBtn.textContent = 'Reload covers';
  reloadCoversBtn.addEventListener('click', () => {
    localStorage.removeItem(STEAM_META_CACHE_KEY);
    renderLightningToolsPage(container);
  });

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'settings-input of-search';
  searchInput.placeholder = 'Search game...';
  searchInput.value = ltSearch;

  rightFilters.append(reloadCoversBtn, searchInput);
  bottomBar.append(leftFilters, rightFilters);
  container.appendChild(bottomBar);

  const posterRow = document.createElement('div');
  posterRow.className = 'poster-row';

  const pag = document.createElement('div');
  pag.className = 'lt-pagination';
  pag.innerHTML = '<button type="button" class="lt-page-btn" disabled>&lt;</button><span>1 / 1</span><button type="button" class="lt-page-btn" disabled>&gt;</button>';

  function renderPosterGrid() {
    const metaCache = readMetaCache();
    const q = ltSearch.trim().toLowerCase();
    let items = installed.filter((id) => {
      if (!q) return true;
      const name = String(metaCache[id]?.name || '').toLowerCase();
      return id.includes(q) || name.includes(q);
    });
    if (ltSort === 'az') {
      items = [...items].sort((a, b) =>
        String(metaCache[a]?.name || a).localeCompare(String(metaCache[b]?.name || b))
      );
    }
    countSpan.textContent = `${items.length} games`;
    posterRow.innerHTML = '';

    for (const id of items) {
      const card = document.createElement('div');
      card.className = 'poster-card';

      const cached = metaCache[id];
      const candidates = [
        cached?.portraitImage,
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`,
        `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`,
        cached?.headerImage,
        `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`
      ].filter(Boolean);

      let candidateIdx = 0;
      const img = document.createElement('img');
      img.className = 'poster-img';
      img.alt = cached?.name || `AppID ${id}`;
      img.src = candidates[0];
      img.addEventListener('error', () => {
        candidateIdx += 1;
        if (candidateIdx < candidates.length) {
          img.src = candidates[candidateIdx];
        } else {
          img.style.display = 'none';
        }
      });

      const scrim = document.createElement('div');
      scrim.className = 'poster-scrim';

      const label = document.createElement('div');
      label.className = 'poster-label';
      label.textContent = cached?.name || `AppID ${id}`;

      fetchSteamMeta(id).then((meta) => {
        if (!document.body.contains(label)) return;
        if (meta?.name) label.textContent = meta.name;
        const bestImg = meta?.portraitImage || meta?.headerImage;
        if (bestImg && !candidates.includes(bestImg)) {
          candidates.push(bestImg);
          if (img.style.display === 'none' || (!img.complete && candidateIdx >= candidates.length - 1)) {
            img.style.display = '';
            img.src = bestImg;
          }
        }
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'poster-remove-btn';
      rmBtn.title = 'Remove';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await window.api.ejecutarAsync('lightningtools:removeAppId', { steamPath, appId: id });
        await renderLightningToolsPage(container);
      });

      card.append(img, scrim, label, rmBtn);
      posterRow.appendChild(card);
    }
  }

  recBtn.addEventListener('click', () => {
    ltSort = 'recent';
    recBtn.classList.add('active');
    azBtn.classList.remove('active');
    renderPosterGrid();
  });

  azBtn.addEventListener('click', () => {
    ltSort = 'az';
    azBtn.classList.add('active');
    recBtn.classList.remove('active');
    renderPosterGrid();
  });

  searchInput.addEventListener('input', () => {
    ltSearch = searchInput.value;
    renderPosterGrid();
  });

  renderPosterGrid();
  container.append(posterRow, pag);
}
