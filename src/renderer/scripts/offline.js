export function bindOfflineIndicator(indicatorEl) {
  if (!indicatorEl) return;

  const setOffline = (isOffline) => {
    indicatorEl.classList.toggle('hidden', !isOffline);
  };

  window.addEventListener('online', () => setOffline(false));
  window.addEventListener('offline', () => setOffline(true));

  if (window.api?.on) {
    window.api.on('network:status-changed', ({ online }) => {
      setOffline(!online);
    });
  }
}
