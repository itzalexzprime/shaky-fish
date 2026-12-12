import { sha256 } from './sha256.js';
// Player identity helpers. There are no accounts: a random secret key lives in the browser, and the
// shareable public ID ("friend code") is a hash of it, so sharing the code never shares the key.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // base32

export const KEY_RE = /^[a-f0-9]{32,64}$/;
export const CODE_RE = /^[A-Z2-7]{12}$/;

export function randomKey() {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function base32(bytes, length) {
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < length) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (out.length >= length) break;
  }
  return out;
}

// publicId (12 characters) from the secret key.
export async function publicIdFromKey(key) {
  const data = new TextEncoder().encode(`shaky-fish:${key}`);
  // Browsers only offer crypto.subtle on https and localhost. Elsewhere (a phone testing over Wi-Fi) the bundled
  // SHA-256 gives the same bytes, so the id does not change.
  const hash = globalThis.crypto.subtle
    ? new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', data))
    : Uint8Array.from(sha256(`shaky-fish:${key}`).match(/../g), (h) => parseInt(h, 16));
  return base32(hash, 12);
}

export const formatCode = (id) => `${id.slice(0, 4)}-${id.slice(4, 8)}-${id.slice(8, 12)}`;

// Accepts "abcd-efgh-jklm", spaces, any case. Returns the clean 12 characters or null.
export function parseCode(input) {
  const clean = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  return CODE_RE.test(clean) ? clean : null;
}

// ---- display names ----
export const NAME_MIN = 3;
export const NAME_MAX = 16;
const NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]*[A-Za-z0-9])?$/;

// Very basic filter: a short blocklist checked after undoing common letter swaps. It will miss clever
// spellings and can catch innocent names. It is a speed bump, not a guarantee.
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'dick', 'cock', 'pussy', 'slut', 'whore', 'rape', 'nazi', 'hitler', 'asshole', 'bastard', 'porn', 'penis', 'vagina', 'retard', 'kike', 'spic', 'twat'];
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };

export function normalizeForFilter(name) {
  return String(name).toLowerCase().split('').map((c) => SWAPS[c] ?? c).join('').replace(/[^a-z]/g, '');
}

export function validateName(raw) {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (name.length < NAME_MIN) return { ok: false, reason: `Use at least ${NAME_MIN} characters` };
  if (name.length > NAME_MAX) return { ok: false, reason: `Use at most ${NAME_MAX} characters` };
  if (!NAME_RE.test(name)) return { ok: false, reason: 'Use letters, numbers, spaces, dashes and underscores' };
  const flat = normalizeForFilter(name);
  if (BLOCKED.some((w) => flat.includes(w))) return { ok: false, reason: 'Please choose a different name' };
  return { ok: true, name };
}
