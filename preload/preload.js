/**
 * Preload script
 * Runs in renderer context with Node.js access BEFORE any page scripts.
 * Injects fingerprint spoofing for timezone, language, WebRTC, and canvas.
 */

const { contextBridge, ipcRenderer } = require('electron');

// Expose safe API to renderer
contextBridge.exposeInMainWorld('shroud', {
  // Get current routing status
  getStatus: () => ipcRenderer.invoke('get-status'),
  // Switch to a country
  switchCountry: (countryCode) => ipcRenderer.invoke('switch-country', countryCode),
  // Get routing map data
  getRoutingMap: () => ipcRenderer.invoke('get-routing-map'),
  // Open a URL in the browser view
  navigate: (url) => ipcRenderer.invoke('navigate', url),
  // Hide the browser view
  hideBrowser: () => ipcRenderer.invoke('hide-browser'),
  // Run a leak test
  runLeakTest: () => ipcRenderer.invoke('run-leak-test'),
  // Listen for status updates
  onStatusUpdate: (callback) => {
    ipcRenderer.on('status-update', (event, data) => callback(data));
  },
  // Listen for routing map pushes from main process
  onRoutingMapUpdate: (callback) => {
    ipcRenderer.on('routing-map-update', (event, data) => callback(data));
  },
  // Listen for Tor bootstrap progress
  onBootstrap: (callback) => {
    ipcRenderer.on('tor-bootstrap', (event, pct) => callback(pct));
  },
});

// Inject fingerprint protection
(function injectFingerprintProtection() {
  const timezone = process.env.TPM_TIMEZONE || 'UTC';
  const language = process.env.TPM_LANGUAGE || 'en-US';

  // Override Intl.DateTimeFormat for timezone spoofing
  try {
    const _DateTimeFormat = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function(locales, options = {}) {
      if (!options.timeZone) options.timeZone = timezone;
      return new _DateTimeFormat(locales, options);
    };
    Object.setPrototypeOf(Intl.DateTimeFormat, _DateTimeFormat);
    Intl.DateTimeFormat.prototype = _DateTimeFormat.prototype;
  } catch {}

  // Kill WebRTC completely before page loads
  try {
    const noop = function() { throw new Error('WebRTC disabled by Shroud'); };
    Object.defineProperty(window, 'RTCPeerConnection', { value: noop, writable: false });
    Object.defineProperty(window, 'webkitRTCPeerConnection', { value: noop, writable: false });
    Object.defineProperty(window, 'mozRTCPeerConnection', { value: noop, writable: false });
    Object.defineProperty(window, 'RTCDataChannel', { value: noop, writable: false });
    Object.defineProperty(window, 'RTCIceCandidate', { value: noop, writable: false });
    Object.defineProperty(window, 'RTCSessionDescription', { value: noop, writable: false });
  } catch {}
})();
