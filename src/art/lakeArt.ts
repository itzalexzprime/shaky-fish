import { mix } from './theme.ts';

export const W = 960;
export const H = 540;

// Where things sit on the water. Other scenes read these.
export const LAKE = {
  horizon: 250,
  pierY: 306,
  pierEnd: 410,
  rodBase: { x: 398, y: 288 },
  rodTip: { x: 478, y: 214 },
  water: { x1: 540, x2: 880, y1: 345, y2: 440 },
};

// ---------- palettes: one per place, bent by season and by night ----------
export interface Palette {
  sky: number; hill1: number; hill2: number; lake1: number; lake2: number; lake3: number; bank: number; pier: number; pierDark: number; cloud: number; leaf: number;
}
const DAY: Record<string, Palette> = {
  shore: { sky: 0x9fd4ee, hill1: 0x9bb86b, hill2: 0x7c9c5a, lake1: 0x3f7f8c, lake2: 0x2e6577, lake3: 0x1f3b4d, bank: 0x9bb86b, pier: 0x6b4a36, pierDark: 0x4a3326, cloud: 0xffffff, leaf: 0x5f9a3e },
  frost: { sky: 0xe3edf2, hill1: 0xcfdde4, hill2: 0xa9bccb, lake1: 0x6fb0c8, lake2: 0x4f8fae, lake3: 0x2e5f7e, bank: 0xe3ecef, pier: 0x8a6a52, pierDark: 0x5e4636, cloud: 0xf6f9fb, leaf: 0x3f6a5a },
  murk: { sky: 0xc5cbab, hill1: 0x6b7a4a, hill2: 0x55663c, lake1: 0x56764a, lake2: 0x3f5d3d, lake3: 0x2a4030, bank: 0x58673a, pier: 0x5a4a38, pierDark: 0x3d3226, cloud: 0xaab09a, leaf: 0x4f6a35 },
  // v4a
  rainbow: { sky: 0xf3e8f8, hill1: 0xf8d8e8, hill2: 0xd8e8f8, lake1: 0x9fd0f0, lake2: 0x7ab0e0, lake3: 0x5a86c0, bank: 0xfdf4ff, pier: 0xd8c8b0, pierDark: 0xa89880, cloud: 0xffffff, leaf: 0xf0a8c0 },
  olymp: { sky: 0xe0ecf8, hill1: 0xe8e4dc, hill2: 0xc8c4bc, lake1: 0x4a90c0, lake2: 0x3470a0, lake3: 0x24507a, bank: 0xeee8de, pier: 0xd8d0c0, pierDark: 0xa89f8c, cloud: 0xf4f6fa, leaf: 0x8a9a4a },
  forge: { sky: 0xe8c8b0, hill1: 0x6a4a40, hill2: 0x4a3028, lake1: 0xd8643a, lake2: 0xa8442a, lake3: 0x6a2a1c, bank: 0x5a403a, pier: 0x3a2a26, pierDark: 0x241a18, cloud: 0xb89888, leaf: 0xe8a040 },
  helios: { sky: 0xfdf0c0, hill1: 0xd8c860, hill2: 0xb8a840, lake1: 0x60b8a0, lake2: 0x409880, lake3: 0x2a6a5a, bank: 0xe8d880, pier: 0xb89a50, pierDark: 0x806a30, cloud: 0xfffbe8, leaf: 0xf0b030 },
  underworld: { sky: 0x9a98a8, hill1: 0x4a4a5a, hill2: 0x34343f, lake1: 0x4a6a78, lake2: 0x34505e, lake3: 0x223441, bank: 0x40404c, pier: 0x4a4036, pierDark: 0x2e2822, cloud: 0x7a7888, leaf: 0x6a8a9a },
  palace: { sky: 0xd0f0f0, hill1: 0xf0e4e0, hill2: 0xc8dce0, lake1: 0x3fc0c8, lake2: 0x2a98b0, lake3: 0x1a6a88, bank: 0xf4ece8, pier: 0xe8dcd0, pierDark: 0xb0a498, cloud: 0xf0fcfc, leaf: 0xe88aa0 },
  abyss: { sky: 0x0a2a4a, hill1: 0x14385a, hill2: 0x0c2a46, lake1: 0x0f3a62, lake2: 0x0a2a4c, lake3: 0x061c36, bank: 0x1a4a6a, pier: 0x4a5a68, pierDark: 0x2a3a48, cloud: 0x1a4a70, leaf: 0x3ac8b0 },
  depths: { sky: 0x08142a, hill1: 0x12203c, hill2: 0x0a1630, lake1: 0x0c2040, lake2: 0x081832, lake3: 0x040e22, bank: 0x2a1a3a, pier: 0x3a3a52, pierDark: 0x20203a, cloud: 0x14284a, leaf: 0xe8508a },
  spikes: { sky: 0xcfe0ee, hill1: 0xdce9f2, hill2: 0xa8c0d8, lake1: 0x8fc4dc, lake2: 0x6aa4c4, lake3: 0x45789c, bank: 0xeef6fa, pier: 0x8a6a52, pierDark: 0x5e4636, cloud: 0xe8eef4, leaf: 0x3f6a5a },
  null: { sky: 0x15102a, hill1: 0x201a3c, hill2: 0x15102a, lake1: 0x1a1a4a, lake2: 0x12123a, lake3: 0x0a0a24, bank: 0x1c1636, pier: 0x2a2150, pierDark: 0x15102a, cloud: 0x2a2150, leaf: 0x3af0e8 },
  owl: { sky: 0x2a2a5a, hill1: 0x3a3a6e, hill2: 0x2a2a58, lake1: 0x3a4a8a, lake2: 0x2a3a74, lake3: 0x1a2658, bank: 0x4a4a7e, pier: 0x6a5a7a, pierDark: 0x3e3454, cloud: 0x5a5a90, leaf: 0xf2e06a },
};
const SEASON: Record<string, Record<string, Partial<Palette>>> = {
  shore: {
    spring: { hill1: 0xa5cf72, hill2: 0x84b05f, bank: 0xa5cf72, leaf: 0xf0a8c0 },
    summer: { hill1: 0x93bf5c, hill2: 0x74a14c, bank: 0x8fbd58, leaf: 0x5f9a3e },
    autumn: { hill1: 0xd08a3c, hill2: 0xb06a2c, bank: 0xc78a42, leaf: 0xd9722e },
    winter: { hill1: 0xeef3f4, hill2: 0xd5dfe3, bank: 0xe3ecef, leaf: 0xffffff },
  },
  frost: {
    spring: { hill1: 0xb4cdd0, hill2: 0x8fb0b8, bank: 0xcfe0e6 },
    summer: { hill1: 0x9cc2b4, hill2: 0x7ca69a, bank: 0xc2dad4 },
    autumn: { hill1: 0xc3c9b4, hill2: 0xa0ad9f, bank: 0xd3dcd6 },
    winter: {},
  },
  murk: {
    spring: { hill1: 0x7a9a4c, hill2: 0x5f8040, bank: 0x6a8a42, leaf: 0x7aa03c },
    summer: { hill1: 0x5a7a3a, hill2: 0x486632, bank: 0x4f6e34, leaf: 0x4f6a35 },
    autumn: { hill1: 0x8a7440, hill2: 0x6a5a34, bank: 0x80683a, leaf: 0xa8742e },
    winter: { hill1: 0x7c8878, hill2: 0x66726a, bank: 0x8a9488, leaf: 0x8a9488 },
  },
};
const NIGHT_SKY: Record<string, number> = { shore: 0x1b2748, frost: 0x16294a, murk: 0x131d22, rainbow: 0x2a2858, olymp: 0x1a2650, forge: 0x2a1614, helios: 0x2a2240, underworld: 0x0e0e18, palace: 0x0e3048, abyss: 0x041428, depths: 0x040a18, owl: 0x14143a, spikes: 0x0c1c3a, null: 0x15102a };
const NIGHT_TINT: Record<string, number> = { shore: 0x16223f, frost: 0x12254a, murk: 0x0f1a1d, rainbow: 0x241f50, olymp: 0x16204a, forge: 0x24100e, helios: 0x221c38, underworld: 0x0a0a12, palace: 0x0a2840, abyss: 0x03101e, depths: 0x030814, owl: 0x10102e, spikes: 0x10224a, null: 0x15102a };

export function palette(location: string, season: string, nightness: number): Palette {
  const day = { ...DAY[location], ...(SEASON[location]?.[season] ?? {}) };
  const out = {} as Palette;
  for (const k of Object.keys(day) as (keyof Palette)[]) {
    const night = k === 'sky' ? NIGHT_SKY[location] : mix(day[k], NIGHT_TINT[location], k === 'cloud' ? 0.6 : 0.72);
    out[k] = mix(day[k], night, nightness);
  }
  return out;
}

// The trader's stall on the pier. contains() lets a tap on it open the shop.
export const STALL = { x: 70, y: 192, w: 130, h: 114, contains(px: number, py: number) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; } };
// The Trader's stall on the pier. contains() lets a tap on it open the shop.
export const NULL_STALL = { x: 70, y: 192, w: 130, h: 114, contains(px: number, py: number) { return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h; } };
