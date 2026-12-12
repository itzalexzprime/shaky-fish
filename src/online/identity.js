import { storageKey } from '../systems/storageKey.js';
import { randomKey, publicIdFromKey, formatCode, validateName } from '../../shared/names.js';

// No accounts. A random secret key is made once and kept in this browser. The shareable "friend code" is a
// hash of it, so you can give your code to friends without giving anyone the power to act as you.
const KEY = storageKey('shakyfish.identity');
let identity = null;
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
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
export const onIdentity = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function setLocalName(name, registered) {
  identity = { ...identity, name, registered };
  save();
}

// Connecting this device to an account: its key replaces ours. The old one is kept aside, never deleted.
export function importIdentity({ key, name }) {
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
