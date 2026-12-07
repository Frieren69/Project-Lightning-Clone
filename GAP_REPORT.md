# Project Lightning — Gap Report (`SPEC.md` vs. Current Codebase)

> **Audited Project:** `C:\Users\Bishal\projects\my-reimpl`
> **Specification:** `C:\Users\Bishal\projects\my-reimpl\SPEC.md`
> **Test Verification (Post-Fix):**
> - `npm test` (`node --test tests/*.test.js`): **30/30 passed** (zero warnings).
> - `npm run test:smoke` (`node scripts/smoke-test.js`): **Passed** (`Smoke test passed: Electron booted, loaded renderer, and completed IPC handshake.`).

---

## 1. Architecture, Packaging & Entry Points

### 1.1 `package.json` & Renderer Module Config — **DONE** (clean-room runtime)
* **Project Files:** `package.json`, `src/renderer/package.json`
* **Status:** Added `"type": "commonjs"` to `package.json` and `{"type": "module"}` to `src/renderer/package.json` so Node executes CJS main modules and ESM renderer modules with zero warnings. Uses built-in `node:sqlite` (`DatabaseSync`) instead of `better-sqlite3`.

### 1.2 Main Process Entry & Lifecycle — **DONE**
* **Project Files:** `src/main/main.js`, `scripts/smoke-test.js`
* **Status:**
  * `scripts/smoke-test.js` now isolates `--user-data-dir` in a temporary directory and cleans up on exit (`npm run test:smoke` passes).
  * `src/main/main.js` parses `lightning://launch-game?id=<id>` into `--from-game-shortcut` and `--launch-game-id`, disables `context-menu` when `app.isPackaged`, and implements `get-app-version`, `descargar-e-instalar`, `fs-*` sync IPCs, `app:getDefaultDownloadPath`, `app:getPlatform`, `app:openExternal`, and `onlinefix:download`.

### 1.3 Preload Bridge — **DONE**
* **Project File:** `src/main/preload.js`
* **Status:** Exposes `window.api`, `window.appLaunchContext`, `window.appConfig` (`version`, `platform`, `getVersion()`, `instalarActualizacion()`), `window.nodeFs` (`existsSync`, `mkdirSync`, `readdirSync`, `readFileSync`, `statSync`), and `window.nodePath` (`join`, `parse`, `basename`, `dirname`, `extname`).

---

## 2. Core Modules & Workflows

### 2.1 Local Library & Session Database — **DONE**
* **Project Files:** `src/main/biblioteca-db.js`, `src/main/biblioteca-ipc.js`, `tests/biblioteca-db.test.js`
* **Status:** All 6 SQLite tables implemented; `biblioteca:launchJuego` attaches an `onExit` listener via `SystemService.launchExecutable()` to automatically close the `sesiones` row and update `playtime_seconds`. Added `biblioteca:getJuegoPorIGDB`, `biblioteca:deleteInstallFiles`, `biblioteca:createLauncherShortcut`, `biblioteca:restoreJuegoMedia`, `biblioteca:getCachedFuentes`, and `biblioteca:refreshStaleFuentesCache`.

### 2.2 System Service — **DONE** (safe scope)
* **Project Files:** `src/services/SystemService.js`, `tests/system-service.test.js`
* **Status:** Implements `cerrarVentana`, `minimizarVentana`, `maximizarVentana`, `abrirLink`, `abrirURI`, `mostrarEnCarpeta`, `abrirExplorador`, `abrirEjecutable` (with `onExit` tracking), and `abrirAdministrador` (`taskmgr` / Activity Monitor / Linux system monitor). *(Note: `reiniciarSteam` / `taskkill steam.exe` is intentionally omitted.)*

### 2.3 Download Provider Detection & Manager — **PARTIAL** (native/bundled runtimes omitted)
* **Project Files:** `src/main/download-providers.js`, `src/main/download-manager.js`, `src/main/downloads/managers/*`, `tests/provider-managers.test.js`
* **Status:**
  * `detectDownloadProvider()` and `DownloadManager` (streaming, `Range` pause/resume, stop, telemetry) are **DONE**.
  * `gofile-manager.js`, `buzzheavier-manager.js`, `catbox-manager.js`, and `hoster-fallbacks.js` (`resolveRootz`, `resolveMegadb`, `resolveAnkergames` with `HEAD` redirect + `Content-Disposition` probing) are **DONE**.
  * `torrent-manager.js` remains **PARTIAL** (parses `magnet:?` URIs; proprietary `lightning-torrent-engine.node` + `lightning_torrent_bridge.dll` native binaries and embedded Python/Playwright Chromium are intentionally not bundled).

### 2.4 Archive Extraction & Executable Scanner — **DONE** (with external 7-Zip fallback)
* **Project Files:** `src/main/extract-worker.js`, `tests/extract-worker.test.js`
* **Status:** Supports `.zip` via `extract-zip` and `.rar` / `.7z` via `find7zBinary()` (`7z.exe`/`7zz` when available on host or `resources/binaries/`), plus `scanInstallFolder()`.

### 2.5 Fixes / Patch Application — **DONE**
* **Project File:** `src/main/fixes-ipc.js`
* **Status:** `fixes:apply` accepts either `{ url, destinationDir }` or `{ appid, destinationDir }` (resolved via `nexus-api.js`) and extracts `.zip`, `.rar`, or `.7z` via `extractArchive()`.

### 2.6 Cover Art Cache, HID Worker & Core Services — **DONE**
* **Project Files:** `src/main/bypass-ipc.js`, `src/main/hid-input-worker.js`, `src/main/storage-service.js`, `src/main/i18n-service.js`, `src/main/network-status.js`, `src/main/nexus-api.js`, `src/main/tray.js`
* **Status:** All implemented and verified by `npm test`.

### 2.7 Steam Manifest / Plugin Manager — **PARTIAL** (intentional boundary)
* **Project Files:** `src/main/lightningtools-ipc.js`, `tests/lightningtools-ipc.test.js`
* **Status:** Local Steam path verification, AppID `.lua` add/remove, file import, and plugin clearing are **DONE**; remote manifest-repo fetching (`ManifestHub`, etc.) is intentionally not implemented.

---

## 3. Renderer UI, Pages & Shared Scripts

* **Shell & Overlays (`src/renderer/window/index.html`, `main-window.js`, `overlays.js`, `styles.css`):** **DONE**
* **Core Pages (`menuPrincipal.js`, `biblioteca.js`, `game-detail.js`, `game-modal.js`, `descargas.js`, `ajustes.js`, `lightningtools.js`, `instant-gaming.js`):** **DONE**
* **Nexus (`src/renderer/pages/nexus.js`):** **DONE** — Manages `fuentes` in SQLite and includes **Browse Catalog** to fetch/display remote JSON catalog entries and add them to the library.
* **Bypass (`src/renderer/pages/bypass.js`, `bypass-detail.js`) & Online-Fix (`src/renderer/pages/online-fix.js`):** **DONE** (clean-room scope — Bypass supports configurable `bypassCatalogUrl` with local fallback; Online-Fix supports picking an installed game from `biblioteca:listGames` or browsing a folder).
* **Shared Scripts (`src/renderer/scripts/*`):** `i18n.js`, `igdb.js`, `supabaseClient.js`, `updateChecker.js`, `offline.js`, `gamepad.js`, `controllerLayout.js`, and `virtual-keyboard.js` are all **DONE** (user-configurable credentials in Settings/`localStorage`, no hardcoded third-party keys).
