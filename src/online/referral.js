import { storageKey } from '../systems/storageKey.js';
import { parseCode } from '../../shared/names.js';
import { getIdentity } from './identity.js';

// The invite link is the page address with ?ref=<your id>. When someone opens it, the code is remembered until they pick a name; the
// server then records "invited by" for that brand-new player (once, never yourself, and only if its own checks pass).
const KEY = storageKey('shakyfish.ref');

try {
  const raw = new URLSearchParams(globalThis.location?.search ?? '').get('ref');
  if (raw != null) {
    const ref = parseCode(raw);
    if (ref && !localStorage.getItem(KEY)) localStorage.setItem(KEY, ref);
    const url = new URL(globalThis.location.href);
    url.searchParams.delete('ref');
    globalThis.history?.replaceState(null, '', url.pathname + url.search + url.hash); // the address stays tidy, and a reload does not re-use the code
  }
} catch { /* storage blocked: the link just will not count */ }

export const pendingRef = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const clearRef = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };

export function inviteLink() {
  const id = getIdentity()?.publicId;
  if (!id || !globalThis.location) return '';
  return `${globalThis.location.origin}${globalThis.location.pathname}?ref=${id}`;
}
