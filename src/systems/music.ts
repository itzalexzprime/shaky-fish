// The music: recorded lo-fi tracks (see src/audio/CREDITS.md). Only the track that is playing is downloaded.
const files = import.meta.glob<string>('../audio/*.mp3', { eager: true, query: '?url', import: 'default' });
const url = (name: string) => files[`../audio/${name}.mp3`];

// What fits where. A mood plays its tracks one after another, for ever.
const MOODS: Record<string, string[]> = {
  day: ['keeping-cool', 'windows-down'],
  night: ['everything-you-ever-dreamed', 'laundry-on-the-wire'],
  winter: ['first-snow', 'snow-drift'],
  deep: ['two-hour-delay'],
  titan: ['windows-down'],
};
const DEEP = new Set(['abyss', 'depths', 'underworld', 'null']);
const WINTER = new Set(['frost', 'spikes']);
export const moodFor = ({ location, season, night, titan }: { location: string; season: string; night: boolean; titan?: boolean }) => (titan ? 'titan' : DEEP.has(location) ? 'deep' : WINTER.has(location) || season === 'winter' ? 'winter' : night ? 'night' : 'day');
export const moodTracks = () => Object.values(MOODS).flat();

const FADE = 1.6; // seconds
interface Playing { mood: string; name: string; el: HTMLAudioElement; gain: GainNode }
let ctx: AudioContext | null = null, out: AudioNode | null = null, now: Playing | null = null; // now: { mood, name, el, gain }
const turn: Record<string, number> = {}; // mood -> which of its tracks comes next

export function connectMusic(context: AudioContext, destination: AudioNode) { ctx = context; out = destination; }

function fadeOut(old: Playing | null) {
  if (!old) return;
  old.gain.gain.setTargetAtTime(0, (ctx as AudioContext).currentTime, FADE / 3);
  setTimeout(() => { old.el.pause(); old.el.removeAttribute('src'); old.el.load(); old.gain.disconnect(); }, FADE * 1500);
}

export function playMood(mood: string, { next = false } = {}) {
  if (!ctx || (now?.mood === mood && !next)) return;
  const list = MOODS[mood], i = (turn[mood] ?? 0) % list.length;
  turn[mood] = i + 1;
  const old = now, el = new Audio(url(list[i])), gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 2);
  ctx.createMediaElementSource(el).connect(gain);
  gain.connect(out as AudioNode);
  const mine = { mood, name: list[i], el, gain };
  el.addEventListener('ended', () => { if (now === mine) playMood(mood, { next: true }); });
  now = mine;
  fadeOut(old);
  el.play().catch(() => { /* not allowed yet, or offline: silence, and the next change of mood tries again */ });
}

export const pauseMusic = () => now?.el.pause();
export const resumeMusic = () => { now?.el.play().catch(() => {}); };
export const nowPlaying = () => (now ? { mood: now.mood, track: now.name, seconds: Math.round(now.el.currentTime), paused: now.el.paused } : null);
