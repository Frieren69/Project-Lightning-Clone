import { formatPlaytime } from './game-modal.js';

export async function renderGameDetailPage(container, { t, navigate, params }) {
  const gameId = params?.gameId;
  if (!gameId) {
    navigate('biblioteca');
    return;
  }

  container.innerHTML = `
    <section class="page-card">
      <div class="state-box">
        <div class="spinner" aria-hidden="true"></div>
        <p>${t('common.loading', 'Loading game details...')}</p>
      </div>
    </section>
  `;

  try {
    const [game, allCategories] = await Promise.all([
      window.api.ejecutarAsync('biblioteca:getGame', { id: gameId }),
      window.api.ejecutarAsync('biblioteca:listCategories')
    ]);

    if (!game) {
      navigate('biblioteca');
      return;
    }

    container.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'page-card';

    const header = document.createElement('div');
    header.className = 'page-header';
    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = game.titulo;

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn-secondary';
    backBtn.textContent = t('common.back', 'Back');
    backBtn.addEventListener('click', () => navigate('biblioteca'));
    header.append(title, backBtn);

    const meta = document.createElement('p');
    meta.className = 'page-description';
    meta.textContent = `${
      game.instalado ? t('library.installed', 'Installed') : t('library.notInstalled', 'Not Installed')
    } • ${t('home.totalPlaytime', 'Total Playtime')}: ${formatPlaytime(game.playtime_seconds)}`;

    const feedback = document.createElement('div');
    feedback.className = 'feedback-banner hidden';

    const exeRow = document.createElement('div');
    exeRow.className = 'settings-row';
    const exeLabel = document.createElement('label');
    exeLabel.className = 'settings-label';
    exeLabel.textContent = t('gameDetail.executablePath', 'Executable Path');
    const exeInline = document.createElement('div');
    exeInline.className = 'settings-inline';
    const exeInput = document.createElement('input');
    exeInput.className = 'settings-input';
    exeInput.readOnly = true;
    exeInput.value = game.ruta_ejecutable || '';
    const browseExe = document.createElement('button');
    browseExe.type = 'button';
    browseExe.className = 'btn-secondary';
    browseExe.textContent = t('settings.browse', 'Browse');
    browseExe.addEventListener('click', async () => {
      const file = await window.api.ejecutarAsync('dialog:openFile', {
        filters: [{ name: 'Executables', extensions: ['exe', 'bat', 'cmd', 'sh'] }]
      });
      if (file) {
        await window.api.ejecutarAsync('biblioteca:updateGame', {
          id: game.id,
          patch: { ruta_ejecutable: file, instalado: true }
        });
        renderGameDetailPage(container, { t, navigate, params });
      }
    });
    exeInline.append(exeInput, browseExe);
    exeRow.append(exeLabel, exeInline);

    const actions = document.createElement('div');
    actions.className = 'cta-row';

    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'btn-primary';
    launchBtn.textContent = t('library.launch', 'Launch');
    launchBtn.addEventListener('click', async () => {
      const res = await window.api.ejecutarAsync('biblioteca:launchJuego', { id: game.id });
      if (!res?.ok) {
        feedback.textContent = res?.error || 'Could not launch game';
        feedback.className = 'feedback-banner feedback-error';
      } else {
        feedback.textContent = `${t('library.launched', 'Launched')}: ${game.titulo}`;
        feedback.className = 'feedback-banner feedback-success';
      }
    });

    const folderBtn = document.createElement('button');
    folderBtn.type = 'button';
    folderBtn.className = 'btn-secondary';
    folderBtn.textContent = t('gameDetail.openFolder', 'Open Folder');
    folderBtn.disabled = !game.install_path;
    folderBtn.addEventListener('click', () => {
      if (game.install_path) {
        window.api.ejecutar('abrirExplorador', game.install_path);
      }
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-danger';
    deleteBtn.textContent = t('common.delete', 'Delete');
    deleteBtn.addEventListener('click', async () => {
      await window.api.ejecutarAsync('biblioteca:deleteGame', { id: game.id });
      navigate('biblioteca');
    });

    actions.append(launchBtn, folderBtn, deleteBtn);

    card.append(header, meta, feedback, exeRow, actions);

    if (allCategories.length > 0) {
      const catSection = document.createElement('div');
      catSection.className = 'settings-subsection';
      const catHeading = document.createElement('h2');
      catHeading.className = 'settings-subheading';
      catHeading.textContent = t('gameDetail.categories', 'Categories');
      const catList = document.createElement('div');
      catList.className = 'settings-toggles';

      const assignedIds = new Set((game.categories || []).map((c) => c.id));
      for (const cat of allCategories) {
        const lbl = document.createElement('label');
        lbl.className = 'settings-checkbox';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = assignedIds.has(cat.id);
        cb.addEventListener('change', async () => {
          if (cb.checked) {
            await window.api.ejecutarAsync('biblioteca:assignCategory', {
              juegoId: game.id,
              categoriaId: cat.id
            });
          } else {
            await window.api.ejecutarAsync('biblioteca:removeCategory', {
              juegoId: game.id,
              categoriaId: cat.id
            });
          }
        });
        const span = document.createElement('span');
        span.textContent = cat.nombre;
        lbl.append(cb, span);
        catList.appendChild(lbl);
      }
      catSection.append(catHeading, catList);
      card.appendChild(catSection);
    }

    container.appendChild(card);
  } catch (err) {
    container.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'page-card';
    const errBox = document.createElement('div');
    errBox.className = 'state-box error-state';
    const h2 = document.createElement('h2');
    h2.textContent = t('common.errorTitle', 'Failed to load game');
    const p = document.createElement('p');
    p.textContent = err?.message || 'Unexpected error';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn-secondary';
    backBtn.textContent = t('common.back', 'Back');
    backBtn.addEventListener('click', () => navigate('biblioteca'));
    errBox.append(h2, p, backBtn);
    card.appendChild(errBox);
    container.appendChild(card);
  }
}
