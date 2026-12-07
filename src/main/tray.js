const { Tray, Menu, nativeImage } = require('electron');

// Minimal 16x16 solid blue PNG (valid RGBA PNG) for system tray icon
const DEFAULT_TRAY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVR42mNk+M9Qz0AEYBxVMGoANQAjAwMDw38GBgYA9d4E/0x63dEAAAAASUVORK5CYII=';

function createTray({ getMainWindow, onNavigate, onQuit }) {
  const icon = nativeImage.createFromBuffer(Buffer.from(DEFAULT_TRAY_PNG_BASE64, 'base64'));
  const tray = new Tray(icon);
  tray.setToolTip('Project Lightning');

  const showAndNavigate = (page) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      if (page && onNavigate) onNavigate(page);
    }
  };

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show Project Lightning', click: () => showAndNavigate(null) },
    { type: 'separator' },
    { label: 'Home', click: () => showAndNavigate('menuPrincipal') },
    { label: 'Library', click: () => showAndNavigate('biblioteca') },
    { label: 'Downloads', click: () => showAndNavigate('descargas') },
    { type: 'separator' },
    { label: 'Quit', click: () => onQuit() }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => showAndNavigate(null));
  return tray;
}

module.exports = {
  createTray
};
