import type PhaserNs from 'phaser';
import { scaleCap } from '../systems/power.ts';

// The game is designed on a 960x540 canvas. To stay sharp on big and high-density screens we draw
// it S times larger and zoom every camera by S, so all the drawing code keeps its 960x540 numbers.
export const LOGICAL_W = 960;
export const LOGICAL_H = 540;

function pickScale() {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(window.innerWidth / LOGICAL_W, window.innerHeight / LOGICAL_H) * dpr;
  return Math.min(scaleCap(), Math.max(1, Math.ceil(fit - 0.05))); // capped (2x by default, 1x in Battery Saver): a 3x canvas is 2.25x the pixels for almost no visible gain
}

export const S = pickScale();

// Call at the start of every scene's create().
export function fitCamera(scene: PhaserNs.Scene) {
  const cam = scene.cameras.main;
  cam.setOrigin(0, 0);
  cam.setZoom(S);
  cam.setScroll(0, 0);
}
