// Player settings live apart from the save so a reset never wipes them.
import { storageKey } from './storageKey.js';

const KEY = storageKey('shakyfish.settings.v1');
const defaults = { shake: 1, muted: false, music: 0.6, sfx: 0.8, batterySaver: false }; // Battery Saver is off unless the player turns it on

let data = { ...defaults };
try {
  const raw = globalThis.localStorage?.getItem(KEY);
  if (raw) data = { ...defaults, ...JSON.parse(raw) };
} catch (err) {
  console.warn('Could not read settings', err);
}

const listeners = new Set();

export const settings = {
  get: () => data,
  set(patch) {
    data = { ...data, ...patch };
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(data)); } catch (err) { console.warn('Could not save settings', err); }
    listeners.forEach((fn) => fn(data));
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
