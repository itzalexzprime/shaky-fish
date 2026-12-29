// Dev-only performance overlay (dev server and `vite build --mode profile`; production builds do not contain this file).
// Shows frame time, CPU time per frame (JS update + render submission), draw calls, objects, tweens and memory,
import type Phaser from 'phaser';
import { profSections, profReset } from '../systems/profile.ts';
import { applyAdminState } from '../systems/adminState.ts';
// and exposes window.__perf.snapshot() so numbers can be compared before and after a change.
declare global {
  interface Performance { memory?: { usedJSHeapSize: number } }
  var __game: Phaser.Game | undefined;
  var __perf: { snapshot: () => object; reset: () => void; world?: (w: object | null) => void } | undefined;
}

const KEEP = 240; // frames kept for the averages

export function installPerfOverlay(game: Phaser.Game) {
  const frames: { frame: number; cpu: number; draws: number }[] = []; // { frame, cpu, draws }
  let t0 = 0, last = 0, draws = 0;
  const gl = (game.renderer as Phaser.Renderer.WebGL.WebGLRenderer | undefined)?.gl as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined> | undefined;
  if (gl) {
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = gl[fn]?.bind(gl);
      if (orig) gl[fn] = (...a: unknown[]) => { draws++; return orig(...a); };
    }
  }
  game.events.on('prestep', () => { t0 = performance.now(); draws = 0; });
  game.events.on('postrender', () => {
    const now = performance.now();
    if (last) frames.push({ frame: now - last, cpu: now - t0, draws });
    last = now;
    if (frames.length > KEEP) frames.shift();
  });
  const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a: number, b: number) => a + b, 0) / xs.length : 0);

  function snapshot() {
    const f = frames.map((x) => x.frame), c = frames.map((x) => x.cpu), d = frames.map((x) => x.draws);
    const scenes = game.scene.getScenes(true);
    return {
      frames: frames.length,
      fps: f.length ? Math.round(1000 / avg(f)) : 0,
      frameMs: { avg: +avg(f).toFixed(2), p95: +pct(f, 0.95).toFixed(2) },
      cpuMs: { avg: +avg(c).toFixed(2), p95: +pct(c, 0.95).toFixed(2) },
      drawCalls: Math.round(avg(d)),
      objects: scenes.reduce((n: number, s) => n + s.children.length, 0),
      tweens: scenes.reduce((n: number, s) => n + s.tweens.getTweens().length, 0),
      textures: game.textures.getTextureKeys().length,
      heapMB: performance.memory ? +(performance.memory!.usedJSHeapSize / 1048576).toFixed(1) : null,
      canvas: `${game.canvas.width}x${game.canvas.height}`,
      scenes: scenes.map((s) => s.scene.key),
      sections: profSections(), // average ms per frame spent in each marked part of the lake drawing
    };
  }
  const reset = () => { frames.length = 0; profReset(); };
  globalThis.__game = game; // dev and profile builds only
  globalThis.__perf = { snapshot, reset };
  // pin the world (for repeatable measurements): __perf.world({ season: 'winter', night: false, weather: 'snow' }), __perf.world(null) to release
  globalThis.__perf.world = (w: object | null) => applyAdminState({ rev: Math.random(), events: [], world: w ? { ...w, until: null } : null }, Date.now());

  if (!new URLSearchParams(location.search).has('perf')) return; // the meter covers a corner of the game, so it has to be asked for
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99;margin:0;padding:6px 8px;background:rgba(0,0,0,.72);color:#9fe4c0;font:11px/14px ui-monospace,Consolas,monospace;pointer-events:none;border-radius:4px;white-space:pre';
  document.body.append(box);
  setInterval(() => {
    const s = snapshot();
    box.textContent = `${s.fps} fps   frame ${s.frameMs.avg} ms (p95 ${s.frameMs.p95})\ncpu   ${s.cpuMs.avg} ms (p95 ${s.cpuMs.p95})\ndraws ${s.drawCalls}   objects ${s.objects}   tweens ${s.tweens}\nheap  ${s.heapMB ?? 'n/a'} MB   canvas ${s.canvas}`;
  }, 500);
}
