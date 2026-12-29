import type PhaserNs from 'phaser';
import { bus } from '../systems/bus.ts';
import { LOGICAL_W, LOGICAL_H } from './scale.ts';

// Which part of the 960x540 picture is on the screen. The picture always covers the whole window, so there are never bars at the
// sides: a wide screen loses a little sky, a tall one a little at the sides. Phones are played sideways (see #rotate).
export const view = { x: 0, y: 0, w: LOGICAL_W, h: LOGICAL_H };

export function initView(game: PhaserNs.Game) {
  const apply = () => {
    const sw = window.innerWidth, sh = window.innerHeight, canvas = game.canvas;
    if (!canvas || !sw || !sh) return;
    const scale = Math.max(sw / LOGICAL_W, sh / LOGICAL_H), cw = LOGICAL_W * scale, ch = LOGICAL_H * scale;
    const left = (sw - cw) / 2, top = (sh - ch) * 0.55; // cut a little more sky than water
    Object.assign(canvas.style, { position: 'absolute', left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, width: `${Math.round(cw)}px`, height: `${Math.round(ch)}px`, margin: '0' });
    Object.assign(view, { x: -left / scale, y: -top / scale, w: sw / scale, h: sh / scale });
    game.scale.refresh();
    bus.emit('view', view);
  };
  game.events.once('ready', apply);
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 250));
  apply();
}

// Points a minigame's camera at its own area, as large as fits on the visible part of the picture.
//   box: { x, y, w, h } in game units
export function frameCamera(scene: PhaserNs.Scene, S: number, box: { x: number; y: number; w: number; h: number }) {
  const cam = scene.cameras.main;
  const k = Math.min(view.w / box.w, view.h / box.h, 1.6);
  cam.setOrigin(0, 0);
  cam.setZoom(S * k);
  cam.setScroll(box.x + box.w / 2 - (view.x + view.w / 2) / k, box.y + box.h / 2 - (view.y + view.h / 2) / k);
}
