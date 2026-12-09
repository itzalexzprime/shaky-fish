// node --test tools/test/power.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { settings } = await import('../../src/systems/settings.js');
const power = await import('../../src/systems/power.js');

test('Battery Saver is off by default, and then nothing is lowered', () => {
  assert.equal(settings.get().batterySaver, false);
  assert.equal(power.batterySaver(), false);
  assert.equal(power.quality(), 1, 'full particle counts');
  assert.equal(power.fpsLimit(), 0, 'no frame limit: the game runs at the screen rate, so 60 FPS stays 60 FPS (never 30 by default)');
  assert.equal(power.scaleCap(), 2, 'the canvas is capped at 2x, never 3x');
});

test('turning Battery Saver on lowers resolution, particles and FPS, and asks for a restart', () => {
  let reloaded = 0;
  power.setBatterySaver(true, () => { reloaded++; });
  assert.equal(settings.get().batterySaver, true);
  assert.equal(power.scaleCap(), 1);
  assert.equal(power.quality(), 0.5);
  assert.equal(power.fpsLimit(), 30);
  return new Promise((resolve) => setTimeout(() => { assert.equal(reloaded, 1, 'the page restarts once to apply the new canvas size'); power.setBatterySaver(false, () => {}); assert.equal(power.fpsLimit(), 0); resolve(); }, 450));
});

test('the render scale never exceeds the cap, even on a 3x phone', async () => {
  settings.set({ batterySaver: false });
  globalThis.window = { devicePixelRatio: 3, innerWidth: 1440, innerHeight: 1200 };
  const { S } = await import('../../src/art/scale.js?default');
  assert.equal(S, 2);
  settings.set({ batterySaver: true });
  const { S: saver } = await import('../../src/art/scale.js?saver');
  assert.equal(saver, 1);
  settings.set({ batterySaver: false });
  delete globalThis.window;
});

test('background: timers stop while hidden and run again when the tab comes back', async () => {
  const listeners = {};
  globalThis.document = { hidden: false, addEventListener: (n, f) => { listeners[n] = f; } };
  const { visibleInterval, whenHidden, whenVisible } = await import('../../src/systems/lifecycle.js?bg');
  let ticks = 0, hid = 0, vis = 0;
  whenHidden(() => hid++); whenVisible(() => vis++);
  const stop = visibleInterval(() => ticks++, 20);
  await new Promise((r) => setTimeout(r, 70));
  const running = ticks;
  assert.ok(running >= 2);
  document.hidden = true; listeners.visibilitychange();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(ticks, running, 'nothing ticks while hidden');
  document.hidden = false; listeners.visibilitychange();
  await new Promise((r) => setTimeout(r, 70));
  assert.ok(ticks > running, 'ticking again after coming back');
  assert.deepEqual([hid, vis], [1, 1]);
  stop();
  delete globalThis.document;
});
