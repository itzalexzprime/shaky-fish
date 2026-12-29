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
// Two players that take turns, so one track can fade into the next. They are made during the player's first tap and used for ever:
// a phone lets a player that was started by a tap play again later, but refuses a new one.
interface Deck { el: HTMLAudioElement; gain: GainNode; stop?: ReturnType<typeof setTimeout> }
interface Playing { mood: string; name: string; deck: Deck; el: HTMLAudioElement }
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let ctx: AudioContext | null = null, decks: Deck[] = [], now: Playing | null = null;
const turn: Record<string, number> = {}; // mood -> which of its tracks comes next

export function connectMusic(context: AudioContext, destination: AudioNode) {
  ctx = context;
  decks = [0, 1].map(() => {
    const el = new Audio(SILENCE), gain = context.createGain();
    gain.gain.value = 0;
    context.createMediaElementSource(el).connect(gain);
    gain.connect(destination);
    el.addEventListener('ended', () => { if (now?.el === el) playMood(now.mood, { next: true }); });
    el.play().catch(() => {});
    return { el, gain };
  });
}

function fadeOut(deck: Deck | undefined) {
  if (!deck || !ctx) return;
  deck.gain.gain.cancelScheduledValues(ctx.currentTime);
  deck.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
  deck.stop = setTimeout(() => deck.el.pause(), FADE * 1500);
}

export function playMood(mood: string, { next = false } = {}) {
  if (!ctx || !decks.length || (now?.mood === mood && !next)) return;
  const list = MOODS[mood], i = (turn[mood] ?? 0) % list.length;
  turn[mood] = i + 1;
  const old = now?.deck, deck = decks[0] === old ? decks[1] : decks[0];
  clearTimeout(deck.stop);
  now = { mood, name: list[i], deck, el: deck.el };
  fadeOut(old);
  deck.el.src = url(list[i]);
  deck.gain.gain.cancelScheduledValues(ctx.currentTime);
  deck.gain.gain.setTargetAtTime(1, ctx.currentTime, FADE / 2);
  deck.el.play().catch(() => { /* not allowed yet, or offline: the next tap tries again (nudgeMusic) */ });
}

// Called on every tap: starts the track if the phone refused or stopped it.
export function nudgeMusic() { if (now?.el.paused && !document.hidden) now.el.play().catch(() => {}); }

export const pauseMusic = () => now?.el.pause();
export const resumeMusic = () => { now?.el.play().catch(() => {}); };
export const nowPlaying = () => (now ? { mood: now.mood, track: now.name, seconds: Math.round(now.el.currentTime), paused: now.el.paused } : null);
