export async function renderBypassDetailPage(container, { navigate, params }) {
  const item = params?.item;
  if (!item) {
    navigate('bypass');
    return;
  }

  const entries = Array.isArray(item.entries) ? item.entries : [];
  let query = '';

  container.innerHTML = '';
  const shell = document.createElement('section');
  shell.className = 'of-shell';

  const header = document.createElement('div');
  header.className = 'of-header';

  const left = document.createElement('div');
  left.className = 'of-brand-row';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn-secondary btn-sm';
  backBtn.textContent = '← Back';
  backBtn.addEventListener('click', () => navigate('bypass'));

  const title = document.createElement('h1');
  title.className = 'page-title';
  title.style.margin = '0';
  title.textContent = item.title;

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'settings-input of-search';
  searchInput.placeholder = `Search ${item.category}...`;

  left.append(backBtn, title, searchInput);

  const countLabel = document.createElement('span');
  countLabel.className = 'of-count';
  header.append(left, countLabel);

  const statusBanner = document.createElement('div');
  statusBanner.className = 'feedback-banner hidden';

  const body = document.createElement('div');

  shell.append(header, statusBanner, body);
  container.appendChild(shell);

  function renderEntries() {
    const q = query.trim().toLowerCase();
    const filtered = entries.filter((e) => {
      if (!q) return true;
      return String(e.title || e.name || '').toLowerCase().includes(q);
    });
    countLabel.textContent = `${filtered.length} items`;
    body.innerHTML = '';

    if (filtered.length === 0) {
      const card = document.createElement('div');
      card.className = 'page-card';
      card.innerHTML = `
        <h3 style="margin-top:0">${item.category} Notes</h3>
        <p class="page-description">${item.notes || 'No entries found for this category.'}</p>
        ${!item.catalogConfigured ? '<p class="game-meta">Tip: Configure a Bypass Catalog JSON URL in Settings → Download Sources to populate games in this category.</p>' : ''}
      `;
      body.appendChild(card);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'of-grid';
    for (const entry of filtered) {
      const card = document.createElement('article');
      card.className = 'of-card';
      const imgSrc = entry['header-image'] || entry.image || entry.cover_url;
      if (imgSrc) {
        const img = document.createElement('img');
        img.className = 'of-card-bg loaded';
        img.src = imgSrc;
        img.alt = entry.title || entry.name || 'Game';
        img.addEventListener('error', () => img.remove());
        card.appendChild(img);
      }

      const overlay = document.createElement('div');
      overlay.className = 'of-card-overlay';

      const footer = document.createElement('div');
      footer.className = 'of-card-footer';

      const info = document.createElement('div');
      info.className = 'of-card-info';
      const tEl = document.createElement('h3');
      tEl.className = 'of-card-title';
      tEl.textContent = entry.title || entry.name || 'Untitled';
      const subEl = document.createElement('div');
      subEl.className = 'of-card-sub';
      subEl.textContent = item.category.toUpperCase();
      info.append(tEl, subEl);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'of-apply-btn';
      const archiveUrl = entry.url || (Array.isArray(entry.uris) ? entry.uris[0] : '');
      actionBtn.textContent = archiveUrl ? 'Apply' : 'Open';
      actionBtn.addEventListener('click', async () => {
        if (!archiveUrl && entry.pageUrl) {
          window.api.ejecutar('abrirLink', entry.pageUrl);
          return;
        }
        const destinationDir = await window.api.ejecutarAsync('dialog:openDirectory');
        if (!destinationDir) return;
        statusBanner.textContent = `Applying ${entry.title || 'package'} to ${destinationDir}...`;
        statusBanner.className = 'feedback-banner';
        statusBanner.style.display = 'block';
        const unsubscribe = window.api.on('fix:download-progress', ({ stage, progress }) => {
          statusBanner.textContent = `${entry.title || 'Package'} (${stage}: ${progress}%)...`;
          statusBanner.className = 'feedback-banner feedback-success';
          statusBanner.style.display = 'block';
        });
        try {
          await window.api.ejecutarAsync('fixes:apply', {
            url: archiveUrl,
            appid: entry.appid || undefined,
            destinationDir
          });
          statusBanner.textContent = `Applied successfully to ${destinationDir}`;
          statusBanner.className = 'feedback-banner feedback-success';
        } catch (err) {
          statusBanner.textContent = err?.message || 'Failed to apply';
          statusBanner.className = 'feedback-banner feedback-error';
        } finally {
          unsubscribe();
        }
      });

      footer.append(info, actionBtn);
      card.append(overlay, footer);
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderEntries();
  });

  renderEntries();
}
