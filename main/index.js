/**
 * Shroud — Main Process
 * Orchestrates: Tor controller, proxy manager, leak prevention, browser window
 */

const { app, BrowserWindow, BrowserView, ipcMain, session } = require('electron');
const path = require('path');

const TorController = require('./torController');
const ProxyManager = require('./proxyManager');
const LeakPrevention = require('./leakPrevention');

// ─── State ────────────────────────────────────────────────────────────────────
const tor = new TorController();
const proxy = new ProxyManager(process.env.WEBSHARE_API_KEY);
const leakPrev = new LeakPrevention();

let mainWindow = null;
let browserView = null;
let currentCountry = null;
let routingMode = 'disconnected'; // 'disconnected' | 'tor' | 'proxy' | 'demo'

// ─── Routing map: what coverage each country has ──────────────────────────────
function buildRoutingMap() {
  const torCountries = TorController.getCoveredCountries();
  const proxyCountries = new Set(proxy.getCoveredCountries());

  console.log('[Map] Tor countries:', torCountries.size, '| Proxy countries:', proxyCountries.size);

  const map = {};

  for (const cc of proxyCountries) {
    map[cc] = 'proxy';
  }

  for (const cc of torCountries) {
    if (!map[cc]) map[cc] = 'tor';
  }

  console.log('[Map] Built routing map with', Object.keys(map).length, 'countries');
  return map;
}

// ─── Window setup ─────────────────────────────────────────────────────────────
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f1117',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false,
    },
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
  });

  global.mainWindow = mainWindow;

  const indexPath = path.resolve(__dirname, '..', 'renderer', 'dist', 'index.html');
  console.log('[App] Loading renderer from:', indexPath);
  mainWindow.loadFile(indexPath);

  // Always open devtools so we can debug renderer issues
  mainWindow.webContents.openDevTools({ mode: 'detach' });
}

// ─── Browser view (the actual browsing area) ──────────────────────────────────
// Shared partition name for BrowserView
const BROWSER_PARTITION = 'persist:browser';

let bvSession = null; // Store BrowserView session reference

function createBrowserView() {
  browserView = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'browserPreload.js'),
      contextIsolation: false,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.setBrowserView(browserView);
  bvSession = browserView.webContents.session; // Store reference
  browserView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  browserView.webContents.loadURL('about:blank');

  // Handle proxy authentication for Webshare
  browserView.webContents.on('login', (event, details, authInfo, callback) => {
    const proxyConfig = proxy.getProxy(currentCountry);
    if (proxyConfig && proxyConfig.username) {
      console.log('[BrowserView] Proxy auth challenge — responding with credentials');
      event.preventDefault();
      callback(proxyConfig.username, proxyConfig.password);
    }
  });

  // Inject WebRTC killer into every page loaded in BrowserView
  browserView.webContents.on('did-start-loading', () => {
    browserView.webContents.executeJavaScript(`
      (function() {
        const noop = function() { throw new Error('WebRTC disabled'); };
        try { Object.defineProperty(window, 'RTCPeerConnection', { value: noop, writable: false, configurable: false }); } catch {}
        try { Object.defineProperty(window, 'webkitRTCPeerConnection', { value: noop, writable: false, configurable: false }); } catch {}
        try { Object.defineProperty(window, 'mozRTCPeerConnection', { value: noop, writable: false, configurable: false }); } catch {}
      })();
    `).catch(() => {});
  });

  // Block STUN servers
  try {
    bvSession.webRequest.onBeforeRequest(
      { urls: ['*://stun.l.google.com/*', '*://stun1.l.google.com/*', '*://stun2.l.google.com/*', '*://stun3.l.google.com/*'] },
      (details, callback) => callback({ cancel: true })
    );
  } catch (e) {
    console.log('[BrowserView] WebRTC block skipped:', e.message);
  }
}

// ─── Apply routing for a country ──────────────────────────────────────────────
async function applyRouting(countryCode) {
  currentCountry = countryCode;
  const ses = session.defaultSession;

  try {
    const proxyConfig = proxy.getProxy(countryCode);

    if (proxyConfig && proxyConfig.type !== 'demo') {
      const proxyUrl = proxy.toProxyUrl(proxyConfig);
      console.log('[Routing] Setting proxy rules:', proxyUrl);
      await ses.setProxy({ proxyRules: proxyUrl, proxyBypassRules: '<local>' });
      if (bvSession) {
        await bvSession.setProxy({ proxyRules: proxyUrl, proxyBypassRules: '<local>' });
        const check = await bvSession.resolveProxy('https://google.com');
        console.log('[Routing] BrowserView proxy check:', check);
      }
      routingMode = 'proxy';
      console.log(`[Routing] ${countryCode} → dedicated proxy (${proxyConfig.host})`);
    } else {
      await tor.switchCountry(countryCode);
      let attempts = 30;
      while (attempts-- > 0) {
        const ready = await tor.isSystemTorRunning();
        if (ready) break;
        await new Promise(r => setTimeout(r, 1000));
      }
      const torProxy = { proxyRules: `socks5://127.0.0.1:${tor.socksPort}`, proxyBypassRules: '<local>' };
      await ses.setProxy(torProxy);
      if (bvSession) await bvSession.setProxy(torProxy);
      routingMode = 'tor';
      console.log(`[Routing] ${countryCode} → Tor exit node`);
    }

    await leakPrev.apply(ses, countryCode);
    if (bvSession) await leakPrev.apply(bvSession, countryCode);
    return { success: true, mode: routingMode, country: countryCode };

  } catch (err) {
    console.error('[Routing] Failed:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Broadcast status to renderer ─────────────────────────────────────────────
function broadcastStatus() {
  if (!mainWindow) return;
  mainWindow.webContents.send('status-update', {
    isConnected: routingMode !== 'disconnected',
    routingMode,
    currentCountry,
    torRunning: tor.isRunning,
  });
}

// ─── IPC Handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('get-status', () => ({
  isConnected: routingMode !== 'disconnected',
  routingMode,
  currentCountry,
  torRunning: tor.isRunning,
}));

ipcMain.handle('get-routing-map', () => {
  const map = buildRoutingMap();
  console.log('[IPC] Routing map requested, countries:', Object.keys(map).length);
  return map;
});

ipcMain.handle('switch-country', async (event, countryCode) => {
  console.log(`[IPC] Switch country → ${countryCode}`);
  const result = await applyRouting(countryCode);
  broadcastStatus();
  return result;
});

ipcMain.handle('navigate', async (event, url) => {
  if (!browserView) return { success: false };
  try {
    if (tor.isRunning && routingMode === 'tor') {
      const ready = await tor.isSystemTorRunning();
      if (!ready) await new Promise(r => setTimeout(r, 3000));
    }
    const fullUrl = url.startsWith('http') ? url : `https://${url}`;

    // Log what proxy the BrowserView session will use
    const proxyInfo = bvSession ? await bvSession.resolveProxy(fullUrl) : 'no session';
    console.log('[Navigate] BrowserView proxy for', fullUrl, ':', proxyInfo);

    const bounds = mainWindow.getContentBounds();
    browserView.setBounds({
      x: 0,
      y: 56,
      width: bounds.width,
      height: bounds.height - 56 - 28,
    });
    await browserView.webContents.loadURL(fullUrl);
    return { success: true };
  } catch (err) {
    console.error('[Navigate] Failed:', err.message);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('hide-browser', () => {
  if (browserView) browserView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
});

ipcMain.handle('run-leak-test', async () => {
  // Navigate browser view to leak test site
  if (browserView) {
    await browserView.webContents.loadURL('https://browserleaks.com/webrtc');
  }
  return { success: true };
});

ipcMain.handle('set-browser-bounds', (event, bounds) => {
  if (browserView) {
    browserView.setBounds(bounds);
  }
});

// ─── App lifecycle ─────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  console.log('[App] Starting Shroud...');

  // Global error handler
  process.on('uncaughtException', (err) => {
    console.error('[App] Uncaught exception (handled):', err.message);
  });

  // Handle proxy authentication globally
  app.on('login', (event, webContents, details, authInfo, callback) => {
    if (authInfo.isProxy) {
      const proxyConfig = proxy.getProxy(currentCountry);
      if (proxyConfig && proxyConfig.username) {
        console.log('[App] Proxy auth challenge → responding');
        event.preventDefault();
        callback(proxyConfig.username, proxyConfig.password);
      }
    }
  });

  try {
    // Init proxy list
    await proxy.fetchProxies();
  } catch (e) {
    console.log('[App] Proxy fetch failed, continuing:', e.message);
  }

  try {
    // Start Tor
    const torResult = await tor.start();
    console.log(`[App] Tor started in ${torResult.mode} mode`);
  } catch (e) {
    console.log('[App] Tor start failed, running in demo mode:', e.message);
    tor.isRunning = true;
  }

  // Create windows
  createMainWindow();
  createBrowserView();

  broadcastStatus();

  // Broadcast routing map once windows are ready
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      const routingMap = buildRoutingMap();
      mainWindow.webContents.send('routing-map-update', routingMap);
      mainWindow.webContents.send('status-update', {
        isConnected: routingMode !== 'disconnected',
        routingMode,
        currentCountry,
        torRunning: tor.isRunning,
      });
    }, 500);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', async () => {
  await tor.stop();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', async () => {
  await tor.stop();
});
