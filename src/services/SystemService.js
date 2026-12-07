const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');

class SystemService {
  constructor({ shell, getMainWindow }) {
    this.shell = shell;
    this.getMainWindow = getMainWindow;
  }

  dispatch(action, ...args) {
    const win = this.getMainWindow ? this.getMainWindow() : null;

    switch (action) {
      case 'cerrarVentana':
        if (win && !win.isDestroyed()) win.close();
        return { ok: true };
      case 'minimizarVentana':
        if (win && !win.isDestroyed()) win.minimize();
        return { ok: true };
      case 'maximizarVentana':
        if (win && !win.isDestroyed()) {
          if (win.isMaximized()) win.unmaximize();
          else win.maximize();
        }
        return { ok: true };
      case 'abrirLink':
        return this.openExternalUrl(args[0], ['https:', 'http:']);
      case 'abrirURI':
        return this.openExternalUrl(args[0], ['https:', 'http:', 'steam:', 'lightning:']);
      case 'mostrarEnCarpeta':
        return this.showInFolder(args[0]);
      case 'abrirExplorador':
        return this.openFolder(args[0]);
      case 'abrirEjecutable':
        return this.launchExecutable(args[0], args[1]);
      case 'abrirAdministrador':
        return this.openTaskManager();
      default:
        return { ok: false, error: `Unknown system action: ${action}` };
    }
  }

  openExternalUrl(target, allowedProtocols = ['https:', 'http:']) {
    if (typeof target !== 'string' || !target.trim()) {
      return { ok: false, error: 'Invalid URL' };
    }
    try {
      const parsed = new URL(target);
      if (!allowedProtocols.includes(parsed.protocol)) {
        return { ok: false, error: `Blocked protocol: ${parsed.protocol}` };
      }
      this.shell.openExternal(target);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Malformed URL' };
    }
  }

  showInFolder(targetPath) {
    if (typeof targetPath !== 'string' || !targetPath.trim()) {
      return { ok: false, error: 'Invalid path' };
    }
    if (!fs.existsSync(targetPath)) {
      return { ok: false, error: 'Path does not exist' };
    }
    this.shell.showItemInFolder(targetPath);
    return { ok: true };
  }

  async openFolder(folderPath) {
    if (typeof folderPath !== 'string' || !folderPath.trim()) {
      return { ok: false, error: 'Invalid folder path' };
    }
    if (!fs.existsSync(folderPath)) {
      return { ok: false, error: 'Folder does not exist' };
    }
    const err = await this.shell.openPath(folderPath);
    return err ? { ok: false, error: err } : { ok: true };
  }

  openTaskManager() {
    if (process.platform === 'win32') {
      exec('taskmgr');
      return { ok: true };
    }
    if (process.platform === 'darwin') {
      exec('open -a "Activity Monitor"');
      return { ok: true };
    }
    exec('gnome-system-monitor || xfce4-taskmanager || xterm -e top');
    return { ok: true };
  }

  launchExecutable(exePath, cwd, { onExit } = {}) {
    if (typeof exePath !== 'string' || !exePath.trim()) {
      return { ok: false, error: 'Executable path is required' };
    }
    if (!fs.existsSync(exePath)) {
      return { ok: false, error: `Executable not found: ${exePath}` };
    }
    const workingDir = cwd && fs.existsSync(cwd) ? cwd : path.dirname(exePath);
    const startedAt = Date.now();
    const child = spawn(exePath, [], {
      cwd: workingDir,
      detached: true,
      stdio: 'ignore'
    });
    if (typeof onExit === 'function') {
      child.once('exit', (code) => {
        const durationSeconds = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
        try {
          onExit({ code, durationSeconds });
        } catch {
          // Ignore callback errors after exit
        }
      });
    }
    child.unref();
    return { ok: true, pid: child.pid };
  }
}

module.exports = {
  SystemService
};
