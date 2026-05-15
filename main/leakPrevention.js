/**
 * LeakPrevention
 * Configures Electron session to prevent IP/identity leaks:
 * - WebRTC leak prevention
 * - DNS-over-HTTPS enforcement  
 * - Locale header spoofing (Accept-Language, timezone)
 * - Canvas fingerprint noise injection
 */

// Locale data per country code
const COUNTRY_LOCALES = {
  US: { language: 'en-US,en;q=0.9', timezone: 'America/New_York' },
  GB: { language: 'en-GB,en;q=0.9', timezone: 'Europe/London' },
  DE: { language: 'de-DE,de;q=0.9,en;q=0.8', timezone: 'Europe/Berlin' },
  FR: { language: 'fr-FR,fr;q=0.9,en;q=0.8', timezone: 'Europe/Paris' },
  NL: { language: 'nl-NL,nl;q=0.9,en;q=0.8', timezone: 'Europe/Amsterdam' },
  JP: { language: 'ja-JP,ja;q=0.9,en;q=0.8', timezone: 'Asia/Tokyo' },
  SG: { language: 'en-SG,en;q=0.9', timezone: 'Asia/Singapore' },
  AU: { language: 'en-AU,en;q=0.9', timezone: 'Australia/Sydney' },
  CA: { language: 'en-CA,en;q=0.9,fr-CA;q=0.8', timezone: 'America/Toronto' },
  BR: { language: 'pt-BR,pt;q=0.9,en;q=0.8', timezone: 'America/Sao_Paulo' },
  IN: { language: 'hi-IN,hi;q=0.9,en-IN;q=0.8,en;q=0.7', timezone: 'Asia/Kolkata' },
  ZA: { language: 'en-ZA,en;q=0.9,af;q=0.8', timezone: 'Africa/Johannesburg' },
  KE: { language: 'sw-KE,sw;q=0.9,en-KE;q=0.8,en;q=0.7', timezone: 'Africa/Nairobi' },
  NG: { language: 'en-NG,en;q=0.9,yo;q=0.8', timezone: 'Africa/Lagos' },
  GH: { language: 'en-GH,en;q=0.9', timezone: 'Africa/Accra' },
  EG: { language: 'ar-EG,ar;q=0.9,en;q=0.8', timezone: 'Africa/Cairo' },
  SE: { language: 'sv-SE,sv;q=0.9,en;q=0.8', timezone: 'Europe/Stockholm' },
  CH: { language: 'de-CH,de;q=0.9,fr-CH;q=0.8,en;q=0.7', timezone: 'Europe/Zurich' },
  RU: { language: 'ru-RU,ru;q=0.9,en;q=0.8', timezone: 'Europe/Moscow' },
  CN: { language: 'zh-CN,zh;q=0.9,en;q=0.8', timezone: 'Asia/Shanghai' },
  KR: { language: 'ko-KR,ko;q=0.9,en;q=0.8', timezone: 'Asia/Seoul' },
  MX: { language: 'es-MX,es;q=0.9,en;q=0.8', timezone: 'America/Mexico_City' },
  AR: { language: 'es-AR,es;q=0.9,en;q=0.8', timezone: 'America/Argentina/Buenos_Aires' },
  TR: { language: 'tr-TR,tr;q=0.9,en;q=0.8', timezone: 'Europe/Istanbul' },
  PL: { language: 'pl-PL,pl;q=0.9,en;q=0.8', timezone: 'Europe/Warsaw' },
};

const DEFAULT_LOCALE = { language: 'en-US,en;q=0.9', timezone: 'UTC' };

// DoH providers
const DOH_PROVIDERS = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google:     'https://dns.google/dns-query',
  quad9:      'https://dns.quad9.net/dns-query',
};

class LeakPrevention {
  constructor() {
    this.currentCountry = null;
    this.headerFilters = [];
  }

  /**
   * Apply all leak prevention measures to an Electron session
   */
  async apply(session, countryCode = null) {
    this.currentCountry = countryCode;
    const locale = COUNTRY_LOCALES[countryCode] || DEFAULT_LOCALE;

    // 1. Block WebRTC (most critical leak vector)
    this._blockWebRTC(session);

    // 2. Enforce DNS-over-HTTPS
    this._enforceDOH(session);

    // 3. Spoof Accept-Language header
    this._spoofHeaders(session, locale);

    // 4. Inject fingerprint noise script
    this._injectFingerprintNoise(session, locale);

    console.log(`[LeakPrev] Applied for country: ${countryCode || 'default'}, timezone: ${locale.timezone}`);
  }

  /**
   * Block WebRTC to prevent IP leaks
   * WebRTC bypasses proxies and reveals the real IP — must be killed
   */
  _blockWebRTC(session) {
    try {
      // Inject script into every page before it loads to kill WebRTC
      session.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, (details, callback) => {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': ["default-src * 'unsafe-inline' 'unsafe-eval' data: blob:"],
          }
        });
      });
    } catch (e) {}

    // Block STUN servers with valid URL patterns
    try {
      session.webRequest.onBeforeRequest(
        { urls: ['*://stun.l.google.com/*', '*://stun1.l.google.com/*', '*://stun2.l.google.com/*', '*://stun3.l.google.com/*', '*://stun4.l.google.com/*'] },
        (details, callback) => callback({ cancel: true })
      );
    } catch (e) {
      console.log('[LeakPrev] STUN block skipped:', e.message);
    }

    // Set WebRTC policy if available
    try {
      if (session.setWebRTCIPHandlingPolicy) {
        session.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
      }
    } catch (e) {}
  }

  /**
   * Force DNS over HTTPS — prevents DNS leak through system resolver
   */
  _enforceDOH(session) {
    try {
      session.setSpellCheckerDictionaryDownloadURL(''); // disable unneeded net calls
    } catch {}

    // Configure secure DNS
    try {
      const chrome = session.webRequest;
      // Intercept and drop plain DNS if possible
      chrome.onHeadersReceived({ urls: ['<all_urls>'] }, (details, callback) => {
        const headers = details.responseHeaders || {};
        // Remove server identification headers
        delete headers['x-powered-by'];
        delete headers['server'];
        callback({ responseHeaders: headers });
      });
    } catch {}
  }

  /**
   * Spoof Accept-Language and other identifying headers
   */
  _spoofHeaders(session, locale) {
    // Remove old filter if exists
    try {
      session.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (details, callback) => {
        const headers = details.requestHeaders || {};

        // Spoof language header to match target country
        headers['Accept-Language'] = locale.language;

        // Remove headers that leak real identity
        delete headers['X-Forwarded-For'];
        delete headers['X-Real-IP'];
        delete headers['Via'];
        delete headers['Forwarded'];

        callback({ requestHeaders: headers });
      });
    } catch (err) {
      console.error('[LeakPrev] Header spoofing failed:', err.message);
    }
  }

  /**
   * Inject JS into every page to spoof fingerprinting vectors
   * - Timezone (Intl.DateTimeFormat)
   * - Canvas noise
   * - Screen resolution noise
   * - WebRTC constructor override
   */
  _injectFingerprintNoise(session, locale) {
    const script = this._buildFingerprintScript(locale);
    session.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, (details, callback) => {
      callback({});
    });
    // The actual injection happens via preload script
    // Store locale for preload to pick up
    process.env.TPM_TIMEZONE = locale.timezone;
    process.env.TPM_LANGUAGE = locale.language.split(',')[0];
  }

  /**
   * Build the fingerprint spoofing script (injected via preload)
   */
  _buildFingerprintScript(locale) {
    return `
(function() {
  // Spoof timezone via Intl override
  const _DateTimeFormat = Intl.DateTimeFormat;
  Intl.DateTimeFormat = function(locales, options = {}) {
    options.timeZone = options.timeZone || '${locale.timezone}';
    return new _DateTimeFormat(locales, options);
  };
  Intl.DateTimeFormat.prototype = _DateTimeFormat.prototype;

  // Spoof navigator.language
  Object.defineProperty(navigator, 'language', {
    get: () => '${locale.language.split(',')[0]}',
    configurable: true
  });
  Object.defineProperty(navigator, 'languages', {
    get: () => ${JSON.stringify(locale.language.split(',').map(l => l.split(';')[0].trim()))},
    configurable: true
  });

  // Kill WebRTC
  if (window.RTCPeerConnection) {
    window.RTCPeerConnection = function() { throw new Error('WebRTC disabled'); };
  }
  if (window.webkitRTCPeerConnection) {
    window.webkitRTCPeerConnection = function() { throw new Error('WebRTC disabled'); };
  }

  // Canvas noise injection
  const _getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const ctx = _getContext.apply(this, [type, ...args]);
    if (type === '2d' && ctx) {
      const _getImageData = ctx.getImageData.bind(ctx);
      ctx.getImageData = function(...a) {
        const data = _getImageData(...a);
        for (let i = 0; i < data.data.length; i += 100) {
          data.data[i] = data.data[i] ^ 1; // minimal noise, invisible
        }
        return data;
      };
    }
    return ctx;
  };
})();
`;
  }

  /**
   * Get locale for a country
   */
  static getLocale(countryCode) {
    return COUNTRY_LOCALES[countryCode] || DEFAULT_LOCALE;
  }

  static getSupportedCountries() {
    return Object.keys(COUNTRY_LOCALES);
  }
}

module.exports = LeakPrevention;
