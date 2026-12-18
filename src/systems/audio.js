import { settings } from './settings.js';

// All sound is made here with the Web Audio API. No audio files, so everything is original.
// Music: a short generated loop per place and time of day. SFX: tiny synthesised sounds.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// root = MIDI note, scale = steps above the root, density = chance of a note per 8th step.
const TRACKS = {
  'shore:day': { root: 60, scale: [0, 2, 4, 7, 9], bpm: 92, wave: 'triangle', density: 0.55, pad: [0, 4, 7], seed: 11 },
  'shore:night': { root: 57, scale: [0, 3, 5, 7, 10], bpm: 66, wave: 'sine', density: 0.4, pad: [0, 3, 7], seed: 12 },
  'frost:day': { root: 62, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 72, wave: 'sine', density: 0.38, pad: [0, 4, 7], seed: 21, bell: true },
  'frost:night': { root: 55, scale: [0, 2, 3, 7, 8], bpm: 56, wave: 'sine', density: 0.3, pad: [0, 3, 7], seed: 22, bell: true },
  'murk:day': { root: 52, scale: [0, 1, 5, 7, 8], bpm: 68, wave: 'triangle', density: 0.36, pad: [0, 5, 7], seed: 31, drone: true },
  'rainbow:day': { root: 67, scale: [0, 2, 4, 7, 9, 11], bpm: 84, wave: 'sine', density: 0.5, pad: [0, 4, 7], seed: 41, bell: true },
  'rainbow:night': { root: 62, scale: [0, 2, 4, 7, 9], bpm: 60, wave: 'sine', density: 0.34, pad: [0, 4, 7], seed: 42, bell: true },
  'olymp:day': { root: 57, scale: [0, 2, 4, 5, 7, 9], bpm: 78, wave: 'triangle', density: 0.46, pad: [0, 4, 7], seed: 51 },
  'olymp:night': { root: 52, scale: [0, 2, 3, 5, 7], bpm: 58, wave: 'sine', density: 0.32, pad: [0, 3, 7], seed: 52 },
  'forge:day': { root: 48, scale: [0, 1, 4, 5, 7], bpm: 96, wave: 'sawtooth', density: 0.5, pad: [0, 5, 7], seed: 61, drone: true },
  'forge:night': { root: 45, scale: [0, 1, 4, 5, 8], bpm: 70, wave: 'sawtooth', density: 0.36, pad: [0, 5, 8], seed: 62, drone: true },
  'helios:day': { root: 65, scale: [0, 2, 4, 7, 9], bpm: 88, wave: 'triangle', density: 0.54, pad: [0, 4, 7], seed: 71 },
  'helios:night': { root: 60, scale: [0, 2, 4, 7, 9], bpm: 62, wave: 'sine', density: 0.34, pad: [0, 4, 7], seed: 72 },
  'underworld:day': { root: 46, scale: [0, 1, 3, 6, 7], bpm: 56, wave: 'sine', density: 0.28, pad: [0, 3, 6], seed: 81, drone: true },
  'underworld:night': { root: 43, scale: [0, 1, 3, 6, 8], bpm: 50, wave: 'sine', density: 0.24, pad: [0, 3, 6], seed: 82, drone: true },
  'palace:day': { root: 64, scale: [0, 2, 4, 7, 9], bpm: 74, wave: 'sine', density: 0.42, pad: [0, 4, 7], seed: 91, bell: true },
  'abyss:day': { root: 45, scale: [0, 2, 3, 7, 8], bpm: 44, wave: 'sine', density: 0.2, pad: [0, 3, 7], seed: 101, bell: true },
  'abyss:night': { root: 45, scale: [0, 2, 3, 7, 8], bpm: 44, wave: 'sine', density: 0.2, pad: [0, 3, 7], seed: 101, bell: true },
  'depths:day': { root: 40, scale: [0, 1, 5, 7, 8], bpm: 38, wave: 'sine', density: 0.16, pad: [0, 5, 7], seed: 111, bell: true },
  'depths:night': { root: 40, scale: [0, 1, 5, 7, 8], bpm: 38, wave: 'sine', density: 0.16, pad: [0, 5, 7], seed: 111, bell: true },
  'owl:day': { root: 50, scale: [0, 3, 5, 7, 10], bpm: 50, wave: 'sine', density: 0.26, pad: [0, 3, 7], seed: 121, bell: true },
  'owl:night': { root: 50, scale: [0, 3, 5, 7, 10], bpm: 50, wave: 'sine', density: 0.26, pad: [0, 3, 7], seed: 121, bell: true },
  'palace:night': { root: 59, scale: [0, 2, 4, 7, 9], bpm: 54, wave: 'sine', density: 0.3, pad: [0, 4, 7], seed: 92, bell: true },
  'murk:night': { root: 48, scale: [0, 1, 5, 7, 10], bpm: 60, wave: 'sawtooth', density: 0.3, pad: [0, 5, 8], seed: 32, drone: true, crickets: true },
};

TRACKS['spikes:day'] = TRACKS['frost:day'];
TRACKS['spikes:night'] = TRACKS['frost:night'];
TRACKS['null:day'] = TRACKS['abyss:night'] ?? TRACKS['depths:night'];
TRACKS['null:night'] = TRACKS['null:day'];

let ctx = null;
let master = null, musicGain = null, sfxGain = null, rainGain = null, noiseBuf = null;
let mood = { location: 'shore', night: false, weather: 'clear' };
let timer = null;
let current = null; // { key, track, step, nextTime, pattern, gain }
let unlocked = false;
let notesPlayed = 0;
let rainSrc = null;

function ensure() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.connect(master);
  sfxGain = ctx.createGain(); sfxGain.connect(master);
  rainGain = ctx.createGain(); rainGain.gain.value = 0; rainGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  return ctx;
}

function applyVolumes() {
  if (!ctx) return;
  const s = settings.get();
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
  musicGain.gain.setTargetAtTime(s.music * 0.32, t, 0.1);
  sfxGain.gain.setTargetAtTime(s.sfx * 0.6, t, 0.05);
}

// ---------- building blocks ----------
function tone({ f0, f1 = f0, dur = 0.2, type = 'sine', vol = 0.3, at = 0, dest = sfxGain, attack = 0.005 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
  notesPlayed += 1;
}

function noise({ dur = 0.3, vol = 0.2, from = 800, to = 800, at = 0, q = 0.7, dest = sfxGain }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

// ---------- sound effects ----------
const SFX = {
  click: () => tone({ f0: 520, f1: 700, dur: 0.06, type: 'triangle', vol: 0.18 }),
  cast: () => { noise({ dur: 0.35, vol: 0.18, from: 3000, to: 500, q: 0.9 }); tone({ f0: 300, f1: 120, dur: 0.25, type: 'sine', vol: 0.12 }); },
  splash: () => { noise({ dur: 0.45, vol: 0.28, from: 2200, to: 300, q: 0.5 }); tone({ f0: 180, f1: 70, dur: 0.2, vol: 0.2 }); },
  bite: () => { tone({ f0: 660, dur: 0.09, type: 'square', vol: 0.14 }); tone({ f0: 880, dur: 0.14, type: 'square', vol: 0.14, at: 0.1 }); },
  hit: () => tone({ f0: 700, f1: 1100, dur: 0.1, type: 'triangle', vol: 0.22 }),
  miss: () => tone({ f0: 200, f1: 90, dur: 0.22, type: 'sawtooth', vol: 0.16 }),
  catch: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, dur: 0.2, type: 'triangle', vol: 0.22, at: i * 0.08 })),
  rare: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone({ f0: f, dur: 0.32, type: 'triangle', vol: 0.22, at: i * 0.09 })),
  lost: () => { tone({ f0: 330, f1: 220, dur: 0.3, type: 'triangle', vol: 0.18 }); tone({ f0: 220, f1: 140, dur: 0.4, type: 'triangle', vol: 0.18, at: 0.22 }); },
  coin: () => { tone({ f0: 1318, dur: 0.1, type: 'square', vol: 0.12 }); tone({ f0: 1760, dur: 0.22, type: 'square', vol: 0.12, at: 0.08 }); },
  level: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, dur: 0.28, type: 'triangle', vol: 0.24, at: i * 0.1 })),
  achievement: () => [659, 784, 988].forEach((f, i) => tone({ f0: f, dur: 0.3, type: 'sine', vol: 0.24, at: i * 0.12 })),
  lightning: () => { noise({ dur: 0.7, vol: 0.5, from: 1800, to: 120, q: 0.4 }); tone({ f0: 90, f1: 40, dur: 0.6, type: 'sawtooth', vol: 0.2 }); },
  freeze: () => [1568, 1976, 2349].forEach((f, i) => tone({ f0: f, dur: 0.4, type: 'sine', vol: 0.12, at: i * 0.05 })),
  flip: () => { tone({ f0: 300, f1: 600, dur: 0.15, type: 'sawtooth', vol: 0.12 }); tone({ f0: 600, f1: 300, dur: 0.15, type: 'sawtooth', vol: 0.12, at: 0.15 }); },
  sail: () => { noise({ dur: 0.9, vol: 0.12, from: 500, to: 1500, q: 0.3 }); tone({ f0: 110, f1: 130, dur: 0.8, type: 'sine', vol: 0.12 }); },
  heartbeat: () => { tone({ f0: 62, f1: 38, dur: 0.22, type: 'sine', vol: 0.42 }); tone({ f0: 58, f1: 34, dur: 0.26, type: 'sine', vol: 0.34, at: 0.2 }); },
  gift: () => [784, 988, 1175, 1568].forEach((f, i) => tone({ f0: f, dur: 0.25, type: 'triangle', vol: 0.2, at: i * 0.07 })),
};

// ---------- music ----------
function buildPattern(track) {
  const rnd = mulberry32(track.seed);
  const notes = []; // 64 eighth-note steps: 4 bars of 16
  let idx = Math.floor(track.scale.length / 2);
  for (let i = 0; i < 64; i++) {
    if (i % 16 === 0 || rnd() < track.density) {
      idx = Math.max(0, Math.min(track.scale.length * 2 - 1, idx + Math.round((rnd() - 0.5) * 4)));
      const oct = Math.floor(idx / track.scale.length);
      notes.push(track.root + 12 + track.scale[idx % track.scale.length] + oct * 12);
    } else notes.push(null);
  }
  return notes;
}

function scheduleStep(cur) {
  const { track, step, nextTime, pattern, gain } = cur;
  const eighth = 60 / track.bpm / 2;
  const at = Math.max(0, nextTime - ctx.currentTime);
  const n = pattern[step % 64];
  if (n != null) {
    tone({ f0: midi(n), dur: track.bell ? 1.6 : 0.9, type: track.wave, vol: track.bell ? 0.2 : 0.16, at, dest: gain, attack: track.bell ? 0.004 : 0.02 });
    if (track.bell) tone({ f0: midi(n) * 2, dur: 0.7, type: 'sine', vol: 0.06, at, dest: gain });
  }
  if (step % 16 === 0) {
    tone({ f0: midi(track.root - 12), dur: 3.2, type: 'sine', vol: 0.22, at, dest: gain, attack: 0.08 });
    if (track.drone) tone({ f0: midi(track.root - 24), dur: 4.5, type: 'triangle', vol: 0.12, at, dest: gain, attack: 0.5 });
  }
  if (step % 32 === 0) for (const p of track.pad) tone({ f0: midi(track.root + p), dur: 6, type: 'sine', vol: 0.07, at, dest: gain, attack: 1.2 });
  if (track.crickets && step % 2 === 0) { tone({ f0: 4200, dur: 0.03, type: 'square', vol: 0.012, at, dest: gain }); tone({ f0: 4200, dur: 0.03, type: 'square', vol: 0.012, at: at + 0.06, dest: gain }); }
  cur.step += 1;
  cur.nextTime += eighth;
}

function tick() {
  if (!ctx || !current || ctx.state !== 'running') return;
  while (current.nextTime < ctx.currentTime + 0.35) scheduleStep(current);
}

function trackKey() {
  return `${mood.location}:${mood.night ? 'night' : 'day'}`;
}

function startTrack() {
  if (!ctx || !unlocked) return;
  const key = trackKey();
  if (current?.key === key) return;
  const old = current;
  if (old) { old.gain.gain.cancelScheduledValues(ctx.currentTime); old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.6); setTimeout(() => old.gain.disconnect(), 2500); }
  const track = TRACKS[key] ?? TRACKS['shore:day'];
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
  gain.connect(musicGain);
  current = { key, track, step: 0, nextTime: ctx.currentTime + 0.1, pattern: buildPattern(track), gain };
  if (!timer) timer = setInterval(tick, 120);
}

function updateRain() {
  if (!ctx) return;
  const wet = mood.weather === 'rain' || mood.weather === 'storm';
  if (wet && !rainSrc) {
    rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf; rainSrc.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
    rainSrc.connect(f); f.connect(rainGain); rainSrc.start();
  }
  const s = settings.get();
  rainGain.gain.setTargetAtTime(wet ? (mood.weather === 'storm' ? 0.12 : 0.06) * s.sfx * (s.muted ? 0 : 1) : 0, ctx.currentTime, 0.6);
}

import { whenHidden, whenVisible } from './lifecycle.js';

export const audio = {
  // Background: stop the music scheduler and suspend the audio context, so a locked phone is not kept awake by sound.
  suspend() {
    if (timer) { clearInterval(timer); timer = null; }
    ctx?.suspend?.();
  },
  resume() {
    if (!ctx || !unlocked) return;
    ctx.resume?.().then(() => { if (current && !timer) timer = setInterval(tick, 120); startTrack(); updateRain(); });
  },
  // Browsers only allow sound after a click or key press. Called on the first one.
  unlock() {
    if (unlocked) return;
    if (!ensure()) return;
    unlocked = true;
    ctx.resume?.().then(() => { startTrack(); updateRain(); });
    startTrack(); updateRain();
  },
  setMood(next) {
    const changed = trackKey() !== `${next.location ?? mood.location}:${(next.night ?? mood.night) ? 'night' : 'day'}` || next.weather !== mood.weather;
    mood = { ...mood, ...next };
    if (changed && ctx) { startTrack(); updateRain(); }
  },
  play(name) {
    if (!unlocked || !ctx || settings.get().muted) return;
    try { SFX[name]?.(); } catch (err) { console.warn('sfx failed', name, err); }
  },
  // For tests: what is the engine doing?
  state() {
    return { supported: !!(globalThis.AudioContext ?? globalThis.webkitAudioContext), unlocked, running: ctx?.state ?? 'none', track: current?.key ?? null, notesPlayed, rain: !!rainSrc, muted: settings.get().muted, masterGain: master ? Number(master.gain.value.toFixed(2)) : null };
  },
  sfxNames: () => Object.keys(SFX),
  tracks: () => Object.keys(TRACKS),
};

settings.subscribe(() => { applyVolumes(); updateRain(); });

// First interaction unlocks audio.
if (typeof window !== 'undefined') {
  const once = () => { audio.unlock(); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); window.removeEventListener('touchstart', once); };
  window.addEventListener('pointerdown', once);
  window.addEventListener('keydown', once);
  window.addEventListener('touchstart', once, { passive: true });
}

whenHidden(() => audio.suspend());
whenVisible(() => audio.resume());
