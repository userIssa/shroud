import React from 'react';
import { COUNTRY_DATA, TIER_CONFIG, getCountryByCode } from '../data/countries';

export default function CountryPanel({
  country,
  routingMap,
  connecting,
  currentCountry,
  onConnect,
  onLeakTest,
}) {
  if (!country) {
    return (
      <div className="country-panel empty">
        <div className="panel-empty-icon">🗺️</div>
        <p className="panel-empty-title">Select a country</p>
        <p className="panel-empty-sub">
          Click any green or yellow country on the map to route your traffic through it.
        </p>
        <div className="tier-explainer">
          <div className="tier-row">
            <span className="tier-dot" style={{ background: '#1D9E75' }} />
            <div>
              <div className="tier-label">Dedicated node</div>
              <div className="tier-desc">Fast SOCKS5 proxy — reliable, low latency</div>
            </div>
          </div>
          <div className="tier-row">
            <span className="tier-dot" style={{ background: '#EF9F27' }} />
            <div>
              <div className="tier-label">Tor routed</div>
              <div className="tier-desc">Tor exit node — available, slower</div>
            </div>
          </div>
          <div className="tier-row">
            <span className="tier-dot" style={{ background: '#888780' }} />
            <div>
              <div className="tier-label">Unavailable</div>
              <div className="tier-desc">No routing coverage for this region</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const countryInfo = getCountryByCode(country);
  const tier = routingMap[country] || 'none';
  const tierConfig = TIER_CONFIG[tier];
  const isCurrentCountry = country === currentCountry;
  const isAvailable = tier !== 'none';

  return (
    <div className="country-panel">
      <div className="panel-header">
        <div className="panel-country-name">{countryInfo?.name || country}</div>
        <div className="panel-country-code">{country}</div>
      </div>

      <div className={`routing-badge tier-badge-${tier}`}>
        <span className="routing-dot" style={{ background: tierConfig.dot }} />
        <div>
          <div className="routing-label">{tierConfig.label}</div>
          <div className="routing-sublabel">{tierConfig.sublabel}</div>
        </div>
      </div>

      <div className="panel-details">
        <div className="detail-row">
          <span className="detail-key">Protocol</span>
          <span className="detail-val">
            {tier === 'proxy' ? 'SOCKS5' : tier === 'tor' ? 'Tor SOCKS5' : '—'}
          </span>
        </div>
        <div className="detail-row">
          <span className="detail-key">Anonymity</span>
          <span className="detail-val">
            {tier === 'proxy' ? 'High' : tier === 'tor' ? 'Very high' : '—'}
          </span>
        </div>
        <div className="detail-row">
          <span className="detail-key">Speed</span>
          <span className="detail-val">
            {tier === 'proxy' ? '🟢 Fast' : tier === 'tor' ? '🟡 Moderate' : '—'}
          </span>
        </div>
        <div className="detail-row">
          <span className="detail-key">WebRTC</span>
          <span className="detail-val detail-protected">Blocked ✓</span>
        </div>
        <div className="detail-row">
          <span className="detail-key">DNS</span>
          <span className="detail-val detail-protected">Encrypted ✓</span>
        </div>
      </div>

      {isAvailable && (
        <div className="panel-actions">
          {isCurrentCountry ? (
            <div className="active-badge">
              ✓ Currently routing through {countryInfo?.name}
            </div>
          ) : (
            <button
              className="btn-connect"
              onClick={onConnect}
              disabled={connecting}
            >
              {connecting
                ? 'Connecting...'
                : `Connect via ${country}`}
            </button>
          )}
          <button className="btn-secondary" onClick={onLeakTest}>
            Run leak test
          </button>
        </div>
      )}

      {!isAvailable && (
        <div className="panel-unavailable">
          No Tor exit nodes or proxy servers are currently available for this region.
        </div>
      )}
    </div>
  );
}
