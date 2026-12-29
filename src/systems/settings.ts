// Player settings live apart from the save so a reset never wipes them.
import { storageKey } from './storageKey.ts';

const KEY = storageKey('shakyfish.settings.v1');
export interface Settings { shake: number; muted: boolean; music: number; sfx: number; batterySaver: boolean }
const defaults: Settings = { shake: 1, muted: false, music: 0.6, sfx: 0.8, batterySaver: false }; // Battery Saver is off unless the player turns it on

let data = { ...defaults };
try {
  const raw = globalThis.localStorage?.getItem(KEY);
  if (raw) data = { ...defaults, ...JSON.parse(raw) };
} catch (err) {
  console.warn('Could not read settings', err);
}

const listeners = new Set<(s: Settings) => void>();

export const settings = {
  get: () => data,
  set(patch: Partial<Settings>) {
    data = { ...data, ...patch };
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(data)); } catch (err) { console.warn('Could not save settings', err); }
    listeners.forEach((fn) => fn(data));
  },
  subscribe(fn: (s: Settings) => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
