// ?profile=NAME gives a separate save, settings and online identity in the same browser. It is handy for
// testing two players side by side and for letting two people share one computer.
const raw = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('profile') : null;
export const PROFILE = raw && /^[a-z0-9_-]{1,12}$/i.test(raw) ? raw : null;
export const storageKey = (base) => (PROFILE ? `${base}:${PROFILE}` : base);
