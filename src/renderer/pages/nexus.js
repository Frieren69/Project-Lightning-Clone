let nexusSearch = '';

export async function renderNexusPage(container, { navigate }) {
  container.innerHTML = `
    <section class="page-card">
      <div class="state-box">
        <div class="spinner" aria-hidden="true"></div>
        <p>Loading Nexus sources...</p>
      </div>
    </section>
  `;

  try {
    const sources = await window.api.ejecutarAsync('biblioteca:listSources');
    const filtered = sources.filter(
      (s) =>
        !nexusSearch.trim() ||
        s.nombre.toLowerCase().includes(nexusSearch.toLowerCase()) ||
        s.url.toLowerCase().includes(nexusSearch.toLowerCase())
    );

    container.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'page-card';

    const header = document.createElement('div');
    header.className = 'page-header';
    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = 'Nexus Catalog';
    const badge = document.createElement('span');
    badge.className = 'page-badge';
    badge.textContent = `${sources.length} sources`;
    header.append(title, badge);

    // Add source form
    const form = document.createElement('form');
    form.className = 'download-form';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.required = true;
    nameInput.className = 'settings-input';
    nameInput.placeholder = 'Source name (e.g. Community Mirror)';

    const urlInput = document.createElement('input');
    urlInput.type = 'url';
    urlInput.required = true;
    urlInput.className = 'settings-input';
    urlInput.placeholder = 'Source JSON URL (https://...)';

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'btn-primary';
    addBtn.textContent = '+ Add Source';

    form.append(nameInput, urlInput, addBtn);

    const feedback = document.createElement('div');
    feedback.className = 'feedback-banner hidden';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      feedback.classList.add('hidden');
      try {
        await window.api.ejecutarAsync('biblioteca:addSource', {
          nombre: nameInput.value.trim(),
          url: urlInput.value.trim()
        });
        await renderNexusPage(container, { navigate });
      } catch (err) {
        feedback.textContent = err?.message || 'Failed to add source';
        feedback.className = 'feedback-banner feedback-error';
      }
    });

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'settings-input';
    searchInput.style.marginBottom = '14px';
    searchInput.style.width = '100%';
    searchInput.placeholder = 'Filter sources...';
    searchInput.value = nexusSearch;
    searchInput.addEventListener('input', () => {
      nexusSearch = searchInput.value;
      renderNexusPage(container, { navigate });
    });

    card.append(header, form, feedback, searchInput);

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box empty-state';
      empty.innerHTML = '<h2>No Nexus sources configured</h2><p>Add a Nexus JSON source URL above to manage external catalogs.</p>';
      card.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'download-list';
      for (const src of filtered) {
        const row = document.createElement('div');
        row.className = 'download-item';
        const top = document.createElement('div');
        top.className = 'download-item-top';
        const nameEl = document.createElement('strong');
        nameEl.textContent = src.nombre;

        const actions = document.createElement('div');
        actions.className = 'download-actions';

        const browseBtn = document.createElement('button');
        browseBtn.type = 'button';
        browseBtn.className = 'btn-secondary btn-sm';
        browseBtn.textContent = 'Browse Catalog';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger btn-sm';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', async () => {
          await window.api.ejecutarAsync('biblioteca:deleteSource', { id: src.id });
          await renderNexusPage(container, { navigate });
        });
        actions.append(browseBtn, delBtn);
        top.append(nameEl, actions);

        const urlEl = document.createElement('p');
        urlEl.className = 'game-meta';
        urlEl.textContent = src.url;

        const catalogContainer = document.createElement('div');
        catalogContainer.className = 'hidden';
        browseBtn.addEventListener('click', async () => {
          if (!catalogContainer.classList.contains('hidden')) {
            catalogContainer.classList.add('hidden');
            return;
          }
          catalogContainer.classList.remove('hidden');
          catalogContainer.innerHTML = '<p class="game-meta">Loading catalog...</p>';
          try {
            const res = await fetch(src.url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const entries = Array.isArray(data) ? data : (data.downloads || data.games || []);
            catalogContainer.innerHTML = '';
            if (entries.length === 0) {
              catalogContainer.innerHTML = '<p class="game-meta">No entries found in this source.</p>';
              return;
            }
            for (const entry of entries.slice(0, 25)) {
              const itemRow = document.createElement('div');
              itemRow.className = 'download-item-top';
              itemRow.style.marginTop = '8px';
              const entryInfo = document.createElement('div');
              const entryTitle = document.createElement('span');
              entryTitle.textContent = entry.title || entry.name || 'Untitled';
              entryInfo.appendChild(entryTitle);
              if (entry.fileSize) {
                const sizeSpan = document.createElement('span');
                sizeSpan.className = 'game-meta';
                sizeSpan.style.marginLeft = '8px';
                sizeSpan.textContent = `(${entry.fileSize})`;
                entryInfo.appendChild(sizeSpan);
              }

              const entryActions = document.createElement('div');
              entryActions.className = 'download-actions';

              const firstUri = Array.isArray(entry.uris) ? entry.uris[0] : (entry.url || null);
              if (firstUri) {
                const dlBtn = document.createElement('button');
                dlBtn.type = 'button';
                dlBtn.className = 'btn-primary btn-sm';
                dlBtn.textContent = 'Download';
                dlBtn.addEventListener('click', async () => {
                  dlBtn.disabled = true;
                  await window.api.ejecutarAsync('downloads:start', {
                    url: firstUri,
                    title: entry.title || entry.name || 'Download'
                  });
                  navigate('descargas');
                });
                entryActions.appendChild(dlBtn);
              }

              const addGameBtn = document.createElement('button');
              addGameBtn.type = 'button';
              addGameBtn.className = 'btn-secondary btn-sm';
              addGameBtn.textContent = '+ Library';
              addGameBtn.addEventListener('click', async () => {
                await window.api.ejecutarAsync('biblioteca:addGame', {
                  titulo: entry.title || entry.name || 'Untitled',
                  cover_url: entry.cover || entry.cover_url || null
                });
                addGameBtn.textContent = 'Added';
                addGameBtn.disabled = true;
              });
              entryActions.appendChild(addGameBtn);
              itemRow.append(entryInfo, entryActions);
              catalogContainer.appendChild(itemRow);
            }
          } catch (err) {
            catalogContainer.innerHTML = `<p class="game-meta">Failed to load catalog: ${err.message}</p>`;
          }
        });

        row.append(top, urlEl, catalogContainer);
        list.appendChild(row);
      }
      card.appendChild(list);
    }

    container.appendChild(card);
  } catch (err) {
    container.innerHTML = `<section class="page-card"><div class="state-box error-state"><h2>Failed to load Nexus</h2><p>${err.message}</p></div></section>`;
  }
}
