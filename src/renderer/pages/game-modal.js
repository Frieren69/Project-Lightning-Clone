import { searchIgdbGames } from '../scripts/igdb.js';

export function formatPlaytime(totalSeconds = 0) {
  const secs = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${secs}s`;
}

export function openAddGameModal({ t, onSaved }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = t('library.addGameTitle', 'Add Game to Library');

  const form = document.createElement('form');
  form.className = 'settings-form';

  const titleRow = document.createElement('div');
  titleRow.className = 'settings-inline';
  const titleInput = document.createElement('input');
  titleInput.className = 'settings-input';
  titleInput.type = 'text';
  titleInput.required = true;
  titleInput.placeholder = t('library.gameTitlePlaceholder', 'Game title (e.g. Cyberpunk 2077)');
  const igdbBtn = document.createElement('button');
  igdbBtn.type = 'button';
  igdbBtn.className = 'btn-secondary';
  igdbBtn.textContent = 'IGDB Search';
  titleRow.append(titleInput, igdbBtn);

  const igdbResults = document.createElement('div');
  igdbResults.className = 'exe-list hidden';
  let selectedIgdbId = null;
  let selectedCoverUrl = null;

  igdbBtn.addEventListener('click', async () => {
    const query = titleInput.value.trim();
    if (!query) return;
    igdbResults.classList.remove('hidden');
    igdbResults.innerHTML = '<p class="game-meta">Searching IGDB...</p>';
    try {
      const games = await searchIgdbGames(query);
      igdbResults.innerHTML = '';
      if (!Array.isArray(games) || games.length === 0) {
        igdbResults.innerHTML = '<p class="game-meta">No IGDB matches found.</p>';
        return;
      }
      for (const g of games.slice(0, 5)) {
        const opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'exe-option';
        opt.textContent = g.name;
        opt.addEventListener('click', () => {
          titleInput.value = g.name;
          selectedIgdbId = String(g.id);
          if (g.cover?.url) {
            selectedCoverUrl = g.cover.url.startsWith('//') ? `https:${g.cover.url}` : g.cover.url;
          }
          igdbResults.classList.add('hidden');
        });
        igdbResults.appendChild(opt);
      }
    } catch (err) {
      igdbResults.innerHTML = `<p class="game-meta">${err.message}</p>`;
    }
  });

  const exeRow = document.createElement('div');
  exeRow.className = 'settings-inline';
  const exeInput = document.createElement('input');
  exeInput.className = 'settings-input';
  exeInput.type = 'text';
  exeInput.placeholder = t('library.exePlaceholder', 'Executable path (.exe) — optional');
  const exeBrowse = document.createElement('button');
  exeBrowse.type = 'button';
  exeBrowse.className = 'btn-secondary';
  exeBrowse.textContent = t('settings.browse', 'Browse');
  exeBrowse.addEventListener('click', async () => {
    const file = await window.api.ejecutarAsync('dialog:openFile', {
      filters: [{ name: 'Executables', extensions: ['exe', 'bat', 'cmd', 'sh'] }]
    });
    if (file) {
      exeInput.value = file;
      if (!dirInput.value && window.nodePath?.dirname) {
        dirInput.value = window.nodePath.dirname(file);
      }
    }
  });
  exeRow.append(exeInput, exeBrowse);

  const dirRow = document.createElement('div');
  dirRow.className = 'settings-inline';
  const dirInput = document.createElement('input');
  dirInput.className = 'settings-input';
  dirInput.type = 'text';
  dirInput.placeholder = t('library.installDirPlaceholder', 'Install folder — optional');
  const dirBrowse = document.createElement('button');
  dirBrowse.type = 'button';
  dirBrowse.className = 'btn-secondary';
  dirBrowse.textContent = t('settings.browse', 'Browse');
  dirBrowse.addEventListener('click', async () => {
    const folder = await window.api.ejecutarAsync('dialog:openDirectory');
    if (folder) dirInput.value = folder;
  });
  dirRow.append(dirInput, dirBrowse);

  const errorEl = document.createElement('p');
  errorEl.className = 'form-error hidden';

  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-secondary';
  cancelBtn.textContent = t('common.cancel', 'Cancel');
  cancelBtn.addEventListener('click', () => backdrop.remove());

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'btn-primary';
  saveBtn.textContent = t('common.save', 'Save');

  actions.append(cancelBtn, saveBtn);
  form.append(titleRow, igdbResults, exeRow, dirRow, errorEl, actions);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.classList.add('hidden');
    saveBtn.disabled = true;
    try {
      const created = await window.api.ejecutarAsync('biblioteca:addGame', {
        titulo: titleInput.value.trim(),
        igdb_id: selectedIgdbId,
        cover_url: selectedCoverUrl,
        ruta_ejecutable: exeInput.value.trim() || null,
        install_path: dirInput.value.trim() || null,
        instalado: Boolean(exeInput.value.trim() || dirInput.value.trim())
      });
      backdrop.remove();
      if (onSaved) await onSaved(created);
    } catch (err) {
      errorEl.textContent = err?.message || 'Failed to save game';
      errorEl.classList.remove('hidden');
      saveBtn.disabled = false;
    }
  });

  modal.append(heading, form);
  backdrop.appendChild(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
  document.body.appendChild(backdrop);
  titleInput.focus();
}
