/**
 * Country routing data
 * Defines which countries appear on the map and their routing tier.
 * Tiers: 'proxy' (green), 'tor' (yellow), 'none' (grey)
 * This gets overridden at runtime by the actual routing map from main process.
 */

export const COUNTRY_DATA = [
  { code: 'US', name: 'United States', defaultTier: 'proxy' },
  { code: 'GB', name: 'United Kingdom', defaultTier: 'proxy' },
  { code: 'DE', name: 'Germany', defaultTier: 'proxy' },
  { code: 'FR', name: 'France', defaultTier: 'proxy' },
  { code: 'SG', name: 'Singapore', defaultTier: 'proxy' },
  { code: 'NL', name: 'Netherlands', defaultTier: 'tor' },
  { code: 'SE', name: 'Sweden', defaultTier: 'tor' },
  { code: 'CH', name: 'Switzerland', defaultTier: 'tor' },
  { code: 'CA', name: 'Canada', defaultTier: 'tor' },
  { code: 'AU', name: 'Australia', defaultTier: 'tor' },
  { code: 'JP', name: 'Japan', defaultTier: 'tor' },
  { code: 'RU', name: 'Russia', defaultTier: 'tor' },
  { code: 'BR', name: 'Brazil', defaultTier: 'tor' },
  { code: 'IN', name: 'India', defaultTier: 'tor' },
  { code: 'ZA', name: 'South Africa', defaultTier: 'tor' },
  { code: 'KE', name: 'Kenya', defaultTier: 'tor' },
  { code: 'NG', name: 'Nigeria', defaultTier: 'tor' },
  { code: 'GH', name: 'Ghana', defaultTier: 'tor' },
  { code: 'EG', name: 'Egypt', defaultTier: 'tor' },
  { code: 'PL', name: 'Poland', defaultTier: 'tor' },
  { code: 'TR', name: 'Turkey', defaultTier: 'tor' },
  { code: 'MX', name: 'Mexico', defaultTier: 'tor' },
  { code: 'AR', name: 'Argentina', defaultTier: 'tor' },
  { code: 'KR', name: 'South Korea', defaultTier: 'tor' },
  { code: 'AT', name: 'Austria', defaultTier: 'tor' },
  { code: 'CZ', name: 'Czech Republic', defaultTier: 'tor' },
  { code: 'RO', name: 'Romania', defaultTier: 'tor' },
  { code: 'UA', name: 'Ukraine', defaultTier: 'tor' },
  { code: 'FI', name: 'Finland', defaultTier: 'tor' },
  { code: 'NO', name: 'Norway', defaultTier: 'tor' },
  { code: 'DK', name: 'Denmark', defaultTier: 'tor' },
  { code: 'BE', name: 'Belgium', defaultTier: 'tor' },
  { code: 'ES', name: 'Spain', defaultTier: 'tor' },
  { code: 'IT', name: 'Italy', defaultTier: 'tor' },
  { code: 'PT', name: 'Portugal', defaultTier: 'tor' },
  { code: 'HK', name: 'Hong Kong', defaultTier: 'tor' },
  { code: 'TW', name: 'Taiwan', defaultTier: 'tor' },
  { code: 'TH', name: 'Thailand', defaultTier: 'tor' },
  { code: 'MY', name: 'Malaysia', defaultTier: 'tor' },
  { code: 'NZ', name: 'New Zealand', defaultTier: 'tor' },
  { code: 'CL', name: 'Chile', defaultTier: 'tor' },
  { code: 'IL', name: 'Israel', defaultTier: 'tor' },
  { code: 'LU', name: 'Luxembourg', defaultTier: 'tor' },
  { code: 'IS', name: 'Iceland', defaultTier: 'tor' },
  { code: 'CN', name: 'China', defaultTier: 'none' },
  { code: 'IR', name: 'Iran', defaultTier: 'none' },
  { code: 'CU', name: 'Cuba', defaultTier: 'none' },
  { code: 'KP', name: 'North Korea', defaultTier: 'none' },
  { code: 'BY', name: 'Belarus', defaultTier: 'none' },
];

export const TIER_CONFIG = {
  proxy: {
    label: 'Dedicated node',
    sublabel: 'Fast · Reliable',
    color: '#1D9E75',
    colorLight: '#E1F5EE',
    colorDark: '#085041',
    dot: '#1D9E75',
  },
  tor: {
    label: 'Tor routed',
    sublabel: 'Available · Slower',
    color: '#BA7517',
    colorLight: '#FAEEDA',
    colorDark: '#633806',
    dot: '#EF9F27',
  },
  none: {
    label: 'Unavailable',
    sublabel: 'No coverage',
    color: '#5F5E5A',
    colorLight: '#F1EFE8',
    colorDark: '#2C2C2A',
    dot: '#888780',
  },
};

export function getCountryByCode(code) {
  return COUNTRY_DATA.find(c => c.code === code);
}
