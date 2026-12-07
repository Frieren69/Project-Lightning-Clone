import { openAddGameModal, formatPlaytime } from './game-modal.js';

let currentSearch = '';
let currentCategoryId = null;
let selectedHeroIndex = 0;

export async function renderBibliotecaPage(container, { t, navigate }) {
  container.innerHTML = `<div class="state-box"><div class="spinner" aria-hidden="true"></div><p>${t('library.loading', 'Loading library...')}</p></div>`;

  try {
    const [games, categories] = await Promise.all([
      window.api.ejecutarAsync('biblioteca:listGames', {
        search: currentSearch,
        categoryId: currentCategoryId
      }),
      window.api.ejecutarAsync('biblioteca:listCategories')
    ]);

    container.innerHTML = '';

    // Hero Banner at top (matching screenshot 2)
    const featured = games[selectedHeroIndex] || games[0] || null;
    const hero = document.createElement('section');
    hero.className = 'lib-hero';

    if (featured?.cover_url) {
      const bg = document.createElement('img');
      bg.className = 'lib-hero-bg';
      bg.src = featured.cover_url;
      bg.alt = featured.titulo;
      hero.appendChild(bg);
    }

    const scrim = document.createElement('div');
    scrim.className = 'lib-hero-scrim';
    hero.appendChild(scrim);

    const content = document.createElement('div');
    content.className = 'lib-hero-content';

    const hTitle = document.createElement('h1');
    hTitle.className = 'lib-hero-title';
    hTitle.textContent = featured ? featured.titulo : 'Your Game Library';

    const hMeta = document.createElement('div');
    hMeta.className = 'lib-hero-meta';
    if (featured) {
      const hrs = Math.floor((Number(featured.playtime_seconds) || 0) / 3600);
      hMeta.textContent = `${featured.instalado ? 'INSTALLED' : 'READY'}   •   ${hrs}H`;
    } else {
      hMeta.textContent = 'NO GAMES ADDED YET';
    }

    const hActions = document.createElement('div');
    hActions.className = 'lib-hero-actions';

    if (featured) {
      const ctaBtn = document.createElement('button');
      ctaBtn.type = 'button';
      ctaBtn.className = 'lib-cta-white';
      ctaBtn.textContent = featured.instalado ? '▶  PLAY' : '↓  INSTALL';
      ctaBtn.addEventListener('click', async () => {
        if (featured.instalado) {
          await window.api.ejecutarAsync('biblioteca:launchJuego', { id: featured.id });
        } else {
          navigate('descargas');
        }
      });

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = 'lib-icon-btn';
      detailsBtn.title = 'Game Details';
      detailsBtn.textContent = '⚙';
      detailsBtn.addEventListener('click', () => navigate('game-detail', { gameId: featured.id }));

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'lib-icon-btn';
      addBtn.title = 'Add Game';
      addBtn.textContent = '+';
      addBtn.addEventListener('click', () => {
        openAddGameModal({ t, onSaved: () => renderBibliotecaPage(container, { t, navigate }) });
      });

      hActions.append(ctaBtn, detailsBtn, addBtn);
    } else {
      const addFirstBtn = document.createElement('button');
      addFirstBtn.type = 'button';
      addFirstBtn.className = 'lib-cta-white';
      addFirstBtn.textContent = '+  ADD GAME';
      addFirstBtn.addEventListener('click', () => {
        openAddGameModal({ t, onSaved: () => renderBibliotecaPage(container, { t, navigate }) });
      });
      hActions.appendChild(addFirstBtn);
    }

    content.append(hTitle, hMeta, hActions);
    hero.appendChild(content);
    container.appendChild(hero);

    // Recently Played header + compact filters
    const sectionHeader = document.createElement('div');
    sectionHeader.className = 'of-header';
    sectionHeader.style.marginBottom = '12px';

    const leftLabel = document.createElement('div');
    leftLabel.innerHTML = `<span style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#9ca3af;">RECENTLY PLAYED</span> <span style="font-size:11px;font-weight:700;color:#f97316;margin-left:8px;">${games.length} games</span>`;

    const rightControls = document.createElement('div');
    rightControls.className = 'of-controls';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'settings-input';
    searchInput.style.width = '200px';
    searchInput.placeholder = t('library.searchPlaceholder', 'Search games...');
    searchInput.value = currentSearch;
    searchInput.addEventListener('input', () => {
      currentSearch = searchInput.value;
      renderBibliotecaPage(container, { t, navigate });
    });

    const catSelect = document.createElement('select');
    catSelect.className = 'settings-select';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = t('library.allCategories', 'All Categories');
    catSelect.appendChild(allOpt);
    for (const cat of categories) {
      const opt = document.createElement('option');
      opt.value = String(cat.id);
      opt.textContent = cat.nombre;
      if (String(currentCategoryId) === String(cat.id)) opt.selected = true;
      catSelect.appendChild(opt);
    }
    catSelect.addEventListener('change', () => {
      currentCategoryId = catSelect.value ? Number(catSelect.value) : null;
      renderBibliotecaPage(container, { t, navigate });
    });

    rightControls.append(searchInput, catSelect);
    sectionHeader.append(leftLabel, rightControls);
    container.appendChild(sectionHeader);

    if (games.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box empty-state';
      empty.innerHTML = `<h2>${t('library.emptyTitle', 'No games found')}</h2><p>${t('library.emptyBody', 'Click + ADD GAME above or start a download to populate your library.')}</p>`;
      container.appendChild(empty);
      return;
    }

    // Portrait Poster Row (matching screenshot 2)
    const posterRow = document.createElement('div');
    posterRow.className = 'poster-row';

    games.forEach((game, idx) => {
      const card = document.createElement('div');
      card.className = `poster-card${idx === selectedHeroIndex ? ' selected' : ''}`;
      card.title = game.titulo;

      if (game.cover_url) {
        const img = document.createElement('img');
        img.className = 'poster-img';
        img.src = game.cover_url;
        img.alt = game.titulo;
        img.addEventListener('error', () => img.remove());
        card.appendChild(img);
      }

      const cardScrim = document.createElement('div');
      cardScrim.className = 'poster-scrim';

      const label = document.createElement('div');
      label.className = 'poster-label';
      label.textContent = game.cover_url ? formatPlaytime(game.playtime_seconds) : game.titulo;

      card.addEventListener('click', () => {
        selectedHeroIndex = idx;
        renderBibliotecaPage(container, { t, navigate });
      });
      card.addEventListener('dblclick', () => navigate('game-detail', { gameId: game.id }));

      card.append(cardScrim, label);
      posterRow.appendChild(card);
    });

    container.appendChild(posterRow);
  } catch (err) {
    container.innerHTML = `<section class="page-card"><div class="state-box error-state"><h2>Failed to load library</h2><p>${err.message}</p></div></section>`;
  }
}
