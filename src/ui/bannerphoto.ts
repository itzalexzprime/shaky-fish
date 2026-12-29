import { h, setText } from './dom.ts';
import type { On } from './dom.ts';
import { modal, button, screenOpen } from './link.ts';
import { toast } from './overlays.ts';
import { openMenu } from './menus-bridge.ts';
import { store } from '../systems/store.ts';
import { bannerCanvas, toPixels } from '../art/banner.ts';
import { BANNER } from '../../shared/banner.ts';
import * as banner from '../online/banner.ts';
import * as net from '../online/net.ts';

// My own photo as a banner: pick, move and zoom, see the pixel art at once, send. The photo itself never leaves the device.
const MAX_SIDE = 1600, MAX_FILE = 30 * 1024 * 1024;

async function readPhoto(file: File): Promise<HTMLCanvasElement | null> {
  if (!file.type.startsWith('image/') || file.size > MAX_FILE) return null;
  try {
    const img = await createImageBitmap(file), k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    (c.getContext('2d') as CanvasRenderingContext2D).drawImage(img, 0, 0, c.width, c.height);
    img.close?.();
    return c;
  } catch { return null; }
}

export function pickPhoto() {
  if (screenOpen()) return;
  if (!net.canAct()) return toast('This needs the world server. Everything else works without it.');
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    const photo = await readPhoto(file);
    if (photo) edit(photo); else toast('That file is not a picture the game can read');
  });
  document.body.append(input); // Safari only opens the picker for an element on the page
  input.click();
}

function edit(photo: HTMLCanvasElement) {
  openMenu(null);
  const m = modal('Your banner');
  const leave = () => { m.close(); setTimeout(() => openMenu('profile'), 200); };
  const work = document.createElement('canvas'); work.width = BANNER.w; work.height = BANNER.h;
  const g = work.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const fit = Math.max(BANNER.w / photo.width, BANNER.h / photo.height);
  let zoom = 1, cx = photo.width / 2, cy = photo.height / 2, pixels = '', queued = false;
  const view = h('div', { class: 'photo-view' });

  const draw = () => {
    queued = false;
    const k = fit * zoom, w = BANNER.w / k, t = BANNER.h / k;
    cx = Math.min(photo.width - w / 2, Math.max(w / 2, cx)); cy = Math.min(photo.height - t / 2, Math.max(t / 2, cy));
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, BANNER.w, BANNER.h); // see-through pictures get a white ground
    g.drawImage(photo, cx - w / 2, cy - t / 2, w, t, 0, 0, BANNER.w, BANNER.h);
    pixels = toPixels(work);
    view.replaceChildren(bannerCanvas({}, pixels));
  };
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  let from: { x: number; y: number } | null = null;
  view.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    if (!from) return;
    const k = fit * zoom * (view.clientWidth / BANNER.w);
    cx -= (e.clientX - from.x) / k; cy -= (e.clientY - from.y) / k;
    from = { x: e.clientX, y: e.clientY };
    redraw();
  });
  for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, () => { from = null; });

  const slider = h('input', { type: 'range', min: 100, max: 500, value: 100, 'aria-label': 'Zoom', oninput: (e: On<HTMLInputElement>) => { zoom = Number(e.target.value) / 100; redraw(); } });
  const note = h('p', { class: 'muted small', role: 'status' }, 'Drag to move it. A robot and the owner of the game look at it before others see it');
  const send: HTMLButtonElement = button('Use this picture', async () => {
    send.disabled = true;
    setText(note, 'Checking…');
    const r = await banner.upload(pixels);
    send.disabled = false;
    if (!r.ok) { setText(note, r.reason); return; }
    const s = store.get();
    store.set({ cosmetics: { ...s.cosmetics, banner: { ...(s.cosmetics.banner ?? { scene: 'pier', fish: [] }), photo: true } } });
    toast('Sent. You see it already, others after it was checked');
    leave();
  });
  m.show(view, h('label', { class: 'photo-zoom' }, h('span', {}, 'Zoom'), slider), note, h('div', { class: 'row center gap' }, send, button('Cancel', leave, true)));
  draw();
}
