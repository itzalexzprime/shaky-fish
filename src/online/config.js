// Where the world server lives. It is optional: with no address the game is fully single-player.
// Order: ?server=URL in the page address (remembered), then the saved setting, then the build-time
// VITE_SERVER_URL. Set the build-time one for the GitHub Pages build so players need to do nothing.
const KEY = 'shakyfish.server';

export function cleanUrl(input) {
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
    const fromQuery = cleanUrl(new URLSearchParams(globalThis.location?.search ?? '').get('server'));
    if (fromQuery) { localStorage.setItem(KEY, fromQuery); return fromQuery; }
    const saved = cleanUrl(localStorage.getItem(KEY));
    if (saved) return saved;
  } catch { /* storage blocked: fall through */ }
  return cleanUrl(import.meta.env?.VITE_SERVER_URL ?? '');
}

export function setServerUrl(url) {
  const clean = cleanUrl(url);
  try { if (clean) localStorage.setItem(KEY, clean); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  return clean;
}
