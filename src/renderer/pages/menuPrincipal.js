import { formatPlaytime, openAddGameModal } from './game-modal.js';

export async function renderMenuPrincipalPage(container, { t, navigate }) {
  container.innerHTML = `
    <section class="page-card">
      <div class="state-box">
        <div class="spinner" aria-hidden="true"></div>
        <p>${t('common.loading', 'Loading dashboard...')}</p>
      </div>
    </section>
  `;

  try {
    const [stats, config, network] = await Promise.all([
      window.api.ejecutarAsync('biblioteca:getStats'),
      window.api.ejecutarAsync('storage:load'),
      window.api.ejecutarAsync('network:check')
    ]);

    container.innerHTML = '';

    const card = document.createElement('section');
    card.className = 'page-card';

    const header = document.createElement('div');
    header.className = 'page-header';

    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = t('home.title', 'Home Dashboard');

    const headerActions = document.createElement('div');
    headerActions.className = 'header-actions';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn-primary';
    addBtn.textContent = t('library.addGame', '+ Add Game');
    addBtn.addEventListener('click', () => {
      openAddGameModal({
        t,
        onSaved: () => renderMenuPrincipalPage(container, { t, navigate })
      });
    });

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn-secondary';
    refreshBtn.textContent = t('common.refresh', 'Refresh');
    refreshBtn.addEventListener('click', () => renderMenuPrincipalPage(container, { t, navigate }));

    const newsBtn = document.createElement('button');
    newsBtn.type = 'button';
    newsBtn.className = 'btn-secondary';
    newsBtn.textContent = 'News';
    newsBtn.addEventListener('click', () => {
      if (typeof window.showNewsOverlay === 'function') window.showNewsOverlay();
    });

    headerActions.append(newsBtn, refreshBtn, addBtn);
    header.append(title, headerActions);

    // Stats Grid
    const statsGrid = document.createElement('div');
    statsGrid.className = 'stats-grid';

    const statItems = [
      { label: t('home.totalGames', 'Total Games'), value: String(stats.totalGames) },
      { label: t('home.installedGames', 'Installed'), value: String(stats.installedGames) },
      { label: t('home.totalPlaytime', 'Total Playtime'), value: formatPlaytime(stats.totalPlaytimeSeconds) },
      {
        label: t('home.networkStatus', 'Network'),
        value: network?.online ? t('home.online', 'Online') : t('status.offline', 'Offline')
      }
    ];

    for (const stat of statItems) {
      const box = document.createElement('div');
      box.className = 'stat-card';
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = stat.label;
      const val = document.createElement('strong');
      val.className = 'stat-value';
      val.textContent = stat.value;
      box.append(lbl, val);
      statsGrid.appendChild(box);
    }

    // Config summary bar
    const configBar = document.createElement('div');
    configBar.className = 'config-bar';
    const pathText = document.createElement('span');
    pathText.textContent = `${t('settings.downloadPath', 'Download Folder')}: ${
      config?.downloadPath || t('home.notConfigured', 'Not configured')
    }`;
    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-link';
    settingsBtn.textContent = t('nav.settings', 'Settings');
    settingsBtn.addEventListener('click', () => navigate('ajustes'));
    configBar.append(pathText, settingsBtn);

    card.append(header, statsGrid, configBar);

    const feedbackBanner = document.createElement('div');
    feedbackBanner.className = 'feedback-banner hidden';
    card.appendChild(feedbackBanner);

    // Empty state vs Recent games
    if (!stats.recentGames || stats.recentGames.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box empty-state';
      const h2 = document.createElement('h2');
      h2.textContent = t('home.emptyTitle', 'Your library is empty');
      const p = document.createElement('p');
      p.textContent = t(
        'home.emptyDesc',
        'Add your first game executable or folder to start tracking playtime and launching titles.'
      );
      const ctaRow = document.createElement('div');
      ctaRow.className = 'cta-row';

      const emptyAddBtn = document.createElement('button');
      emptyAddBtn.type = 'button';
      emptyAddBtn.className = 'btn-primary';
      emptyAddBtn.textContent = t('library.addGame', '+ Add Game');
      emptyAddBtn.addEventListener('click', () => {
        openAddGameModal({
          t,
          onSaved: () => renderMenuPrincipalPage(container, { t, navigate })
        });
      });

      const goLibBtn = document.createElement('button');
      goLibBtn.type = 'button';
      goLibBtn.className = 'btn-secondary';
      goLibBtn.textContent = t('nav.library', 'Library');
      goLibBtn.addEventListener('click', () => navigate('biblioteca'));

      ctaRow.append(emptyAddBtn, goLibBtn);
      empty.append(h2, p, ctaRow);
      card.appendChild(empty);
    } else {
      const sectionHeader = document.createElement('div');
      sectionHeader.className = 'section-header';
      const h2 = document.createElement('h2');
      h2.textContent = t('home.recentGames', 'Recent Games');
      const viewAll = document.createElement('button');
      viewAll.type = 'button';
      viewAll.className = 'btn-link';
      viewAll.textContent = t('home.viewAll', 'View All');
      viewAll.addEventListener('click', () => navigate('biblioteca'));
      sectionHeader.append(h2, viewAll);

      const grid = document.createElement('div');
      grid.className = 'games-grid';

      for (const game of stats.recentGames) {
        const gameCard = document.createElement('article');
        gameCard.className = 'game-card';

        const gameTitle = document.createElement('h3');
        gameTitle.className = 'game-title';
        gameTitle.textContent = game.titulo;

        const meta = document.createElement('p');
        meta.className = 'game-meta';
        meta.textContent = `${
          game.instalado ? t('library.installed', 'Installed') : t('library.notInstalled', 'Not Installed')
        } • ${formatPlaytime(game.playtime_seconds)}`;

        const actions = document.createElement('div');
        actions.className = 'game-actions';

        const launchBtn = document.createElement('button');
        launchBtn.type = 'button';
        launchBtn.className = 'btn-primary btn-sm';
        launchBtn.textContent = t('library.launch', 'Launch');
        launchBtn.addEventListener('click', async () => {
          feedbackBanner.classList.add('hidden');
          const res = await window.api.ejecutarAsync('biblioteca:launchJuego', { id: game.id });
          if (!res?.ok) {
            feedbackBanner.textContent = res?.error || 'Could not launch game';
            feedbackBanner.className = 'feedback-banner feedback-error';
          } else {
            feedbackBanner.textContent = `${t('library.launched', 'Launched')}: ${game.titulo}`;
            feedbackBanner.className = 'feedback-banner feedback-success';
          }
        });

        const detailsBtn = document.createElement('button');
        detailsBtn.type = 'button';
        detailsBtn.className = 'btn-secondary btn-sm';
        detailsBtn.textContent = t('library.details', 'Details');
        detailsBtn.addEventListener('click', () => navigate('game-detail', { gameId: game.id }));

        actions.append(launchBtn, detailsBtn);
        gameCard.append(gameTitle, meta, actions);
        grid.appendChild(gameCard);
      }

      card.append(sectionHeader, grid);
    }

    container.appendChild(card);
  } catch (err) {
    container.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'page-card';
    const errBox = document.createElement('div');
    errBox.className = 'state-box error-state';
    const h2 = document.createElement('h2');
    h2.textContent = t('common.errorTitle', 'Failed to load data');
    const p = document.createElement('p');
    p.textContent = err?.message || 'Unexpected error';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn-primary';
    retryBtn.textContent = t('common.retry', 'Retry');
    retryBtn.addEventListener('click', () => renderMenuPrincipalPage(container, { t, navigate }));
    errBox.append(h2, p, retryBtn);
    card.appendChild(errBox);
    container.appendChild(card);
  }
}
