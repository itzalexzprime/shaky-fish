import { settings } from './settings.ts';

import { connectMusic, playMood, moodFor, pauseMusic, resumeMusic, nowPlaying, moodTracks, nudgeMusic } from './music.ts';

// Sound effects are made here with the Web Audio API. The music is recorded (music.ts) and runs through the same volume controls.

let ctx: AudioContext | null = null;
let master: GainNode | null = null, musicGain: GainNode | null = null, sfxGain: GainNode | null = null, rainGain: GainNode | null = null, noiseBuf: AudioBuffer | null = null;
let mood = { location: 'shore', night: false, weather: 'clear', season: 'summer', titan: false };
let unlocked = false;
let notesPlayed = 0;
let rainSrc: AudioBufferSourceNode | null = null;
type Mood = typeof mood;
interface Tone { f0: number; f1?: number; dur?: number; type?: OscillatorType; vol?: number; at?: number; dest?: GainNode | null; attack?: number }
interface Noise { dur?: number; vol?: number; from?: number; to?: number; at?: number; q?: number; dest?: GainNode | null }

function ensure() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.connect(master);
  sfxGain = ctx.createGain(); sfxGain.connect(master);
  rainGain = ctx.createGain(); rainGain.gain.value = 0; rainGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  connectMusic(ctx, musicGain);
  applyVolumes();
  return ctx;
}

function applyVolumes() {
  if (!ctx) return;
  const s = settings.get();
  const t = ctx.currentTime;
  (master as GainNode).gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
  (musicGain as GainNode).gain.setTargetAtTime(s.music * 0.7, t, 0.1);
  (sfxGain as GainNode).gain.setTargetAtTime(s.sfx * 0.6, t, 0.05);
}

// ---------- building blocks ----------
function tone({ f0, f1 = f0, dur = 0.2, type = 'sine', vol = 0.3, at = 0, dest = sfxGain, attack = 0.005 }: Tone) {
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
  o.connect(g); g.connect(dest as GainNode);
  o.start(t); o.stop(t + dur + 0.05);
  notesPlayed += 1;
}

function noise({ dur = 0.3, vol = 0.2, from = 800, to = 800, at = 0, q = 0.7, dest = sfxGain }: Noise) {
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
  src.connect(f); f.connect(g); g.connect(dest as GainNode);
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

const startMusic = () => { if (ctx && unlocked) playMood(moodFor(mood)); };

function updateRain() {
  if (!ctx) return;
  const wet = mood.weather === 'rain' || mood.weather === 'storm';
  if (wet && !rainSrc) {
    rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf; rainSrc.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
    rainSrc.connect(f); f.connect(rainGain as GainNode); rainSrc.start();
  }
  const s = settings.get();
  (rainGain as GainNode).gain.setTargetAtTime(wet ? (mood.weather === 'storm' ? 0.12 : 0.06) * s.sfx * (s.muted ? 0 : 1) : 0, ctx.currentTime, 0.6);
}

import { whenHidden, whenVisible } from './lifecycle.ts';

export const audio = {
  // Background: stop the music and suspend the audio context, so a locked phone is not kept awake by sound.
  suspend() {
    pauseMusic();
    ctx?.suspend?.();
  },
  resume() {
    if (!ctx || !unlocked) return;
    ctx.resume?.().then(() => { resumeMusic(); startMusic(); updateRain(); });
  },
  // Browsers only allow sound after a click or key press. Called on the first one.
  unlock() {
    if (unlocked) return;
    if (!ensure()) return;
    unlocked = true;
    (ctx as AudioContext).resume?.().then(() => updateRain());
    startMusic(); updateRain();
  },
  setMood(next: Partial<Mood>) {
    const wasWeather = mood.weather;
    mood = { ...mood, ...next };
    if (!ctx) return;
    startMusic(); // does nothing while the mood stays the same
    if (mood.weather !== wasWeather) updateRain();
  },
  play(name: string) {
    if (!unlocked || !ctx || settings.get().muted) return;
    try { (SFX as Record<string, () => void>)[name]?.(); } catch (err) { console.warn('sfx failed', name, err); }
  },
  // For tests: what is the engine doing?
  state() {
    return { supported: !!(globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext), unlocked, running: ctx?.state ?? 'none', music: nowPlaying(), notesPlayed, rain: !!rainSrc, muted: settings.get().muted, masterGain: master ? Number(master.gain.value.toFixed(2)) : null };
  },
  sfxNames: () => Object.keys(SFX),
  tracks: moodTracks,
};

settings.subscribe(() => { applyVolumes(); updateRain(); });

// Phones allow sound only from the end of a tap (not from the touch that starts it), and may take it away again after a call.
// So every tap checks that the sound is really running. It costs nothing when it is.
if (typeof window !== 'undefined') {
  const tap = () => {
    if (!unlocked) audio.unlock();
    else if (ctx && ctx.state !== 'running') ctx.resume?.().catch(() => {});
    nudgeMusic();
  };
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, tap, { passive: true, capture: true });
}

whenHidden(() => audio.suspend());
whenVisible(() => audio.resume());
