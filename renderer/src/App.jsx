import React, { useState, useEffect, useCallback } from 'react';
import WorldMap from './components/WorldMap';
import CountryList from './components/CountryList';
import StatusBar, { BrowserBar, ConnectionIndicator } from './components/StatusBar';
import CountryPanel from './components/CountryPanel';
import './styles.css';

const ipc = window.shroud || {
  getStatus: async () => ({ isConnected: false, routingMode: 'demo', currentCountry: null }),
  getRoutingMap: async () => ({}),
  switchCountry: async (cc) => ({ success: true, mode: 'demo', country: cc }),
  navigate: async (url) => ({ success: true }),
  runLeakTest: async () => ({ success: true }),
  onStatusUpdate: () => {},
};

export default function App() {
  const [status, setStatus] = useState({
    isConnected: false,
    routingMode: 'disconnected',
    currentCountry: null,
    torRunning: false,
  });
  const [routingMap, setRoutingMap] = useState({});
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [hoveredCountry, setHoveredCountry] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [bootstrapPct, setBootstrapPct] = useState(0);
  const [url, setUrl] = useState('');
  const [view, setView] = useState('map'); // 'map' | 'browser'

  // Load initial state
  useEffect(() => {
    // Load status
    ipc.getStatus().then(setStatus);

    // Load routing map directly — data is confirmed available via IPC
    ipc.getRoutingMap().then((map) => {
      console.log('[App] Routing map loaded:', Object.keys(map).length, 'countries');
      setRoutingMap(map);
    });

    // Also retry after delays to catch any timing issues
    setTimeout(() => {
      ipc.getRoutingMap().then((map) => {
        if (map && Object.keys(map).length > 0) setRoutingMap(map);
      });
    }, 2000);

    ipc.onStatusUpdate((data) => {
      setStatus(data);
      ipc.getRoutingMap().then(setRoutingMap);
    });

    // Listen for routing map pushed from main process
    if (ipc.onRoutingMapUpdate) {
      ipc.onRoutingMapUpdate((map) => {
        if (map && Object.keys(map).length > 0) {
          setRoutingMap(map);
        }
      });
    }

    // Listen for Tor bootstrap progress
    if (ipc.onBootstrap) {
      ipc.onBootstrap((pct) => {
        setBootstrapPct(pct);
        if (pct >= 100) setTimeout(() => setBootstrapPct(0), 2000);
      });
    }
  }, []);

  const handleCountrySelect = useCallback(async (countryCode) => {
    setSelectedCountry(countryCode);
  }, []);

  const handleConnect = useCallback(async () => {
    if (!selectedCountry) return;
    setConnecting(true);
    try {
      const result = await ipc.switchCountry(selectedCountry);
      if (result.success) {
        setStatus(prev => ({
          ...prev,
          isConnected: true,
          routingMode: result.mode,
          currentCountry: selectedCountry,
        }));
        setView('browser');
      }
    } finally {
      setConnecting(false);
    }
  }, [selectedCountry]);

  const handleNavigate = useCallback(async (inputUrl) => {
    if (!inputUrl.trim()) return;
    const fullUrl = inputUrl.startsWith('http') ? inputUrl : `https://${inputUrl}`;
    setUrl(fullUrl);
    await ipc.navigate(fullUrl);
  }, []);

  const handleDisconnect = useCallback(async () => {
    await ipc.switchCountry(null);
    if (ipc.hideBrowser) ipc.hideBrowser();
    setStatus(prev => ({ ...prev, isConnected: false, routingMode: 'disconnected', currentCountry: null }));
    setView('map');
    setSelectedCountry(null);
  }, []);

  return (
    <div className="app">
      {/* Top chrome */}
      <div className="app-chrome">
        <div className="chrome-left">
          <div className="logo">
            <span className="logo-icon">⬡</span>
            <span className="logo-text">Shroud</span>
          </div>
          <ConnectionIndicator status={status} />
          {connecting && bootstrapPct > 0 && bootstrapPct < 100 && (
            <div style={{ fontSize: 11, color: '#EF9F27', fontFamily: 'var(--mono)' }}>
              Tor {bootstrapPct}%...
            </div>
          )}
        </div>
        <div className="chrome-center">
          {status.isConnected && (
            <BrowserBar
              url={url}
              onNavigate={handleNavigate}
              disabled={!status.isConnected}
            />
          )}
        </div>
        <div className="chrome-right">
          {status.isConnected && (
            <>
              <select
                className="country-switcher"
                value={status.currentCountry || ''}
                onChange={async (e) => {
                  const cc = e.target.value;
                  if (!cc) return;
                  setConnecting(true);
                  const result = await ipc.switchCountry(cc);
                  if (result.success) setSelectedCountry(cc);
                  setConnecting(false);
                }}
                title="Switch country"
              >
                {Object.entries(routingMap).map(([cc, tier]) => (
                  <option key={cc} value={cc}>{cc} · {tier === 'proxy' ? '⚡' : '🧅'}</option>
                ))}
              </select>
              <button className="btn-disconnect" onClick={handleDisconnect}>
                Disconnect
              </button>
            </>
          )}
          <button
            className="btn-icon"
            title="Toggle view"
            onClick={() => {
            const next = view === 'map' ? 'browser' : 'map';
            if (next === 'map' && ipc.hideBrowser) ipc.hideBrowser();
            setView(next);
          }}
          >
            {view === 'map' ? '🌐' : '🗺️'}
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="app-body">
        {view === 'map' && (
          <div className="map-layout">
            <div className="map-area">
              <WorldMap
                routingMap={routingMap}
                selectedCountry={selectedCountry}
                currentCountry={status.currentCountry}
                hoveredCountry={hoveredCountry}
                onCountrySelect={handleCountrySelect}
                onHover={setHoveredCountry}
              />
            </div>
            <CountryList
              routingMap={routingMap}
              selectedCountry={selectedCountry}
              currentCountry={status.currentCountry}
              hoveredCountry={hoveredCountry}
              onSelect={handleCountrySelect}
              onHover={setHoveredCountry}
            />
            {selectedCountry && (
              <div className="right-rail">
                <CountryPanel
                  country={selectedCountry}
                  routingMap={routingMap}
                  connecting={connecting}
                  currentCountry={status.currentCountry}
                  onConnect={handleConnect}
                  onLeakTest={() => ipc.runLeakTest()}
                />
              </div>
            )}
          </div>
        )}

        {view === 'browser' && (
          <div className="browser-area">
            <div className="browser-placeholder">
              <p className="placeholder-text">Browser view active</p>
              <p className="placeholder-sub">
                Routing through <strong>{status.currentCountry}</strong> via {status.routingMode}
              </p>
              <button className="btn-primary" onClick={() => setView('map')}>
                ← Back to map
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom status bar */}
      <StatusBar status={status} />
    </div>
  );
}
