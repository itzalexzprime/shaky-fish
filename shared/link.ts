// A shared account across devices: a short-lived link connects a device, then each keeps the save in step.
// Read by the game and the server.
export const LINK = {
  ttlMs: 60 * 1000, // how long a link works
  codeLength: 10,
  maxCodes: 5, // new links made in a row before the screen stops by itself
  pollMs: 5000, // how often the sending screen asks whether the game has arrived
  keepDoneMs: 10 * 60 * 1000, // how long the sending screen can still learn that the other device connected
};

export const CLOUD = {
  maxSaveChars: 1500000, // about 10,000 fish in the bag; a stored value may be 2 MB at most
  settleMs: 4 * 1000, // a change is uploaded this long after it happens, so a quick switch to the other device finds it
  minGapMs: 20 * 1000, // but never more often than this (the free plan allows 100,000 database writes a day for everyone)
  pushEveryMs: 45 * 1000, // safety net: a connected device uploads at least this often if something changed
  minPushMs: 5 * 1000, // the server refuses uploads closer together than this
  recheckAfterIdleMs: 20 * 1000, // touching the game after this long checks for newer progress first
};

// No 0/O or 1/I/L, so a code can be typed by hand.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = new RegExp(`^[${ALPHABET}]{${LINK.codeLength}}$`);

export function newLinkCode() {
  const limit = 256 - (256 % ALPHABET.length); // bytes above this would favour the first letters
  let out = '';
  while (out.length < LINK.codeLength) {
    for (const b of (globalThis as unknown as { crypto: Crypto }).crypto.getRandomValues(new Uint8Array(16))) {
      if (b < limit && out.length < LINK.codeLength) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

export const formatLinkCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

// Accepts a whole link, or just the code with any spacing or case. Returns the clean code or null.
export function parseLink(input: unknown): string | null {
  const raw = String(input ?? '').trim();
  const fromUrl = /[?&]link=([^&#]*)/i.exec(raw)?.[1];
  const code = (fromUrl ?? raw).toUpperCase().replace(/[\s-]/g, '');
  return CODE_RE.test(code) ? code : null;
}
