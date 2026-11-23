// Ported from focus-mode-web/lib/domain.js (same product rule: www./m./mobile.com all
// collapse to one entry). Rewritten without the URL global — RN's Hermes engine doesn't
// reliably ship URL parsing, so this is plain string splitting instead of new URL().
const DISPLAY_PREFIX = /^(www|m|mobile)\./;

const KNOWN_NAMES: Record<string, string> = {
  'youtube.com': 'YouTube',
  'instagram.com': 'Instagram',
  'reddit.com': 'Reddit',
  'facebook.com': 'Facebook',
  'x.com': 'X (Twitter)',
};

// "https://www.YouTube.com/watch?v=1" and "m.youtube.com" both become "youtube.com"; null when it isn't a domain.
export function normalizeDomain(input: string): string | null {
  if (typeof input !== 'string') return null;
  let value = input.trim().toLowerCase();
  if (!value) return null;
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  value = value.split('/')[0].split('?')[0].split('#')[0];
  let host = value.split('@').pop()!.split(':')[0];

  // Only strip the prefix when a real domain remains ("m.com" must stay "m.com").
  const stripped = host.replace(DISPLAY_PREFIX, '');
  if (stripped.includes('.')) host = stripped;

  if (!/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/.test(host)) return null;
  return host;
}

// "netflix.com" -> "Netflix"
export function siteLabel(domain: string): string {
  if (KNOWN_NAMES[domain]) return KNOWN_NAMES[domain];
  const name = domain.split('.').slice(-2, -1)[0] ?? domain;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const BADGE_OVERRIDES: Record<string, { code: string; color: string }> = {
  'youtube.com': { code: 'YT', color: '#dc2626' },
  'instagram.com': { code: 'IG', color: '#db2777' },
  'facebook.com': { code: 'FB', color: '#1d4ed8' },
  'reddit.com': { code: 'RD', color: '#ea580c' },
  'x.com': { code: 'X', color: '#111827' },
};
const BADGE_COLORS = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899', '#6366f1'];

function hashString(value: string): number {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

// Small colored initials tile for a site row — no per-brand artwork, just a readable code
// and a deterministic fallback color so the same domain always gets the same tile.
export function siteBadge(domain: string): { code: string; color: string } {
  if (BADGE_OVERRIDES[domain]) return BADGE_OVERRIDES[domain];
  const label = siteLabel(domain);
  return { code: label.slice(0, 2).toUpperCase(), color: BADGE_COLORS[hashString(domain) % BADGE_COLORS.length] };
}
