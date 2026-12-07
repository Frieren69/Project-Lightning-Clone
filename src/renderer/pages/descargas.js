function formatBytes(bytes = 0) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function openExeSelectOverlay({ job, onSelected }) {
  const existing = document.getElementById('exe-select-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'exe-select-overlay';
  overlay.className = 'modal-backdrop';

  const modal = document.createElement('div');
  modal.className = 'modal-card';

  const heading = document.createElement('h2');
  heading.className = 'modal-title';
  heading.textContent = `Select Executable — ${job.title}`;

  const desc = document.createElement('p');
  desc.className = 'page-description';
  desc.textContent = `Extracted to: ${job.extractDir}`;

  const list = document.createElement('div');
  list.className = 'exe-list';

  if (!job.executables || job.executables.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'game-meta';
    empty.textContent = 'No .exe files were found in the extracted folder.';
    list.appendChild(empty);
  } else {
    for (const exe of job.executables) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exe-option';
      btn.innerHTML = `<span>${exe.name}</span><span class="game-meta">${formatBytes(exe.size)}</span>`;
      btn.addEventListener('click', async () => {
        await window.api.ejecutarAsync('biblioteca:addGame', {
          titulo: job.title,
          install_path: job.extractDir,
          ruta_ejecutable: exe.path,
          instalado: true
        });
        overlay.remove();
        if (onSelected) onSelected(exe);
      });
      list.appendChild(btn);
    }
  }

  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-secondary';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => overlay.remove());
  actions.appendChild(closeBtn);

  modal.append(heading, desc, list, actions);
  overlay.appendChild(modal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

export async function renderDescargasPage(container, { navigate }) {
  const jobs = await window.api.ejecutarAsync('downloads:list');

  container.innerHTML = '';
  const card = document.createElement('section');
  card.className = 'page-card';

  const header = document.createElement('div');
  header.className = 'page-header';
  const title = document.createElement('h1');
  title.className = 'page-title';
  title.textContent = 'Downloads';
  const badge = document.createElement('span');
  badge.className = 'page-badge';
  badge.textContent = `${jobs.length} jobs`;
  header.append(title, badge);

  // New download form
  const form = document.createElement('form');
  form.className = 'download-form';

  const urlInput = document.createElement('input');
  urlInput.type = 'url';
  urlInput.required = true;
  urlInput.className = 'settings-input';
  urlInput.placeholder = 'Paste HTTP/HTTPS direct download URL...';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'settings-input';
  titleInput.placeholder = 'Title (optional)';

  const autoExtractLabel = document.createElement('label');
  autoExtractLabel.className = 'settings-checkbox';
  const autoExtractCb = document.createElement('input');
  autoExtractCb.type = 'checkbox';
  autoExtractCb.checked = true;
  const autoExtractSpan = document.createElement('span');
  autoExtractSpan.textContent = 'Auto-extract ZIP';
  autoExtractLabel.append(autoExtractCb, autoExtractSpan);

  const startBtn = document.createElement('button');
  startBtn.type = 'submit';
  startBtn.className = 'btn-primary';
  startBtn.textContent = 'Start Download';

  form.append(urlInput, titleInput, autoExtractLabel, startBtn);

  const errorBanner = document.createElement('div');
  errorBanner.className = 'feedback-banner feedback-error hidden';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBanner.classList.add('hidden');
    try {
      await window.api.ejecutarAsync('downloads:start', {
        url: urlInput.value.trim(),
        title: titleInput.value.trim(),
        autoExtract: autoExtractCb.checked
      });
      urlInput.value = '';
      titleInput.value = '';
      await renderDescargasPage(container, { navigate });
    } catch (err) {
      errorBanner.textContent = err?.message || 'Failed to start download';
      errorBanner.classList.remove('hidden');
    }
  });

  card.append(header, form, errorBanner);

  const listEl = document.createElement('div');
  listEl.className = 'download-list';
  listEl.id = 'download-jobs-list';

  if (jobs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'state-box empty-state';
    empty.innerHTML = '<h2>No downloads yet</h2><p>Start a direct HTTP/HTTPS download above to see live progress and extraction.</p>';
    listEl.appendChild(empty);
  } else {
    for (const job of jobs) {
      listEl.appendChild(renderJobCard(job, container, navigate));
    }
  }

  card.appendChild(listEl);
  container.appendChild(card);
}

function renderJobCard(job, container, navigate) {
  const row = document.createElement('div');
  row.className = 'download-item';

  const top = document.createElement('div');
  top.className = 'download-item-top';

  const name = document.createElement('strong');
  name.textContent = job.title;

  const status = document.createElement('span');
  status.className = 'page-badge';
  status.textContent = `${job.status} (${job.progress}%)`;

  top.append(name, status);

  const barWrap = document.createElement('div');
  barWrap.className = 'progress-track';
  const barFill = document.createElement('div');
  barFill.className = 'progress-fill';
  barFill.style.width = `${job.progress}%`;
  barWrap.appendChild(barFill);

  const meta = document.createElement('div');
  meta.className = 'game-meta';
  const totalText = job.totalBytes > 0 ? formatBytes(job.totalBytes) : '?';
  const speedText = job.speedBytesPerSec > 0 ? ` • ${formatBytes(job.speedBytesPerSec)}/s` : '';
  meta.textContent = `${job.provider} • ${formatBytes(job.downloadedBytes)} / ${totalText}${speedText}`;

  const actions = document.createElement('div');
  actions.className = 'game-actions';

  if (job.status === 'downloading') {
    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'btn-secondary btn-sm';
    pauseBtn.textContent = 'Pause';
    pauseBtn.addEventListener('click', async () => {
      await window.api.ejecutarAsync('downloads:pause', { id: job.id });
      await renderDescargasPage(container, { navigate });
    });
    actions.appendChild(pauseBtn);
  } else if (job.status === 'paused') {
    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'btn-primary btn-sm';
    resumeBtn.textContent = 'Resume';
    resumeBtn.addEventListener('click', async () => {
      await window.api.ejecutarAsync('downloads:resume', { id: job.id });
      await renderDescargasPage(container, { navigate });
    });
    actions.appendChild(resumeBtn);
  }

  if (job.status === 'downloading' || job.status === 'paused') {
    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'btn-danger btn-sm';
    stopBtn.textContent = 'Stop';
    stopBtn.addEventListener('click', async () => {
      await window.api.ejecutarAsync('downloads:stop', { id: job.id });
      await renderDescargasPage(container, { navigate });
    });
    actions.appendChild(stopBtn);
  }

  if (job.status === 'completed' && job.extractDir) {
    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'btn-primary btn-sm';
    pickBtn.textContent = 'Select Executable';
    pickBtn.addEventListener('click', () => {
      openExeSelectOverlay({
        job,
        onSelected: () => navigate('biblioteca')
      });
    });
    actions.appendChild(pickBtn);
  }

  row.append(top, barWrap, meta, actions);
  if (job.error) {
    const err = document.createElement('p');
    err.className = 'form-error';
    err.textContent = job.error;
    row.appendChild(err);
  }
  return row;
}
