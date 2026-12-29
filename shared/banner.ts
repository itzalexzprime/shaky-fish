// Profile banners. A drawn scene with a few of your fish on it, or your own photo turned into pixel art on your device.
// A photo travels as one palette letter per pixel and nothing else: there is no image file that anybody could hide something in.
export const BANNER = { w: 320, h: 78, fish: 3, perDay: 3, maxRefused: 2 };
export const BANNER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const PIXELS_RE = /^[A-Za-z0-9_-]+$/;
export const isPixels = (s: unknown): s is string => typeof s === 'string' && s.length === BANNER.w * BANNER.h && PIXELS_RE.test(s);

// 64 colors: the game's own palette plus the skin, sky and leaf tones that photos need.
export const BANNER_PALETTE = [
  '#0a0d1f', '#131c46', '#1f285c', '#2c3350', '#4a5170', '#6b6a72', '#8a93ad', '#b9c8e8', '#f2f6ff', '#ffffff', '#c8c4bc', '#94908a', '#5e5a58', '#36322f', '#1c1a1a', '#e9dcc3',
  '#33201c', '#5a3626', '#734332', '#a3683f', '#d29a58', '#f4c7a0', '#e0b088', '#c08a64', '#8e5a3c', '#ffe0c4', '#8f2740', '#a81830', '#dd4650', '#ff7a7a', '#ffb0a8', '#7a1020',
  '#d99a35', '#ffab3d', '#ffd76a', '#fff0b8', '#8a6a1e', '#b85c1e', '#ff8a3a', '#f6eedc', '#16331f', '#234f1c', '#3f7446', '#5f9a3e', '#8ccf63', '#c4e89a', '#6b7a3a', '#a8ac5c',
  '#0f3a40', '#1f6a6a', '#2f9a78', '#6ff0c0', '#1a416e', '#2e79a8', '#4f9fd0', '#6fc3e8', '#cfe9f6', '#4a2a80', '#7a5ac0', '#b98cff', '#d8579a', '#ff9ad0', '#6a2a5a', '#3a1a3a',
];

// The drawn scenes: a place in the game at a certain time. Everybody can use all of them.
export interface BannerScene { id: string; name: string; place: string; season: string; night: number }
export const BANNER_SCENES: BannerScene[] = [
  { id: 'pier', name: 'Home pier', place: 'shore', season: 'summer', night: 0 },
  { id: 'newyear', name: 'Snowed-in pier', place: 'shore', season: 'winter', night: 1 },
  { id: 'ice', name: 'Cold feet', place: 'frost', season: 'winter', night: 0 },
  { id: 'bog', name: 'Suspicious bubbles', place: 'murk', season: 'autumn', night: 0.5 },
  { id: 'clouds', name: 'Above the clouds', place: 'rainbow', season: 'summer', night: 0 },
  { id: 'temple', name: 'Rent-free temple', place: 'olymp', season: 'summer', night: 0 },
  { id: 'lava', name: 'Room temperature', place: 'forge', season: 'summer', night: 0.5 },
  { id: 'sunset', name: 'Too much sun', place: 'helios', season: 'autumn', night: 0 },
  { id: 'styx', name: 'Bring exact change', place: 'underworld', season: 'autumn', night: 1 },
  { id: 'palace', name: 'Wet marble', place: 'palace', season: 'summer', night: 0 },
  { id: 'owl', name: 'Past bedtime', place: 'owl', season: 'autumn', night: 1 },
  { id: 'spikes', name: 'Ouch, but pretty', place: 'spikes', season: 'winter', night: 1 },
];
export const sceneById: Record<string, BannerScene> = Object.fromEntries(BANNER_SCENES.map((s) => [s.id, s]));
