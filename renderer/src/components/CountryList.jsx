import React, { useState } from 'react';
import { COUNTRY_DATA } from '../data/countries';

export default function CountryList({ routingMap, selectedCountry, currentCountry, onSelect, onHover }) {
  const [search, setSearch] = useState('');

  const routableCountries = COUNTRY_DATA.filter(c => {
    const tier = routingMap[c.code];
    return tier === 'proxy' || tier === 'tor';
  }).sort((a, b) => {
    const ta = routingMap[a.code], tb = routingMap[b.code];
    if (ta !== tb) return ta === 'proxy' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const filtered = routableCountries.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.code.toLowerCase().includes(search.toLowerCase())
  );

  const handleChange = (e) => {
    const code = e.target.value;
    if (code) onSelect(code);
  };

  return (
    <div className="country-list-panel">
      <div className="list-search-wrap">
        <input
          className="list-search"
          type="text"
          placeholder="Search country..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          spellCheck={false}
        />
      </div>
      <select
        size={filtered.length}
        value={selectedCountry || ''}
        onChange={handleChange}
        style={{
          flex: 1,
          height: 0,
          minHeight: '100%',
          background: 'var(--bg-secondary)',
          color: 'var(--text-primary)',
          border: 'none',
          outline: 'none',
          fontSize: 13,
          fontFamily: 'var(--font)',
          padding: '4px 0',
          cursor: 'pointer',
          overflowY: 'auto',
        }}
      >
        {filtered.map(c => {
          const tier = routingMap[c.code];
          const prefix = tier === 'proxy' ? '● ' : '○ ';
          return (
            <option
              key={c.code}
              value={c.code}
              style={{
                padding: '6px 12px',
                color: tier === 'proxy' ? '#5DCAA5' : '#EF9F27',
                background: c.code === selectedCountry ? 'var(--bg-hover)' : 'var(--bg-secondary)',
              }}
            >
              {prefix}{c.name} ({c.code})
            </option>
          );
        })}
      </select>
    </div>
  );
}
