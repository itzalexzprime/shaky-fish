import { settings } from './settings.ts';

// Everything about saving battery in one place. Battery Saver is OFF by default and never turns itself on:
// the game only suggests it (ui/battery.ts) when the battery is low and unplugged.
//   on:  a lower render resolution, fewer particles, lighter weather and fog, and 30 FPS
export const POWER = {
  maxScale: 2, // the canvas is never drawn more than 2x the 960x540 design size (a 3x canvas is 2.25 times the pixels for almost no visible gain)
  saverMaxScale: 1,
  saverFps: 30,
  suggestAt: 0.2, // the low-battery popup appears at or below this charge (and only while unplugged)
  saverQuality: 0.5, // particle counts and fog layers are multiplied by this
};

export const batterySaver = () => !!settings.get().batterySaver;
export const quality = () => (batterySaver() ? POWER.saverQuality : 1);
export const scaleCap = () => (batterySaver() ? POWER.saverMaxScale : POWER.maxScale);
// Phaser's frame limit: 0 means "as fast as the screen refreshes" (the normal case, so 60 FPS stays 60 FPS)
export const fpsLimit = () => (batterySaver() ? POWER.saverFps : 0);

// Turning Battery Saver on or off changes the canvas size, so the page restarts to apply it (the save is flushed first).
export function setBatterySaver(on: boolean, reload = globalThis.location?.reload?.bind(globalThis.location)) {
  settings.set({ batterySaver: !!on });
  setTimeout(() => reload?.(), 350);
}
