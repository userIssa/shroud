/**
 * ProxyManager
 * Manages Webshare free-tier SOCKS5 proxies for dedicated geo-routing.
 * Falls back gracefully when no proxy is available for a country.
 */

const axios = require('axios');

// Webshare free tier API
const WEBSHARE_API = 'https://proxy.webshare.io/api/v2';

class ProxyManager {
  constructor(apiKey = null) {
    this.apiKey = apiKey || process.env.WEBSHARE_API_KEY || null;
    this.proxyList = [];
    this.countryMap = new Map(); // countryCode -> proxy config
    this.lastFetch = null;
    this.cacheTTL = 1000 * 60 * 30; // 30 min cache
  }

  /**
   * Fetch proxy list from Webshare API
   */
  async fetchProxies() {
    if (!this.apiKey) {
      console.log('[Proxy] No Webshare API key — using demo proxies');
      this._loadDemoProxies();
      return;
    }

    // Return cached list if fresh
    if (this.lastFetch && Date.now() - this.lastFetch < this.cacheTTL) {
      return;
    }

    try {
      const res = await axios.get(`${WEBSHARE_API}/proxy/list/`, {
        headers: { Authorization: `Token ${this.apiKey}` },
        params: { mode: 'direct', page: 1, page_size: 100 },
        timeout: 8000,
      });

      this.proxyList = res.data.results || [];
      console.log('[Proxy] Sample proxy:', JSON.stringify(this.proxyList[0]));
      this._buildCountryMap();
      this.lastFetch = Date.now();
      console.log(`[Proxy] Loaded ${this.proxyList.length} proxies from Webshare`);

    } catch (err) {
      console.error('[Proxy] Webshare fetch failed:', err.message);
      this._loadDemoProxies();
    }
  }

  /**
   * Build a country -> best proxy mapping
   */
  _buildCountryMap() {
    this.countryMap.clear();
    for (const proxy of this.proxyList) {
      const cc = proxy.country_code?.toUpperCase();
      if (!cc) continue;
      // Prefer proxies with lower error rate
      const existing = this.countryMap.get(cc);
      if (!existing || (proxy.valid && !existing.valid)) {
        this.countryMap.set(cc, {
          host: proxy.proxy_address,
          port: proxy.port,
          username: proxy.username,
          password: proxy.password,
          countryCode: cc,
          type: 'socks5',
        });
      }
    }
    console.log(`[Proxy] Country coverage: ${[...this.countryMap.keys()].join(', ')}`);
  }

  /**
   * Load demo proxies for UI testing without a real API key
   */
  _loadDemoProxies() {
    const demoCountries = ['US', 'GB', 'DE', 'FR', 'SG'];
    this.countryMap.clear();
    for (const cc of demoCountries) {
      this.countryMap.set(cc, {
        host: '127.0.0.1',
        port: 9050, // points to local tor as fallback
        username: null,
        password: null,
        countryCode: cc,
        type: 'demo',
      });
    }
    console.log('[Proxy] Demo mode: using simulated proxies');
  }

  /**
   * Get the best proxy config for a country code
   * Returns null if no dedicated proxy available (caller should fall back to Tor)
   */
  getProxy(countryCode) {
    return this.countryMap.get(countryCode?.toUpperCase()) || null;
  }

  /**
   * Get all countries that have a dedicated proxy
   */
  getCoveredCountries() {
    return [...this.countryMap.keys()];
  }

  /**
   * Check if a country has dedicated proxy coverage
   */
  hasCoverage(countryCode) {
    return this.countryMap.has(countryCode?.toUpperCase());
  }

  /**
   * Convert proxy config to Electron session proxy URL
   */
  toProxyUrl(proxyConfig) {
    if (!proxyConfig) return null;
    if (proxyConfig.type === 'demo') return null;

    const proxyAddr = `${proxyConfig.host}:${proxyConfig.port}`;
    // Don't embed credentials in URL — use app 'login' event handler instead
    return `http=${proxyAddr};https=${proxyAddr}`;
  }
}

module.exports = ProxyManager;
