import React, { useState } from 'react';

export function ConnectionIndicator({ status }) {
  const getIndicatorClass = () => {
    if (status.routingMode === 'proxy') return 'indicator-green';
    if (status.routingMode === 'tor') return 'indicator-amber';
    if (status.routingMode === 'demo') return 'indicator-amber';
    return 'indicator-grey';
  };

  const getLabel = () => {
    if (status.routingMode === 'proxy') return `${status.currentCountry} · Dedicated`;
    if (status.routingMode === 'tor') return `${status.currentCountry} · Tor`;
    if (status.routingMode === 'demo') return 'Demo mode';
    return 'Not connected';
  };

  return (
    <div className="connection-indicator">
      <span className={`indicator-dot ${getIndicatorClass()}`} />
      <span className="indicator-label">{getLabel()}</span>
    </div>
  );
}

export function BrowserBar({ url, onNavigate, disabled }) {
  const [input, setInput] = useState(url || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!disabled && input.trim()) onNavigate(input.trim());
  };

  return (
    <form className="browser-bar" onSubmit={handleSubmit}>
      <span className="bar-lock">🔒</span>
      <input
        className="bar-input"
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Enter URL or search..."
        disabled={disabled}
        spellCheck={false}
      />
      <button className="bar-go" type="submit" disabled={disabled}>
        Go
      </button>
    </form>
  );
}

export function StatusBar({ status }) {
  const items = [
    {
      label: 'Tor',
      value: status.torRunning ? 'Running' : 'Stopped',
      ok: status.torRunning,
    },
    {
      label: 'WebRTC',
      value: 'Blocked',
      ok: true,
    },
    {
      label: 'DNS',
      value: 'Encrypted',
      ok: true,
    },
    {
      label: 'Routing',
      value: status.routingMode === 'disconnected' ? 'None' : status.routingMode,
      ok: status.routingMode !== 'disconnected',
    },
  ];

  return (
    <div className="status-bar">
      {items.map(item => (
        <div key={item.label} className="status-item">
          <span className="status-key">{item.label}</span>
          <span className={`status-val ${item.ok ? 'status-ok' : 'status-warn'}`}>
            {item.value}
          </span>
        </div>
      ))}
      <div className="status-item status-right">
        <span className="status-key">Shroud</span>
        <span className="status-val">v1.0.0</span>
      </div>
    </div>
  );
}

export default StatusBar;
