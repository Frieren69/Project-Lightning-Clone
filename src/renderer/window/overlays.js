import { openExeSelectOverlay } from '../pages/descargas.js';

export function showAntiscamOverlay() {
  if (document.getElementById('antiscam-overlay')) return;

  const overlay = document.createElement('div');
  overlay.id = 'antiscam-overlay';
  overlay.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = 'Freeware Notice';

  const body = document.createElement('p');
  body.className = 'page-description';
  body.textContent =
    'Project Lightning is free and open-source software. If you paid for this application, you were scammed.';

  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-primary';
  closeBtn.disabled = true;

  let remaining = 3;
  closeBtn.textContent = `Continue (${remaining}s)`;
  const timer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(timer);
      closeBtn.disabled = false;
      closeBtn.textContent = 'Continue';
    } else {
      closeBtn.textContent = `Continue (${remaining}s)`;
    }
  }, 1000);

  closeBtn.addEventListener('click', async () => {
    clearInterval(timer);
    await window.api.ejecutarAsync('storage:save', { key: 'antiscamDismissed', value: true });
    overlay.remove();
  });

  actions.appendChild(closeBtn);
  modal.append(heading, body, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

const NEWS_FEED_URL = 'https://gist.githubusercontent.com/LightnigFast/6bed7658352076c6d9a372335e63f091/raw/noticias.json';

const SAMPLE_NEWS = [
  {
    title: 'Project Lightning v5.1.0 Clean-Room',
    summary: 'Full desktop shell, SQLite library, download engine, and controller navigation active.'
  },
  {
    title: 'Controller & DualSense Support',
    summary: 'Use LB/RB (or L1/R1) to switch tabs and D-Pad/Stick to navigate cards.'
  },
  {
    title: 'Multi-Language Support',
    summary: 'Switch between 7 languages including RTL Arabic in Settings.'
  }
];

export async function showNewsOverlay() {
  if (document.getElementById('news-screen')) return;

  let items = SAMPLE_NEWS;
  try {
    if (navigator.onLine) {
      const res = await fetch(`${NEWS_FEED_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const remote = await res.json();
        if (Array.isArray(remote) && remote.length > 0) {
          items = remote.map((n) => ({
            title: n.title || 'Update',
            summary: n.description || n.summary || ''
          }));
        }
      }
    }
  } catch {
    // Fall back to SAMPLE_NEWS when offline
  }

  let index = 0;
  const overlay = document.createElement('div');
  overlay.id = 'news-screen';
  overlay.className = 'news-backdrop';

  const card = document.createElement('div');
  card.className = 'modal-card';

  const header = document.createElement('div');
  header.className = 'page-header';
  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.style.marginBottom = '0';
  heading.textContent = 'News & Updates';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-secondary btn-sm';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => overlay.remove());
  header.append(heading, closeBtn);

  const slideTitle = document.createElement('h3');
  slideTitle.style.margin = '14px 0 8px';
  const slideBody = document.createElement('p');
  slideBody.className = 'page-description';

  const renderSlide = () => {
    const item = items[index];
    slideTitle.textContent = `${item.title} (${index + 1}/${items.length})`;
    slideBody.textContent = item.summary;
  };
  renderSlide();

  const nav = document.createElement('div');
  nav.className = 'modal-actions';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn-secondary btn-sm';
  prevBtn.textContent = 'Previous';
  prevBtn.addEventListener('click', () => {
    index = (index - 1 + items.length) % items.length;
    renderSlide();
  });

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn-primary btn-sm';
  nextBtn.textContent = 'Next';
  nextBtn.addEventListener('click', () => {
    index = (index + 1) % items.length;
    renderSlide();
  });

  nav.append(prevBtn, nextBtn);
  card.append(header, slideTitle, slideBody, nav);
  overlay.appendChild(card);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

export function showInstallerOverlay({ title = 'Game Setup', onInstalled }) {
  if (document.getElementById('installer-overlay')) return;

  const overlay = document.createElement('div');
  overlay.id = 'installer-overlay';
  overlay.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = `Finish Installation — ${title}`;

  const desc = document.createElement('p');
  desc.className = 'page-description';
  desc.textContent =
    'Run the repack setup executable, then select the final installation folder to scan for the game executable.';

  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const pickFolderBtn = document.createElement('button');
  pickFolderBtn.type = 'button';
  pickFolderBtn.className = 'btn-primary';
  pickFolderBtn.textContent = 'Select Install Folder';
  pickFolderBtn.addEventListener('click', async () => {
    const dir = await window.api.ejecutarAsync('dialog:openDirectory');
    if (!dir) return;
    const executables = await window.api.ejecutarAsync('downloads:scanInstallFolder', { path: dir });
    overlay.remove();
    openExeSelectOverlay({
      job: { title, extractDir: dir, executables },
      onSelected: onInstalled
    });
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => overlay.remove());

  actions.append(cancelBtn, pickFolderBtn);
  modal.append(heading, desc, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

export function showUpdateSelectorOverlay({ latestVersion, releaseUrl, assets = [] }) {
  if (document.getElementById('update-selector-overlay')) return;

  const overlay = document.createElement('div');
  overlay.id = 'update-selector-overlay';
  overlay.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = `Update Available (${latestVersion})`;

  const list = document.createElement('div');
  list.className = 'exe-list';

  const linuxAssets = assets.filter((a) => /\.(AppImage|deb|rpm)$/i.test(a.name || ''));
  const displayAssets = linuxAssets.length > 0 ? linuxAssets : assets;

  for (const asset of displayAssets.slice(0, 6)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'exe-option';
    btn.textContent = asset.name;
    btn.addEventListener('click', () => {
      if (asset.browser_download_url) {
        window.api.ejecutar('abrirLink', asset.browser_download_url);
      }
      overlay.remove();
    });
    list.appendChild(btn);
  }

  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const openReleaseBtn = document.createElement('button');
  openReleaseBtn.type = 'button';
  openReleaseBtn.className = 'btn-primary';
  openReleaseBtn.textContent = 'Open Release Page';
  openReleaseBtn.addEventListener('click', () => {
    if (releaseUrl) window.api.ejecutar('abrirLink', releaseUrl);
    overlay.remove();
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-secondary';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => overlay.remove());

  actions.append(closeBtn, openReleaseBtn);
  modal.append(heading, list, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}
