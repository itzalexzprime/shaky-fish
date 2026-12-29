import { storageKey } from '../systems/storageKey.ts';
import { parseCode } from '../../shared/names.ts';
import { LINK_CODE_RE } from '../../shared/friends.ts';
import { getIdentity } from './identity.ts';

// One link does everything: ?ref=<my id>&f=<my secret link code>. For a brand-new player it records who invited them (once, when they pick a
// name, if the server's own checks pass). For everybody it shows "Mira wants to fish with you" with an Add button (ui/addfriend.ts).
const KEY = storageKey('shakyfish.ref'); // the inviter, until a name is registered
const CARD = storageKey('shakyfish.addfriend'); // { id, link }, until the card was answered
const CODE = storageKey('shakyfish.linkcode'); // my own link code, as last heard from the server

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage blocked: the link just will not count */ } };

try {
  const url = new URL(globalThis.location.href);
  const ref = parseCode(url.searchParams.get('ref') ?? '');
  if (url.searchParams.has('ref')) {
    const link = url.searchParams.get('f') ?? '';
    if (ref) {
      if (!get(KEY)) put(KEY, ref);
      put(CARD, JSON.stringify({ id: ref, link: LINK_CODE_RE.test(link) ? link : null }));
    }
    url.searchParams.delete('ref');
    url.searchParams.delete('f');
    globalThis.history?.replaceState(null, '', url.pathname + url.search + url.hash); // the address stays tidy, and a reload does not re-use the code
  }
} catch { /* not in a browser */ }

export const pendingRef = () => get(KEY);
export const clearRef = () => put(KEY, null);
export const pendingCard = () => { try { const c = JSON.parse(get(CARD) as string); return parseCode(c?.id) ? c : null; } catch { return null; } };
export const clearCard = () => put(CARD, null);
export const rememberLinkCode = (code: string | null | undefined) => { if (LINK_CODE_RE.test(code ?? '')) put(CODE, code as string); };

export function inviteLink() {
  const id = getIdentity()?.publicId;
  if (!id || !globalThis.location) return '';
  const code = get(CODE);
  return `${globalThis.location.origin}${globalThis.location.pathname}?ref=${id}${code ? `&f=${code}` : ''}`;
}
