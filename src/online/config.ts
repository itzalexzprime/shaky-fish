// Where the world server lives. It is optional: with no address the game is fully single-player.
// Order: the saved setting, then the build-time VITE_SERVER_URL. (In dev mode only, ?server=URL in the page address
// is remembered too. Production builds ignore page-address switches.) Set the build-time one for the GitHub Pages build so players need to do nothing.
const KEY = 'shakyfish.server';
// The public world server every player uses by default (the address is not a secret). A saved or typed address still wins.
const DEFAULT_SERVER = 'https://shaky-fish-world.alex-sasha00012.workers.dev';

export function cleanUrl(input: unknown) {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return `${u.origin}`;
  } catch { return ''; }
}

export function getServerUrl() {
  try {
    if (import.meta.env?.DEV) {
      const fromQuery = cleanUrl(new URLSearchParams(globalThis.location?.search ?? '').get('server'));
      if (fromQuery) { localStorage.setItem(KEY, fromQuery); return fromQuery; }
    }
    const saved = cleanUrl(localStorage.getItem(KEY));
    if (saved) return saved;
  } catch { /* storage blocked: fall through */ }
  return cleanUrl(import.meta.env?.VITE_SERVER_URL ?? '') || DEFAULT_SERVER;
}

export function setServerUrl(url: unknown) {
  const clean = cleanUrl(url);
  try { if (clean) localStorage.setItem(KEY, clean); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  return clean;
}
