const IGDB_STORAGE_KEY = 'igdb-personal-credentials';
let activeSettingsTab = 'general';

export async function renderAjustesPage(container, { t, i18nState, onLanguageChanged }) {
  const config = (await window.api.ejecutarAsync('storage:load')) || {};
  const languages = i18nState?.availableLanguages || ['en', 'es', 'fr', 'de', 'pt', 'ru', 'ar'];

  let igdb = { clientId: '', clientSecret: '' };
  try {
    const raw = localStorage.getItem(IGDB_STORAGE_KEY);
    if (raw) igdb = { ...igdb, ...JSON.parse(raw) };
  } catch {
    // Ignore malformed JSON
  }

  let supa = { url: '', anonKey: '' };
  try {
    const rawSupa = localStorage.getItem('supabase-credentials');
    if (rawSupa) supa = { ...supa, ...JSON.parse(rawSupa) };
  } catch {
    // Ignore malformed JSON
  }

  container.innerHTML = '';
  const layout = document.createElement('div');
  layout.className = 'set-layout';

  // Left Sidebar (matching screenshot)
  const sidebar = document.createElement('aside');
  sidebar.className = 'set-sidebar';

  const sideTitle = document.createElement('div');
  sideTitle.style.cssText = 'font-size:14px;font-weight:700;padding:4px 10px 8px;';
  sideTitle.textContent = '⚙  Settings';
  sidebar.appendChild(sideTitle);

  const navGroups = [
    { label: 'SYSTEM', items: [{ id: 'general', label: '☀  General' }] },
    { label: 'INTEGRATIONS', items: [{ id: 'igdb', label: '✕  Nexus (IGDB)' }] },
    { label: 'LIBRARY', items: [{ id: 'library', label: '▥  Library' }] },
    { label: 'SOURCES', items: [{ id: 'sources', label: '↓  Download Sources' }] },
    { label: 'TOOLS', items: [{ id: 'tools', label: '⚡  LightningTools' }] }
  ];

  for (const grp of navGroups) {
    const gLabel = document.createElement('div');
    gLabel.className = 'set-group-label';
    gLabel.textContent = grp.label;
    sidebar.appendChild(gLabel);

    for (const item of grp.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `set-nav-item${activeSettingsTab === item.id ? ' active' : ''}`;
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        activeSettingsTab = item.id;
        renderAjustesPage(container, { t, i18nState, onLanguageChanged });
      });
      sidebar.appendChild(btn);
    }
  }

  // Right Content Area
  const content = document.createElement('section');
  const h1 = document.createElement('h1');
  h1.className = 'page-title';
  h1.style.marginBottom = '6px';

  const sub = document.createElement('p');
  sub.className = 'page-description';

  if (activeSettingsTab === 'general') {
    h1.textContent = 'General';
    sub.textContent = 'Manage essential visual and language preferences.';
    content.append(h1, sub);

    const langCard = document.createElement('div');
    langCard.className = 'set-card-item';
    const langRow = document.createElement('div');
    langRow.className = 'settings-inline';
    langRow.style.justifyContent = 'space-between';
    langRow.innerHTML = '<div><strong>Interface language</strong><p class="game-meta">Change the language of menus, notifications, and main options.</p></div>';
    const langSelect = document.createElement('select');
    langSelect.className = 'settings-select';
    for (const code of languages) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = code.toUpperCase();
      if (code === (config.language || i18nState?.language || 'en')) opt.selected = true;
      langSelect.appendChild(opt);
    }
    langSelect.addEventListener('change', async () => {
      if (onLanguageChanged) await onLanguageChanged(langSelect.value);
    });
    langRow.appendChild(langSelect);
    langCard.appendChild(langRow);

    const trayCard = document.createElement('div');
    trayCard.className = 'set-card-item';
    const trayLabel = document.createElement('label');
    trayLabel.className = 'settings-checkbox';
    const trayCb = document.createElement('input');
    trayCb.type = 'checkbox';
    trayCb.checked = config.minimizeToTray ?? true;
    trayCb.addEventListener('change', () => window.api.ejecutarAsync('storage:save', { key: 'minimizeToTray', value: trayCb.checked }));
    trayLabel.append(trayCb, document.createTextNode(t('settings.minimizeToTray', 'Minimize to system tray on close (Windows)')));
    trayCard.appendChild(trayLabel);

    const updCard = document.createElement('div');
    updCard.className = 'set-card-item';
    const updLabel = document.createElement('label');
    updLabel.className = 'settings-checkbox';
    const updCb = document.createElement('input');
    updCb.type = 'checkbox';
    updCb.checked = config.autoCheckUpdates ?? true;
    updCb.addEventListener('change', () => window.api.ejecutarAsync('storage:save', { key: 'autoCheckUpdates', value: updCb.checked }));
    updLabel.append(updCb, document.createTextNode(t('settings.autoCheckUpdates', 'Automatically check for updates')));
    updCard.appendChild(updLabel);

    content.append(langCard, trayCard, updCard);
  } else if (activeSettingsTab === 'igdb') {
    h1.textContent = 'Nexus (IGDB)';
    sub.textContent = 'Configure Twitch / IGDB API credentials for game metadata search.';
    content.append(h1, sub);

    const igdbCard = document.createElement('div');
    igdbCard.className = 'set-card-item';
    const grid = document.createElement('div');
    grid.className = 'settings-grid-2';
    const idInput = document.createElement('input');
    idInput.className = 'settings-input';
    idInput.placeholder = 'Client ID';
    idInput.value = igdb.clientId;
    const secretInput = document.createElement('input');
    secretInput.className = 'settings-input';
    secretInput.type = 'password';
    secretInput.placeholder = 'Client Secret';
    secretInput.value = igdb.clientSecret;
    grid.append(idInput, secretInput);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary';
    saveBtn.style.marginTop = '12px';
    saveBtn.textContent = 'Save IGDB Credentials';
    saveBtn.addEventListener('click', () => {
      localStorage.setItem(IGDB_STORAGE_KEY, JSON.stringify({ clientId: idInput.value.trim(), clientSecret: secretInput.value.trim() }));
      saveBtn.textContent = 'Saved ✓';
      setTimeout(() => (saveBtn.textContent = 'Save IGDB Credentials'), 1500);
    });
    igdbCard.append(grid, saveBtn);
    content.appendChild(igdbCard);
  } else if (activeSettingsTab === 'library' || activeSettingsTab === 'tools') {
    h1.textContent = activeSettingsTab === 'library' ? 'Library' : 'LightningTools';
    sub.textContent = 'Configure default download directory and Steam path.';
    content.append(h1, sub);

    const pathCard = document.createElement('div');
    pathCard.className = 'set-card-item';
    const row = document.createElement('div');
    row.className = 'settings-inline';
    const pathInput = document.createElement('input');
    pathInput.className = 'settings-input';
    pathInput.readOnly = true;
    pathInput.value = activeSettingsTab === 'library' ? (config.downloadPath || '') : (config.steamPath || '');
    pathInput.placeholder = activeSettingsTab === 'library' ? 'Select default download folder...' : 'Select Steam folder...';
    const browseBtn = document.createElement('button');
    browseBtn.type = 'button';
    browseBtn.className = 'btn-secondary';
    browseBtn.textContent = 'Browse';
    browseBtn.addEventListener('click', async () => {
      const dir = await window.api.ejecutarAsync('dialog:openDirectory');
      if (dir) {
        pathInput.value = dir;
        await window.api.ejecutarAsync('storage:save', {
          key: activeSettingsTab === 'library' ? 'downloadPath' : 'steamPath',
          value: dir
        });
      }
    });
    row.append(pathInput, browseBtn);
    pathCard.appendChild(row);
    content.appendChild(pathCard);
  } else {
    h1.textContent = 'Download Sources & Catalogs';
    sub.textContent = 'Configure optional Supabase and remote catalog JSON URLs.';
    content.append(h1, sub);

    const srcCard = document.createElement('div');
    srcCard.className = 'set-card-item settings-form';
    const supaUrlInput = document.createElement('input');
    supaUrlInput.className = 'settings-input';
    supaUrlInput.placeholder = 'Supabase Project URL (https://...)';
    supaUrlInput.value = supa.url || '';
    const supaKeyInput = document.createElement('input');
    supaKeyInput.className = 'settings-input';
    supaKeyInput.type = 'password';
    supaKeyInput.placeholder = 'Supabase Anon Key';
    supaKeyInput.value = supa.anonKey || '';
    const bypassUrlInput = document.createElement('input');
    bypassUrlInput.className = 'settings-input';
    bypassUrlInput.placeholder = 'Optional Bypass Catalog JSON URL (https://...)';
    bypassUrlInput.value = config.bypassCatalogUrl || '';
    const ofUrlInput = document.createElement('input');
    ofUrlInput.className = 'settings-input';
    ofUrlInput.placeholder = 'Optional OnlineFix Catalog URL — JSON or webpage (https://...)';
    ofUrlInput.value = config.onlineFixCatalogUrl || '';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary';
    saveBtn.textContent = 'Save Remote Settings';
    saveBtn.addEventListener('click', async () => {
      localStorage.setItem('supabase-credentials', JSON.stringify({ url: supaUrlInput.value.trim(), anonKey: supaKeyInput.value.trim() }));
      await window.api.ejecutarAsync('storage:save', { key: 'bypassCatalogUrl', value: bypassUrlInput.value.trim() });
      await window.api.ejecutarAsync('storage:save', { key: 'onlineFixCatalogUrl', value: ofUrlInput.value.trim() });
      saveBtn.textContent = 'Saved ✓';
      setTimeout(() => (saveBtn.textContent = 'Save Remote Settings'), 1500);
    });
    srcCard.append(supaUrlInput, supaKeyInput, bypassUrlInput, ofUrlInput, saveBtn);
    content.appendChild(srcCard);
  }

  layout.append(sidebar, content);
  container.appendChild(layout);
}
