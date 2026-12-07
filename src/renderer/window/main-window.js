import { initI18n, changeLanguage, getI18nState, t } from '../scripts/i18n.js';
import { initGamepadNavigation } from '../scripts/gamepad.js';
import { bindOfflineIndicator } from '../scripts/offline.js';
import { checkForUpdates } from '../scripts/updateChecker.js';
import { showAntiscamOverlay, showNewsOverlay, showUpdateSelectorOverlay } from './overlays.js';
import { renderAjustesPage } from '../pages/ajustes.js';
import { renderMenuPrincipalPage } from '../pages/menuPrincipal.js';
import { renderBibliotecaPage } from '../pages/biblioteca.js';
import { renderGameDetailPage } from '../pages/game-detail.js';
import { renderDescargasPage, openExeSelectOverlay } from '../pages/descargas.js';
import { renderNexusPage } from '../pages/nexus.js';
import { renderBypassPage } from '../pages/bypass.js';
import { renderBypassDetailPage } from '../pages/bypass-detail.js';
import { renderOnlineFixPage } from '../pages/online-fix.js';
import { renderLightningToolsPage } from '../pages/lightningtools.js';
import { renderInstantGamingPage } from '../pages/instant-gaming.js';

const mainFrame = document.getElementById('main-frame');
const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
const appVersionEl = document.getElementById('app-version');
const offlineIndicator = document.getElementById('offline-indicator');
const updateIndicator = document.getElementById('update-indicator');
const downloadsNavBtn = document.getElementById('downloads-nav-btn');
const downloadMini = document.getElementById('download-mini');
const downloadMiniText = document.getElementById('download-mini-text');
const minBtn = document.getElementById('min-btn');
const maxBtn = document.getElementById('max-btn');
const closeBtn = document.getElementById('close-btn');

let currentPage = 'menuPrincipal';

const ROUTES = {
  menuPrincipal: (params) => renderMenuPrincipalPage(mainFrame, { t, navigate: renderPage, params }),
  nexus: (params) => renderNexusPage(mainFrame, { t, navigate: renderPage, params }),
  biblioteca: (params) => renderBibliotecaPage(mainFrame, { t, navigate: renderPage, params }),
  'game-detail': (params) => renderGameDetailPage(mainFrame, { t, navigate: renderPage, params }),
  'instant-gaming': () => renderInstantGamingPage(mainFrame),
  lightningtools: () => renderLightningToolsPage(mainFrame),
  bypass: (params) => renderBypassPage(mainFrame, { t, navigate: renderPage, params }),
  'bypass-detail': (params) => renderBypassDetailPage(mainFrame, { t, navigate: renderPage, params }),
  'online-fix': () => renderOnlineFixPage(mainFrame),
  descargas: () => renderDescargasPage(mainFrame, { t, navigate: renderPage }),
  ajustes: () =>
    renderAjustesPage(mainFrame, {
      t,
      i18nState: getI18nState(),
      onLanguageChanged: async (lang) => {
        await changeLanguage(lang);
        await renderPage('ajustes');
      }
    })
};

async function renderPage(pageId, params = {}) {
  currentPage = pageId in ROUTES ? pageId : 'menuPrincipal';
  if (mainFrame) {
    mainFrame.dataset.activeView = currentPage;
  }

  const activeNavTarget =
    currentPage === 'game-detail'
      ? 'biblioteca'
      : currentPage === 'bypass-detail'
        ? 'bypass'
        : currentPage;

  navButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === activeNavTarget);
  });

  await ROUTES[currentPage](params);
}

function wireNavigation() {
  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      renderPage(btn.dataset.page);
    });
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' && event.altKey) {
      const idx = navButtons.findIndex((b) => b.dataset.page === currentPage);
      const prev = navButtons[(idx - 1 + navButtons.length) % navButtons.length];
      renderPage(prev.dataset.page);
    } else if (event.key === 'ArrowRight' && event.altKey) {
      const idx = navButtons.findIndex((b) => b.dataset.page === currentPage);
      const next = navButtons[(idx + 1) % navButtons.length];
      renderPage(next.dataset.page);
    }
  });
}

function wireWindowControls() {
  minBtn.addEventListener('click', () => {
    minBtn.blur();
    window.api.ejecutar('minimizarVentana');
  });
  maxBtn.addEventListener('click', () => {
    maxBtn.blur();
    window.api.ejecutar('maximizarVentana');
  });
  closeBtn.addEventListener('click', () => window.api.ejecutar('cerrarVentana'));
  downloadsNavBtn.addEventListener('click', () => renderPage('descargas'));
  downloadMini.addEventListener('click', () => renderPage('descargas'));

  window.api.on('window:maximized-changed', (isMaximized) => {
    maxBtn.innerHTML = isMaximized
      ? '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="1.5" y="3" width="5.5" height="5.5" rx="0.8"/><path d="M3.5 3V2a.8.8 0 0 1 .8-.8H8a.8.8 0 0 1 .8.8v3.7a.8.8 0 0 1-.8.8H7"/></svg>'
      : '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="1.5" y="1.5" width="7" height="7" rx="1"/></svg>';
    maxBtn.title = isMaximized ? 'Restore' : 'Maximize';
  });

  window.api.on('network:status-changed', ({ online }) => {
    offlineIndicator.classList.toggle('hidden', Boolean(online));
  });

  window.api.on('downloads:progress', ({ job, jobs }) => {
    const active = (jobs || []).filter((j) => j.status === 'downloading' || j.status === 'extracting');
    if (active.length > 0) {
      downloadMini.classList.remove('hidden');
      downloadMiniText.textContent = `${active.length} active • ${active[0].progress}%`;
    } else {
      downloadMini.classList.add('hidden');
    }

    if (currentPage === 'descargas') {
      renderDescargasPage(mainFrame, { t, navigate: renderPage });
    }

    if (job?.status === 'completed' && job.extractDir && job.executables?.length > 0) {
      openExeSelectOverlay({
        job,
        onSelected: () => renderPage('biblioteca')
      });
    }
  });

  window.api.on('lightning:url', (rawUrl) => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname === 'launch-game') {
        const gameId = parsed.searchParams.get('id') || parsed.searchParams.get('gameId');
        if (gameId) {
          renderPage('game-detail', { gameId: Number(gameId) });
        }
      } else if (parsed.hostname === 'navigate') {
        const page = parsed.searchParams.get('page');
        if (page) renderPage(page);
      }
    } catch {
      // Ignore malformed protocol URL
    }
  });
}

async function init() {
  wireWindowControls();
  wireNavigation();
  bindOfflineIndicator(offlineIndicator);
  initGamepadNavigation({
    onPrevTab: () => {
      const idx = navButtons.findIndex((b) => b.dataset.page === currentPage);
      const prev = navButtons[(idx - 1 + navButtons.length) % navButtons.length];
      renderPage(prev.dataset.page);
    },
    onNextTab: () => {
      const idx = navButtons.findIndex((b) => b.dataset.page === currentPage);
      const next = navButtons[(idx + 1) % navButtons.length];
      renderPage(next.dataset.page);
    },
    onBack: () => {
      const openModal = document.querySelector('.modal-backdrop, .news-backdrop, .vk-overlay');
      if (openModal && openModal.id !== 'antiscam-overlay') {
        openModal.remove();
      } else if (currentPage === 'game-detail') {
        renderPage('biblioteca');
      } else if (currentPage === 'bypass-detail') {
        renderPage('bypass');
      }
    }
  });
  await initI18n();

  if (window.appLaunchContext?.fromGameShortcut && window.appLaunchContext?.launchGameId) {
    await renderPage('game-detail', { gameId: Number(window.appLaunchContext.launchGameId) });
  } else {
    await renderPage('menuPrincipal');
  }

  let appVersion = window.appConfig?.version || '5.1.0';
  try {
    const version = await window.api.ejecutarAsync('app:get-version');
    if (version) {
      appVersion = version;
      appVersionEl.textContent = `v${version}`;
    }
  } catch {
    appVersionEl.textContent = `v${appVersion}`;
  }

  try {
    const config = await window.api.ejecutarAsync('storage:load');
    if (config && config.antiscamDismissed !== true && !window.appLaunchContext?.fromGameShortcut) {
      // Non-blocking notice only in interactive sessions
      if (document.visibilityState === 'visible') {
        showAntiscamOverlay();
      }
    }
    if (config?.autoCheckUpdates !== false) {
      checkForUpdates(appVersion)
        .then((res) => {
          if (res.updateAvailable) {
            updateIndicator.classList.remove('hidden');
            updateIndicator.style.cursor = 'pointer';
            updateIndicator.addEventListener('click', () => showUpdateSelectorOverlay(res));
          }
        })
        .catch(() => {});
    }
  } catch {
    // Ignore startup non-critical checks
  }

  window.api.send('renderer:ready');
}

window.showNewsOverlay = showNewsOverlay;

init();
