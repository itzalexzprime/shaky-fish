import { storageKey } from '../systems/storageKey.ts';
import { randomKey, publicIdFromKey, formatCode, validateName } from '../../shared/names.ts';

// No accounts. A random secret key is made once and kept in this browser. The shareable "friend code" is a
// hash of it, so you can give your code to friends without giving anyone the power to act as you.
const KEY = storageKey('shakyfish.identity');
export interface Identity { key: string; publicId: string | null; name: string | null; registered: boolean }
let identity: Identity | null = null;
const listeners = new Set<(id: Identity | null) => void>();

function load(): Identity | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) as string);
    if (raw && typeof raw.key === 'string') return raw;
  } catch { /* none yet */ }
  return null;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(identity)); } catch { /* ignore */ }
  listeners.forEach((fn) => fn(identity));
}

// Creates the key on first use. Always safe to call.
export async function ensureIdentity() {
  if (!identity) identity = load();
  if (!identity) identity = { key: randomKey(), publicId: null, name: null, registered: false };
  if (!identity.publicId) { identity.publicId = await publicIdFromKey(identity.key); save(); }
  return identity;
}

export const getIdentity = () => identity;
export const friendCode = () => (identity?.publicId ? formatCode(identity.publicId) : null);
export const hasName = () => !!identity?.name;
export const isRegistered = () => !!identity?.registered && !!identity?.name;

export function setLocalName(name: string | null, registered: boolean) {
  identity = { ...identity, name, registered } as Identity;
  save();
}

// Connecting this device to an account: its key replaces ours. The old one is kept aside, never deleted.
export function importIdentity({ key, name }: { key: string; name?: string | null }) {
  const before = localStorage.getItem(KEY);
  if (before) localStorage.setItem(`${KEY}:replaced`, before);
  const previous = identity;
  const next = { key, publicId: null, name: name ?? null, registered: !!name };
  localStorage.setItem(KEY, JSON.stringify(next));
  identity = next;
  return () => { identity = previous; if (before === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, before); };
}

export function markUnregistered() {
  if (identity) { identity = { ...identity, registered: false }; save(); }
}

export { validateName };
