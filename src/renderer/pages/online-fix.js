const SAMPLE_FIX_CATALOG = [
  { id: 'sample-co-op', title: 'Sample Co-Op Fix Template', appid: '', image: '', url: '' }
];

let ofSearch = '';
let ofSort = 'recent';
let ofPage = 1;
const OF_PAGE_SIZE = 28;
let cachedCatalogUrl = '';
let cachedCatalogItems = null;
const imageDataCache = new Map();
const OF_CATALOG_STORAGE_KEY = 'of-catalog-cache-v1';

function readCatalogCache(url) {
  try {
    const raw = localStorage.getItem(OF_CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.url === url && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return parsed.items;
    }
  } catch {
    // Ignore corrupt cache
  }
  return null;
}

function writeCatalogCache(url, items) {
  try {
    localStorage.setItem(OF_CATALOG_STORAGE_KEY, JSON.stringify({
      url,
      savedAt: Date.now(),
      items: items.slice(0, 1500)
    }));
  } catch {
    // Ignore storage quota errors
  }
}

function openDefenderWarningModal(entry, onStatus) {
  const existing = document.getElementById('of-defender-modal');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'of-defender-modal';
  backdrop.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card of-defender-card';

  const head = document.createElement('div');
  head.className = 'of-defender-head';
  head.innerHTML = `
    <span class="of-defender-icon">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    </span>
    <h2 class="of-defender-title">WINDOWS DEFENDER WARNING</h2>
  `;

  const bodyText = document.createElement('p');
  bodyText.className = 'of-defender-body';
  bodyText.innerHTML = 'Before applying the Online Fix, it is <span class="of-defender-mandatory">mandatory</span> to mark the game folder as an exception in Windows Defender. Otherwise, the process will not work correctly and you may experience errors during installation.';

  const questionBox = document.createElement('div');
  questionBox.className = 'of-defender-question';
  questionBox.textContent = 'Have you applied the exception to the game folder?';

  const actions = document.createElement('div');
  actions.className = 'of-defender-actions';

  const noBtn = document.createElement('button');
  noBtn.type = 'button';
  noBtn.className = 'of-defender-no';
  noBtn.textContent = 'No';
  noBtn.addEventListener('click', () => backdrop.remove());

  const yesBtn = document.createElement('button');
  yesBtn.type = 'button';
  yesBtn.className = 'of-defender-yes';
  yesBtn.textContent = 'Yes';
  yesBtn.addEventListener('click', async () => {
    backdrop.remove();
    const destinationDir = await window.api.ejecutarAsync('dialog:openDirectory');
    if (!destinationDir) return;

    let targetUrl = entry?.url || (Array.isArray(entry?.uris) ? entry.uris[0] : '') || '';
    const unsubscribe = window.api.on('fix:download-progress', ({ stage, progress }) => {
      onStatus(`Applying ${entry?.title || 'fix'} (${stage}: ${progress}%)...`, 'success');
    });

    try {
      if (!targetUrl && entry?.pageUrl) {
        onStatus(`Resolving fix archive for ${entry?.title || 'game'}...`, 'info');
        const resolved = await window.api.ejecutarAsync('fixes:resolveFixPage', { pageUrl: entry.pageUrl });
        if (resolved?.uris?.length) {
          targetUrl = resolved.uris[0];
        }
      }

      if (!targetUrl && !entry?.appid) {
        openApplyFixModal(entry, {
          prefillDest: destinationDir,
          prefillNotice: 'No direct archive link found on the source page (login or manual mirror may be required). Paste the .zip/.rar/.7z URL or click Open Source Page.'
        });
        return;
      }

      onStatus(`Downloading & extracting fix into ${destinationDir}...`, 'info');
      await window.api.ejecutarAsync('fixes:apply', {
        url: targetUrl,
        appid: entry?.appid || undefined,
        password: null,
        destinationDir
      });
      onStatus(`Fix applied successfully to ${destinationDir}`, 'success');
    } catch (err) {
      onStatus(err?.message || 'Failed to apply fix', 'error');
    } finally {
      unsubscribe();
    }
  });

  actions.append(noBtn, yesBtn);
  modal.append(head, bodyText, questionBox, actions);
  backdrop.appendChild(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
  document.body.appendChild(backdrop);
}

function openApplyFixModal(entry = null, { prefillDest = '', prefillNotice = '' } = {}) {
  const existing = document.getElementById('of-apply-modal');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'of-apply-modal';
  backdrop.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = entry?.title ? `Apply Fix — ${entry.title}` : 'Apply Fix Archive';

  const form = document.createElement('form');
  form.className = 'settings-form';

  const gameSelect = document.createElement('select');
  gameSelect.className = 'settings-select';
  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = 'Optional: Pick an installed game from Library...';
  gameSelect.appendChild(defaultOpt);

  window.api.ejecutarAsync('biblioteca:listGames', { installedOnly: true })
    .then((installed) => {
      for (const g of installed || []) {
        if (!g.install_path) continue;
        const opt = document.createElement('option');
        opt.value = g.install_path;
        opt.textContent = `${g.titulo} (${g.install_path})`;
        gameSelect.appendChild(opt);
      }
    })
    .catch(() => {});

  const isCatalogEntry = Boolean(entry && (entry.title || entry.name));

  const urlInput = document.createElement('input');
  urlInput.type = 'url';
  urlInput.required = !isCatalogEntry;
  urlInput.className = 'settings-input';
  urlInput.placeholder = 'Fix archive URL (.zip/.rar/.7z)';
  urlInput.value = entry?.url || (Array.isArray(entry?.uris) ? entry.uris[0] : '') || '';

  const passwordInput = document.createElement('input');
  passwordInput.type = 'password';
  passwordInput.className = 'settings-input';
  passwordInput.placeholder = 'Archive password (optional, for 7z/RAR)';

  const advancedGroup = document.createElement('div');
  advancedGroup.className = 'settings-form';
  if (isCatalogEntry) {
    advancedGroup.classList.add('hidden');
  }
  advancedGroup.append(urlInput, passwordInput);

  let advancedToggle = null;
  if (isCatalogEntry) {
    advancedToggle = document.createElement('button');
    advancedToggle.type = 'button';
    advancedToggle.className = 'of-advanced-toggle';
    advancedToggle.textContent = 'Advanced: Archive URL / Password ▾';
    advancedToggle.addEventListener('click', () => {
      advancedGroup.classList.toggle('hidden');
    });
  }

  const destRow = document.createElement('div');
  destRow.className = 'settings-inline';
  const destInput = document.createElement('input');
  destInput.type = 'text';
  destInput.required = true;
  destInput.className = 'settings-input';
  destInput.placeholder = 'Target game installation folder...';
  if (prefillDest) destInput.value = prefillDest;
  const browseBtn = document.createElement('button');
  browseBtn.type = 'button';
  browseBtn.className = 'btn-secondary';
  browseBtn.textContent = 'Browse';
  browseBtn.addEventListener('click', async () => {
    const dir = await window.api.ejecutarAsync('dialog:openDirectory');
    if (dir) destInput.value = dir;
  });
  destRow.append(destInput, browseBtn);

  gameSelect.addEventListener('change', () => {
    if (gameSelect.value) destInput.value = gameSelect.value;
  });

  const feedback = document.createElement('div');
  feedback.className = prefillNotice ? 'feedback-banner feedback-error' : 'feedback-banner hidden';
  if (prefillNotice) {
    feedback.style.display = 'block';
    feedback.textContent = prefillNotice;
    advancedGroup.classList.remove('hidden');
  }

  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => backdrop.remove());

  const applyBtn = document.createElement('button');
  applyBtn.type = 'submit';
  applyBtn.className = 'btn-primary';
  applyBtn.textContent = 'Download & Apply Fix';

  actions.append(cancelBtn, applyBtn);
  if (entry?.pageUrl) {
    const openPageBtn = document.createElement('button');
    openPageBtn.type = 'button';
    openPageBtn.className = 'btn-secondary';
    openPageBtn.textContent = 'Open Source Page';
    openPageBtn.addEventListener('click', () => window.api.ejecutar('abrirLink', entry.pageUrl));
    actions.insertBefore(openPageBtn, applyBtn);
  }
  if (advancedToggle) {
    form.append(gameSelect, destRow, advancedToggle, advancedGroup, feedback, actions);
  } else {
    form.append(gameSelect, advancedGroup, destRow, feedback, actions);
  }

  const unsubscribe = window.api.on('fix:download-progress', ({ stage, progress }) => {
    feedback.textContent = `Fix ${stage}: ${progress}%`;
    feedback.className = 'feedback-banner feedback-success';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedback.classList.add('hidden');
    applyBtn.disabled = true;
    try {
      let targetUrl = urlInput.value.trim();
      if (!targetUrl && entry?.pageUrl) {
        feedback.textContent = 'Resolving fix download link...';
        feedback.className = 'feedback-banner';
        feedback.style.display = 'block';
        const resolved = await window.api.ejecutarAsync('fixes:resolveFixPage', { pageUrl: entry.pageUrl });
        if (resolved?.uris?.length) {
          targetUrl = resolved.uris[0];
          urlInput.value = targetUrl;
        }
      }
      if (!targetUrl && !entry?.appid) {
        advancedGroup.classList.remove('hidden');
        throw new Error('No direct archive link found on the source page. Paste the .zip/.rar/.7z URL above or click Open Source Page.');
      }

      await window.api.ejecutarAsync('fixes:apply', {
        url: targetUrl,
        appid: entry?.appid || undefined,
        password: passwordInput.value || null,
        destinationDir: destInput.value.trim()
      });
      feedback.textContent = `Fix applied successfully to ${destInput.value.trim()}`;
      feedback.className = 'feedback-banner feedback-success';
    } catch (err) {
      feedback.textContent = err?.message || 'Failed to apply fix';
      feedback.className = 'feedback-banner feedback-error';
    } finally {
      applyBtn.disabled = false;
      unsubscribe();
    }
  });

  modal.append(heading, form);
  backdrop.appendChild(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      unsubscribe();
      backdrop.remove();
    }
  });
  document.body.appendChild(backdrop);
}

export async function renderOnlineFixPage(container) {
  let catalog = SAMPLE_FIX_CATALOG;
  let catalogConfigured = false;
  let catalogError = '';

  // Render header + loading skeleton immediately so switching to Online-Fix has zero UI delay
  container.innerHTML = '';
  const shell = document.createElement('section');
  shell.className = 'of-shell';

  const header = document.createElement('div');
  header.className = 'of-header';

  const brandRow = document.createElement('div');
  brandRow.className = 'of-brand-row';

  const brandBadge = document.createElement('div');
  brandBadge.className = 'of-brand-badge';
  brandBadge.innerHTML = '<span class="of-brand-icon">⊞</span><span>ONLINEFIX</span>';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'of-search-wrap';
  const searchIcon = document.createElement('span');
  searchIcon.className = 'of-search-icon';
  searchIcon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'settings-input of-search';
  searchInput.placeholder = 'Search game...';
  searchInput.value = ofSearch;

  searchWrap.append(searchIcon, searchInput);
  brandRow.append(brandBadge, searchWrap);

  const controls = document.createElement('div');
  controls.className = 'of-controls';

  const sortGroup = document.createElement('div');
  sortGroup.className = 'of-sort-group';

  const recentBtn = document.createElement('button');
  recentBtn.type = 'button';
  recentBtn.className = `of-sort-btn${ofSort === 'recent' ? ' active' : ''}`;
  recentBtn.textContent = 'Recent';

  const azBtn = document.createElement('button');
  azBtn.type = 'button';
  azBtn.className = `of-sort-btn${ofSort === 'az' ? ' active' : ''}`;
  azBtn.textContent = 'A-Z';

  sortGroup.append(recentBtn, azBtn);

  const countLabel = document.createElement('span');
  countLabel.className = 'of-count';
  countLabel.textContent = 'Loading...';

  const customBtn = document.createElement('button');
  customBtn.type = 'button';
  customBtn.className = 'btn-secondary btn-sm';
  customBtn.textContent = '+ Custom Fix';
  customBtn.addEventListener('click', () => openApplyFixModal(null));

  controls.append(sortGroup, countLabel, customBtn);
  header.append(brandRow, controls);
  shell.appendChild(header);

  const noticeSlot = document.createElement('div');
  const statusBanner = document.createElement('div');
  statusBanner.className = 'feedback-banner hidden';
  const bodyEl = document.createElement('div');
  bodyEl.className = 'of-body';

  const loadingGrid = document.createElement('div');
  loadingGrid.className = 'of-grid';
  for (let i = 0; i < 12; i += 1) {
    const sk = document.createElement('div');
    sk.className = 'of-card is-loading';
    loadingGrid.appendChild(sk);
  }
  bodyEl.appendChild(loadingGrid);

  shell.append(noticeSlot, statusBanner, bodyEl);
  container.appendChild(shell);

  let pendingExtraUrls = [];
  let activeCatalogUrl = '';

  try {
    const cfg = await window.api.ejecutarAsync('storage:load');
    const catalogUrl = String(cfg?.onlineFixCatalogUrl || '').trim();
    activeCatalogUrl = catalogUrl;
    if (catalogUrl) {
      catalogConfigured = true;
      const diskCached = readCatalogCache(catalogUrl);
      if (catalogUrl === cachedCatalogUrl && Array.isArray(cachedCatalogItems) && cachedCatalogItems.length > 0) {
        catalog = cachedCatalogItems;
      } else if (diskCached) {
        catalog = diskCached;
        cachedCatalogUrl = catalogUrl;
        cachedCatalogItems = diskCached;
      } else {
        let remote;
        try {
          remote = await window.api.ejecutarAsync('fixes:fetchCatalog', { url: catalogUrl, firstPageOnly: true });
        } catch (ipcErr) {
          const res = await fetch(catalogUrl);
          if (!res.ok) throw new Error(ipcErr?.message || `HTTP ${res.status}`);
          remote = await res.json();
        }
        const items = Array.isArray(remote)
          ? remote
          : (remote?.downloads || remote?.games || remote?.fixes || remote?.items || []);
        if (Array.isArray(items)) {
          catalog = items;
          cachedCatalogUrl = catalogUrl;
          cachedCatalogItems = items;
          if (!Array.isArray(remote?.extraUrls) || remote.extraUrls.length === 0) {
            writeCatalogCache(catalogUrl, items);
          } else {
            pendingExtraUrls = remote.extraUrls;
          }
        }
      }
    }
  } catch (err) {
    if (catalogConfigured) {
      catalogError = err?.message || 'Failed to load catalog JSON';
    }
  }

  // Abort if user switched to another tab while catalog was loading
  if (container.dataset.activeView && container.dataset.activeView !== 'online-fix') {
    return;
  }

  noticeSlot.innerHTML = '';
  if (!catalogConfigured) {
    const notice = document.createElement('div');
    notice.className = 'feedback-banner';
    notice.style.display = 'block';
    notice.textContent = 'Set an OnlineFix Catalog URL (JSON or webpage) in Settings → Download Sources to populate the full grid, or click + Custom Fix to apply a local/URL archive.';
    noticeSlot.appendChild(notice);
  } else if (catalogError) {
    const errBanner = document.createElement('div');
    errBanner.className = 'feedback-banner feedback-error';
    errBanner.style.display = 'block';
    errBanner.textContent = `Could not load OnlineFix catalog (${catalogError}). Showing fallback sample.`;
    noticeSlot.appendChild(errBanner);
  }

  function showStatus(msg, kind = 'info') {
    statusBanner.textContent = msg;
    statusBanner.style.display = 'block';
    if (kind === 'error') {
      statusBanner.className = 'feedback-banner feedback-error';
    } else if (kind === 'success') {
      statusBanner.className = 'feedback-banner feedback-success';
    } else {
      statusBanner.className = 'feedback-banner';
    }
  }

  function renderCatalogBody() {
    const query = ofSearch.trim().toLowerCase();
    let filtered = catalog.filter((item) => {
      if (!query) return true;
      const name = String(item.title || item.name || '').toLowerCase();
      const appid = String(item.appid || '').toLowerCase();
      return name.includes(query) || appid.includes(query);
    });

    if (ofSort === 'az') {
      filtered = [...filtered].sort((a, b) =>
        String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''))
      );
    }

    countLabel.textContent = `${filtered.length} games`;
    bodyEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box empty-state';
      empty.innerHTML = '<h2>No matching fixes</h2><p>Adjust your search filter or configure a catalog URL in Settings → Download Sources.</p>';
      bodyEl.appendChild(empty);
      return;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / OF_PAGE_SIZE));
    if (ofPage > totalPages) ofPage = totalPages;
    const start = (ofPage - 1) * OF_PAGE_SIZE;
    const pageItems = filtered.slice(start, start + OF_PAGE_SIZE);

    const grid = document.createElement('div');
    grid.className = 'of-grid';

    for (const item of pageItems) {
      const card = document.createElement('article');
      card.className = 'of-card';

      const imgSrc = item['header-image'] || item.image || item.cover_url || item.bg_image;
      if (imgSrc) {
        card.classList.add('is-loading');
        const img = document.createElement('img');
        img.className = 'of-card-bg';
        img.alt = item.title || item.name || 'Game';
        img.decoding = 'async';
        let proxyTried = false;
        img.addEventListener('load', () => {
          card.classList.remove('is-loading');
          img.classList.add('loaded');
        });
        img.addEventListener('error', async () => {
          if (!proxyTried) {
            proxyTried = true;
            try {
              const dataUrl = imageDataCache.get(imgSrc) || await window.api.ejecutarAsync('fixes:fetchImage', { url: imgSrc });
              if (dataUrl) {
                imageDataCache.set(imgSrc, dataUrl);
                img.src = dataUrl;
                return;
              }
            } catch {
              // Ignore proxy error
            }
          }
          card.classList.remove('is-loading');
          img.remove();
        });
        img.src = imageDataCache.get(imgSrc) || imgSrc;
        if (img.complete && img.naturalWidth > 0) {
          card.classList.remove('is-loading');
          img.classList.add('loaded');
        }
        card.appendChild(img);
      }

      const overlay = document.createElement('div');
      overlay.className = 'of-card-overlay';

      const footer = document.createElement('div');
      footer.className = 'of-card-footer';

      const info = document.createElement('div');
      info.className = 'of-card-info';
      const titleEl = document.createElement('h3');
      titleEl.className = 'of-card-title';
      titleEl.textContent = item.title || item.name || 'Untitled';
      const subEl = document.createElement('div');
      subEl.className = 'of-card-sub';
      subEl.textContent = 'ONLINE FIX';
      info.append(titleEl, subEl);

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'of-apply-btn';
      applyBtn.textContent = 'Apply fix';
      applyBtn.addEventListener('click', () => openDefenderWarningModal(item, showStatus));

      footer.append(info, applyBtn);
      card.append(overlay, footer);
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);

    if (totalPages > 1) {
      const pag = document.createElement('div');
      pag.className = 'lt-pagination';
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'lt-page-btn';
      prevBtn.textContent = '<';
      prevBtn.disabled = ofPage <= 1;
      prevBtn.addEventListener('click', () => {
        ofPage -= 1;
        renderCatalogBody();
      });
      const pageLabel = document.createElement('span');
      pageLabel.textContent = `${ofPage} / ${totalPages}`;
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'lt-page-btn';
      nextBtn.textContent = '>';
      nextBtn.disabled = ofPage >= totalPages;
      nextBtn.addEventListener('click', () => {
        ofPage += 1;
        renderCatalogBody();
      });
      pag.append(prevBtn, pageLabel, nextBtn);
      bodyEl.appendChild(pag);
    }
  }

  searchInput.addEventListener('input', () => {
    ofSearch = searchInput.value;
    ofPage = 1;
    renderCatalogBody();
  });

  recentBtn.addEventListener('click', () => {
    ofSort = 'recent';
    ofPage = 1;
    recentBtn.classList.add('active');
    azBtn.classList.remove('active');
    renderCatalogBody();
  });

  azBtn.addEventListener('click', () => {
    ofSort = 'az';
    ofPage = 1;
    azBtn.classList.add('active');
    recentBtn.classList.remove('active');
    renderCatalogBody();
  });

  renderCatalogBody();

  if (pendingExtraUrls.length > 0 && activeCatalogUrl) {
    (async () => {
      const seen = new Set(catalog.map((d) => String(d.title || d.name || '').toLowerCase()));
      const BATCH_SIZE = 6;
      for (let i = 0; i < pendingExtraUrls.length; i += BATCH_SIZE) {
        if (container.dataset.activeView && container.dataset.activeView !== 'online-fix') return;
        const batch = pendingExtraUrls.slice(i, i + BATCH_SIZE);
        try {
          const res = await window.api.ejecutarAsync('fixes:fetchCatalogPages', { urls: batch });
          let added = false;
          for (const item of res?.downloads || []) {
            const key = String(item.title || item.name || '').toLowerCase();
            if (key && !seen.has(key)) {
              seen.add(key);
              catalog.push(item);
              added = true;
            }
          }
          if (added) {
            cachedCatalogItems = catalog;
            if (!document.body.contains(countLabel)) return;
            const prevTotalPages = Math.max(1, Math.ceil(catalog.length / OF_PAGE_SIZE));
            countLabel.textContent = `${catalog.length} games`;
            if (ofPage === 1 && !ofSearch.trim() && ofSort === 'recent') {
              // Update only pagination label if page 1 already has 28 items, or re-render if < 28
              if (bodyEl.querySelectorAll('.of-card').length < OF_PAGE_SIZE) {
                renderCatalogBody();
              } else {
                const pagSpan = bodyEl.querySelector('.lt-pagination span');
                const nextBtn = bodyEl.querySelector('.lt-pagination button:last-child');
                if (pagSpan) pagSpan.textContent = `${ofPage} / ${prevTotalPages}`;
                if (nextBtn) nextBtn.disabled = ofPage >= prevTotalPages;
              }
            } else {
              renderCatalogBody();
            }
          }
        } catch {
          // Ignore individual batch failure
        }
      }
      writeCatalogCache(activeCatalogUrl, catalog);
    })();
  }
}
