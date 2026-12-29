// In dev mode only, ?profile=NAME gives a separate save, settings and online identity in the same browser (handy for
// testing two players side by side). Production builds ignore page-address switches, so nobody can open a hidden profile.
const raw = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('profile') : null;
export const PROFILE = raw && /^[a-z0-9_-]{1,12}$/i.test(raw) ? raw : null;
export const storageKey = (base: string) => (PROFILE ? `${base}:${PROFILE}` : base);
