# Project Lightning (V5 / v5.1.0) — Reverse-Engineered Specification

> **Target Inspected:** `C:\Users\Bishal\AppData\Roaming\ProjectLightningV5`
> **Note:** This document describes the observed architecture, modules, interfaces, and dependencies of the shipped application for clean-room specification purposes. No implementation code is included.

---

## 1. High-Level Architecture & Entry Points

### 1.1 Runtime & Packaging Overview
Project Lightning (`project-lightning-v2` / `project-lightning-data`, version `5.1.0`, author `ByDraXx`) is a 64-bit Windows **Electron** desktop application (`electron@40.1.0`, Chromium + Node.js) packaged with an Inno Setup uninstaller (`unins000.exe`) and an ASAR application bundle (`resources/app.asar`).

The application combines:
1. **Electron Main Process (`src/main/main.js`)**: Window lifecycle, system tray, custom `lightning://` protocol handling, IPC routing, download orchestration, archive extraction, Steam/fix utilities, and worker/native-addon supervision.
2. **Preload Bridge (`src/main/preload.js`)**: Exposes a restricted `contextIsolation: true` API surface (`window.api`, `window.appLaunchContext`, `window.nodeFs`, `window.nodePath`, `window.appConfig`) to the renderer.
3. **Electron Renderer (`src/renderer/window/index.html` + `main-window.js`)**: Multi-page single-window shell with a custom frameless titlebar, top navigation bar, gamepad/DualSense navigation layer, global download overlay, and 8 primary views.
4. **Worker Threads & Native/External Subsystems**:
   - **Extraction Worker (`src/main/extract-worker.js`)**: Offloads archive extraction (`7z.exe` / `7zz`, `extract-zip`, `node-unrar-js`).
   - **HID Input Worker (`src/main/hid-input-worker.js`)**: Polls Sony DualSense/DualShock controllers (`vendorId === 1356`, `node-hid`) on a `worker_threads` thread and forwards raw HID reports to the renderer.
   - **Native Torrent Engine (`resources/torrent-engine/win32-x64/lightning-torrent-engine.node` + `lightning_torrent_bridge.dll`)**: N-API native addon bridging to a 64-bit native torrent library exporting 23 `ht_*` functions.
   - **Embedded Python + Playwright + Chromium (`resources/binaries/win/python/`, `resources/scripts/python/`, `resources/browsers/`)**: Used by hoster-specific download resolvers/scrapers (`ankergames_scraper.py`, `bzzhr_cookie_scraper.py`, `megadb_direct_scraper.py`).

### 1.2 Entry Points
| Layer | Entry Point | Behavior |
| :--- | :--- | :--- |
| **Native Executable** | `Project Lightning.exe` (`213,695,488` bytes, PE32+) | Standard Electron binary; boots V8/Chromium and loads `resources/app.asar`. |
| **Main Process** | `src/main/main.js` (declared via `package.json` `"main"`) | On Linux, sets `ELECTRON_DISABLE_SANDBOX=1` and appends `--no-sandbox`, `--disable-gpu-sandbox`, `--disable-dev-shm-usage`. Registers `lightning://` protocol client, parses `process.argv` for `lightning://` URLs, and on `app.whenReady()` registers IPC modules (`registrarBibliotecaIPC`, `registrarBypassIPC`, `registrarFixesIPC`, `registrarLightningToolsIPC`), loads i18n, calls `createWindow()`, creates the system tray (`createTray()`), and flushes queued `lightning://` URLs (`flushLightningQueue()`). |
| **Preload Script** | `src/main/preload.js` | Reads `--from-game-shortcut=true` and `--launch-game-id=<id>` from `process.argv` and exposes `window.api`, `window.appLaunchContext`, `window.nodeFs`, `window.nodePath`, `window.appConfig`. |
| **Renderer Shell** | `src/renderer/window/index.html` → `main-window.js` (`type="module"`) | Renders the titlebar, navigation bar, overlays, and dynamically loads page HTML/CSS/JS into `#main-frame`. Signals readiness via `renderer:ready`. |

---

## 2. Core Modules & Data Flow

### 2.1 Main-Process Modules (`src/main/`)
* **`main.js` (`134,932` bytes)**:
  * **Window & Tray Management**: Creates a `1280×720` (`minWidth: 1280`, `minHeight: 720`) frameless `BrowserWindow` (`titleBarStyle: 'hidden'`, `nodeIntegration: false`, `contextIsolation: true`, `webSecurity: false`). In packaged builds (`app.isPackaged`), disables DevTools (`devtools-opened`, `F12`, `Ctrl+Shift+I/C`, `Cmd+Option+I`) and context menus. On Windows, closing the window minimizes to the system tray instead of quitting.
  * **Download & Extraction Pipeline**: Orchestrates `downloads:start`, `downloads:pause`, `downloads:resume`, `downloads:stop`, `downloads:scanInstallFolder`, `downloads:validate`, and `onlinefix:download`.
  * **Auto-Updater & Settings**: Handles `descargar-e-instalar`, `storage:save`, `storage:load`, `i18n:change-language`, `network:check`, `network:start-monitoring`, `network:stop-monitoring`, and file/directory dialogs (`dialog:openFile`, `dialog:openDirectory`, `dialog:openImage`).
  * **System Action Dispatcher (`accion-sistema`)**: Delegates window/OS actions (`cerrarVentana`, `minimizarVentana`, `maximizarVentana`, `abrirLink`, `abrirURI`, `abrirEjecutable`, `mostrarEnCarpeta`, `abrirExplorador`, `abrirAdministrador`, `reiniciarSteam`) to `src/services/SystemService.js`.
* **`biblioteca-ipc.js` (`84,860` bytes)**:
  * Manages the local game library, play-time sessions, custom categories, and external catalog sources (`fuentes`) backed by SQLite (`biblioteca.db` via `better-sqlite3`).
  * Handles `biblioteca:*` IPC channels (CRUD for games/sources/categories, session tracking `iniciarSesion`/`cerrarSesion`, launching games `launchJuego`, desktop shortcut creation `createLauncherShortcut`, media restoration `restoreJuegoMedia`, and disk verification `verifyDownloadPath`).
* **`download-providers.js` (`7,632` bytes) & `src/main/downloads/managers/`**:
  * `detectDownloadProvider(url)` classifies URLs into: `torrent` (`magnet:` or `.torrent`), `rootz` (`rootz.so`), `buzzheavier` (`buzzheavier.com`, `bzzhr.co`, `bzzhr.to`, `fuckingfast.net`), `megadb` (`megadb.net`, `megadb.xyz`), `ankergames` (`ankergames.net`), `catbox` (`files.catbox.moe`, `catbox.moe`), or `gofile` (default fallback).
  * Each manager resolves direct download URLs/cookies/headers:
    - `gofile-manager.js`, `buzzheavier-manager.js`, `rootz-manager.js`, `catbox-manager.js`, `megadb-manager.js`, `ankergames-manager.js`
    - `buzzheavier-cookie-bridge.js`, `python-resolver.js`, `playwright-paths.js` (bridge to embedded Python + Playwright Chromium for JS/cookie-gated hosters).
  * `torrent-manager.js` & `torrent-native-service.js`: Loads `lightning-torrent-engine.node` and invokes `torrentInitialize(0)`, `torrentRequest(method, jsonParams)`, and `torrentShutdown()`.
* **`extract-worker.js` (`19,746` bytes)**:
  * Runs archive extraction off the main thread using `7z.exe`/`7zz`, `extract-zip`, or `node-unrar-js`.
* **`fixes-ipc.js` (`13,113` bytes)**:
  * Handles `fixes:apply` — fetches fix/crack metadata via `nexus-api.js` (Cloudflare Worker/Pages), downloads fix archives, detects archive format by magic bytes (ZIP `50 4B`, RAR `52 61 72 21 1A`, etc.), and extracts into `destinationDir` using `7z.exe`.
* **`bypass-ipc.js` (`7,564` bytes)**:
  * Handles `bypass:coversRoot`, `bypass:getGameCover`, `bypass:cacheGameCover` — caches cover art (`nexus_cover.*` / `library_600x900.*`) on disk under `%LOCALAPPDATA%\Project_Lightning\gamesImages` (Windows) or `userData/gamesImages` (Linux/macOS).
* **`lightningtools-ipc.js` (`14,053` bytes)**:
  * Handles `lightningtools:addAppId`, `lightningtools:importFiles`, `lightningtools:removeAppId` (plus `main.js` handlers `lightningtools:verifySteamPath`, `lightningtools:clearPlugins`, `lightningtools:downloadAndInstall`) — downloads Steam app manifests/Lua/plugin files from configured GitHub manifest repositories and manages Steam plugin directories (including closing/restarting Steam via `tasklist`/`taskkill` on Windows).
* **`hid-input-worker.js` (`3,463` bytes)**:
  * Worker thread polling `HID.devices()` every `1500 ms` for Sony devices (`vendorId === 1356`, `usagePage !== 65280`), streaming raw input buffers (`type: 'input'`) and connection state (`connected`/`disconnected`) to `main.js`, which forwards `mando-nativo-status` and input events to `mainWindow.webContents`.
* **`network-status.js` (`1,384` bytes) & `nexus-api.js` (`3,549` bytes)**:
  * Connectivity monitoring and resilient multi-mirror `fetchNexusApi` / `fetchNexusJson` with retry on `402/403/404/405/408/425/429/5xx` or quota-limit text.

### 2.2 Renderer Modules (`src/renderer/`)
* **Shell (`window/index.html`, `window/main-window.js`)**: Manages page routing into `#main-frame`, global overlays (Download Manager, Executable Selector, Manual Installer Prompt, Anti-Scam Notice, Linux Update Selector, News Carousel), footer version display, and gamepad hint bar.
* **Pages (`src/renderer/pages/`)**:
  1. `menuPrincipal` (`menuPrincipal.js`, `noticias.js`): Home dashboard and FC26-style news carousel.
  2. `nexus` (`nexus.js`): External source/catalog browser and one-click source/game integration.
  3. `biblioteca` (`biblioteca.js`, `172,487` bytes): Local game library, custom categories, play-time tracking, cover art, and game launching.
  4. `game-detail` (`game-detail.js`): Detailed game view, download triggers, and executable selection.
  5. `instant-gaming` (`instant-gaming.js`): Storefront/deals view (external links to `instant-gaming.com` opened in default browser via `setWindowOpenHandler`).
  6. `lightningtools` (`lightningtools.js`): Steam AppID manifest/plugin manager.
  7. `bypass` & `bypass-detail` (`bypass.js`, `bypass-detail.js`): Bypass catalog (Denuvo, EA, PlayStation, Rockstar Games, Ubisoft, Other games) and per-title instructions/assets.
  8. `online-fix` (`online-fix.js`): Online-fix search and download/apply workflow.
  9. `descargas` (`descargas.js`): Download queue and history view.
  10. `ajustes` (`ajustes.js`): Language selection (`en`, `es`, `fr`, `de`, `pt`, `ru`, `ar`), IGDB credentials, download path, and app preferences.
* **Shared Scripts (`src/renderer/scripts/`)**: `i18n.js`, `gamepad.js` (`71,176` bytes), `controllerLayout.js`, `virtual-keyboard.js`, `igdb.js`, `nexus-api.js`, `supabaseClient.js`, `offline.js`, `updateChecker.js`.

### 2.3 Data Flow Summary
1. **Renderer → Main (IPC)**: UI actions call `window.api.ejecutarAsync(channel, payload)` (`ipcRenderer.invoke`) or `window.api.ejecutar(fnName, ...args)` (`ipcRenderer.send('accion-sistema', ...)`).
2. **Download Flow**:
   `Renderer` → `downloads:start` (`main.js`) → `detectDownloadProvider(url)` → Provider Manager (HTTP/HTMX/API or Python+Playwright scraper or `TorrentNativeService` → `lightning-torrent-engine.node` → `lightning_torrent_bridge.dll`) → `extract-worker.js` / `7z.exe` → `biblioteca-ipc.js` (records `install_path`, `instalado`, `ruta_ejecutable` in `biblioteca.db`).
3. **Main → Renderer (Push Events)**: Main pushes progress, download status, `mando-nativo-status`, and `fix:download-progress` to `mainWindow.webContents`.
4. **Protocol Flow**: OS invokes `Project Lightning.exe lightning://<action>?...` → `main.js` queues URL (`pendingLightningUrls`) → waits for `renderer:ready` → `processLightningUrl()` dispatches action (e.g., `launch-game`, adding Nexus source).

---

## 3. UI Layout, CLI Flags, Inputs, Outputs & File/Config Formats

### 3.1 UI Layout (`src/renderer/window/index.html`)
* **Window Chrome**: `1280×720` minimum, `titleBarStyle: 'hidden'`, custom `#titlebar` with drag region and `#min-btn`, `#max-btn`, `#close-btn`.
* **Top Navigation (`nav.cabecera`)**: `LB` / `RB` controller bumper hints flanking 8 navigation buttons:
  `menuPrincipal` | `nexus` | `biblioteca` | `instant-gaming` | `lightningtools` | `bypass` | `online-fix` | `ajustes`.
* **Status Indicators**: `#offline-indicator` (red/offline banner) and `#update-indicator` (green update-available banner).
* **Main Content (`main#main-frame`)**: Hosts the active page's HTML/CSS/JS.
* **Global Overlays**:
  * `#download-overlay` & `#download-mini` (floating circular progress ring + network/disk speed telemetry, pause/stop, queue list).
  * `#exe-select-overlay` (post-extraction executable picker).
  * `#installer-overlay` (prompts user to run repack setup executable and select final install folder).
  * `#antiscam-overlay` (freeware warning with Discord link and countdown close button).
  * `#update-selector-overlay` (Linux `.AppImage`/`.deb`/`.rpm` package selector).
  * `#news-screen` (fullscreen news overlay with blurred backdrop and card carousel).
* **Footer & Controller Bar**: `#pie-pagina` (credits + `#app-version`) and `#gamepad-hint-bar` (Accept / Back / Move button hints).

### 3.2 CLI Flags & Custom Protocol
* **Custom URI Protocol**: `lightning://` (registered via `registerLightningProtocolClient()`, parsed from `process.argv` via `extractLightningUrlFromArgs(process.argv)`).
  * Observed action: `lightning://launch-game?id=<gameId>` (also accepts `gameId=`).
* **Internal Renderer `additionalArguments` (Main → Preload)**:
  * `--from-game-shortcut=true|false`
  * `--launch-game-id=<id>`
* **Linux Chromium Switches (applied in `main.js`)**: `--no-sandbox`, `--disable-gpu-sandbox`, `--disable-dev-shm-usage` (plus `ELECTRON_DISABLE_SANDBOX=1`).

### 3.3 Storage, Config & File Formats
| File / Path | Format | Purpose |
| :--- | :--- | :--- |
| `%APPDATA%\<userData>\config.json` | JSON | Persistent application settings (language, download path, UI/app preferences via `storage:save`/`storage:load` and `electron-store` fallback). |
| `%APPDATA%\<userData>\biblioteca.db` | SQLite 3 (`better-sqlite3`) | Local library database with 6 tables: `juegos` (games, IGDB/Steam IDs, playtime, paths, install state), `sesiones` (play sessions), `fuentes` (Nexus sources), `preferencias_biblioteca`, `categorias_personalizadas`, and `juegos_categorias_personalizadas`. |
| `%LOCALAPPDATA%\Project_Lightning\gamesImages\` (Win) / `<userData>/gamesImages/` (Linux/macOS) | Image cache (`nexus_cover.*`, `library_600x900.*`) | Cached game cover art managed by `bypass-ipc.js`. |
| `src/locales/{ar,de,en,es,fr,pt,ru}.json` | JSON | Localization dictionaries for both main and renderer processes. |
| Browser `localStorage` | Key-value JSON | Stores `igdb-personal-credentials` (`clientId`, `clientSecret`) in renderer (`igdb.js`). |
| `resources/scripts/python/__pycache__/` | `.pyc` | Compiled Python bytecode cache alongside `.py` scrapers. |

---

## 4. External Dependencies & System APIs

### 4.1 NPM & Native Addons (`package.json` + `app.asar.unpacked`)
* **Core**: `electron@40.1.0`, `electron-winstaller@5.4.0`
* **Database & Storage**: `better-sqlite3@12.6.2` (native `.node` addon), `@supabase/supabase-js@^2.95.3`
* **Archives**: `7zip-bin@^5.2.0` (plus bundled `resources/binaries/win/7z.exe`, `7z.dll`, `zstd.exe`, and `resources/binaries/mac/7zz`), `extract-zip@^2.0.1`, `node-unrar-js@^2.0.2`, `lzma-native@8.0.6`
* **Torrents & P2P**: `magnet-uri@^7.0.7`, `parse-torrent@^11.0.19`, `node-datachannel` (`node_datachannel.node` in `app.asar.unpacked`), plus custom native addon `lightning-torrent-engine.node` + `lightning_torrent_bridge.dll`
* **Hardware Input**: `node-hid@^3.3.0` (native `.node` addon for Sony HID gamepads)

### 4.2 Embedded Runtimes & Binaries (`resources/`)
* **Python 3.13** (`resources/binaries/win/python/python.exe`, `python313.dll`) with `playwright` (`driver/node.exe` `92.5 MB`)
* **Chromium** (`resources/browsers/chromium-1234/chrome-win64/chrome.exe` + `chrome.dll` `297.9 MB`, `chromium_headless_shell-1234/chrome-headless-shell.exe` `211.2 MB`)
* **Compression**: `7z.exe`, `7z.dll`, `zstd.exe` (Windows); `7zz` (macOS/Linux)

### 4.3 External Network APIs & Endpoints
* **Nexus API / Mirrors** (`src/main/nexus-api.js`, `src/renderer/scripts/nexus-api.js`):
  * `https://nexus-images.pages.dev/api`, `https://nexus-images-2.pages.dev/api`, `https://nexus-worker-mirror.pages.dev/api`
  * `https://nexus-links-server.vercel.app/api/get-url` (`NEXUS_ADD_SOURCE_API` in `main.js`)
* **Supabase** (`src/renderer/scripts/supabaseClient.js`):
  * `https://ephvhsrstwtlgovrfzea.supabase.co` (with publishable key `sb_publishable_StOyd2rKzoHvCGiY9iv9_Q_RKb2SHDI`)
* **IGDB / Twitch OAuth** (`src/renderer/scripts/igdb.js`):
  * `https://api.igdb.com/v4` and `https://id.twitch.tv/oauth2/token`
* **GitHub Releases & Manifest Repos**:
  * Auto-updater: `https://api.github.com/repos/LightnigFast/Project-Lightning/releases/latest` (`updateChecker.js`)
  * Manifests (`lightningtools-ipc.js`): `LightnigFast/ProjectLightningManifests`, `SPIN0ZAi/SB_manifest_DB`, `dvahana2424-web/sojogamesdatabase1`, `hammerwebsite12/sojogames2`, `SteamAutoCracks/ManifestHub`
* **File Hosters**: `gofile`, `buzzheavier.com` / `bzzhr.co` / `bzzhr.to` / `fuckingfast.net`, `megadb.net` / `megadb.xyz`, `rootz.so`, `ankergames.net`, `catbox.moe` / `files.catbox.moe`, `instant-gaming.com`.

### 4.4 Windows System APIs
* `lightning_torrent_bridge.dll` imports (`inspect_pe_imports`): `KERNEL32.dll` (164), `WS2_32.dll` (43), `ADVAPI32.dll` (16), `CRYPT32.dll` (9), `USER32.dll` (3), `MSWSOCK.dll` (2), `IPHLPAPI.DLL` (2).
* `lightning-torrent-engine.node` imports (`inspect_pe_imports`): all 23 `ht_*` exports from `lightning_torrent_bridge.dll`, plus `KERNEL32.dll`, `ntdll.dll`, `bcryptprimitives.dll`, `VCRUNTIME140.dll`, and Windows CRT API sets.
* OS Process/Shell calls in `SystemService.js` & `main.js`: `taskmgr`, `tasklist /FI "IMAGENAME eq steam.exe"`, `taskkill /f /im steam.exe`, `shell.openExternal`, `shell.openPath`, `shell.showItemInFolder`.

---

## 5. Supporting REA Evidence & Unknowns / Limitations

### 5.1 REA Evidence Index
| Finding | REA Operation | Evidence ID |
| :--- | :--- | :--- |
| Full directory inventory (`3,938` files, `644` dirs, `ProjectLightningV5`) | `inspect_artifact` + `inspect_analysis_view` | `ev_75b2a9ba...` / `ev_49d3ffd1...` (`ev_c7f7f51c...`, `ev_39013a1a...`, `ev_42cdca2e...`, `ev_046a908a...`) |
| `resources/app.asar` inventory (`1,300` files, `25,002,372` bytes) & extraction (`1,299` regular files, `61,305,916` bytes) | `inspect_artifact` + `extract_artifact` | `ev_653d9b75...` / `ev_d6edc1f7...`, `ev_1a737ffa...` / `ev_82405bf7...` |
| Static JS structure analysis of `src/main/main.js` and `src/main/preload.js` | `analyze_javascript_application` (`structure-only`) | `ev_1492a925...` / `ev_b18149bf...` |
| `lightning_torrent_bridge.dll` 23 `ht_*` exports | `inspect_native_exports` | `ev_e0e7d981...` |
| `lightning_torrent_bridge.dll` & `lightning-torrent-engine.node` PE imports | `inspect_pe_imports` | Steps `138` and `167` |
| Extracted source inspection (`package.json`, `preload.js`, `main.js`, `biblioteca-ipc.js`, `download-providers.js`, `SystemService.js`, `torrent-native-service.js`, `python-resolver.js`, `playwright-paths.js`, `hid-input-worker.js`, `fixes-ipc.js`, `bypass-ipc.js`, `lightningtools-ipc.js`, `nexus-api.js`, `igdb.js`, `supabaseClient.js`, `updateChecker.js`, `index.html`) | Direct file reads on `extract_artifact` output | Verified against extracted `app_asar` tree |

### 5.2 Unknowns & Limitations
1. **Dynamic / Eval-Gated Imports**: `preload.js` uses `eval('require')('electron')`, and `analyze_javascript_application` (`structure-only`) left `863` files in `node_modules` / unselected paths unanalyzed; full semantic data-flow across all 45+ app JS files exceeded REA's `551,234,824`-byte retained representation budget in a single call.
2. **Native Torrent Engine Internals**: `lightning_torrent_bridge.dll` (`9.35 MB`) was inspected at the PE export/import boundary only; its internal C++/Rust implementation (e.g., libtorrent vs. custom session loop) was not decompiled in Ghidra.
3. **Remote Backend Schemas**: Exact request/response JSON schemas for the external Nexus Cloudflare Workers, `nexus-links-server.vercel.app`, and Supabase tables (`ephvhsrstwtlgovrfzea.supabase.co`) cannot be fully verified statically without live network traffic or server access.
4. **Python Scraper Details**: The 3 Python scripts (`ankergames_scraper.py`, `bzzhr_cookie_scraper.py`, `megadb_direct_scraper.py`) were inventoried (`5.5–7.0 KB` each) but their internal DOM selectors were not read line-by-line.
5. **Runtime-Only Behavior**: Dynamic UI state transitions, actual controller button mappings in `gamepad.js`, and runtime-generated SQLite migrations (`ALTER TABLE` columns) were not executed.
