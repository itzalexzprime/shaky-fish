// Cosmetic items. One per category can be worn. Titles and rod skins were already in the game (achievements.ts);
// these are the other categories, plus the list of what each one is called.
import type { Dict } from '../../shared/types.ts';

export type CosmeticKind = 'trail' | 'frame' | 'nameColor' | 'splash';
export interface Cosmetic { id: string; kind: CosmeticKind; name: string; css?: string; colors?: number[] }
export const cosmeticKinds: { id: CosmeticKind; name: string }[] = [
  { id: 'trail', name: 'Bobber trails' },
  { id: 'frame', name: 'Profile frames' },
  { id: 'nameColor', name: 'Name colors' },
  { id: 'splash', name: 'Cast effects' },
];

export const cosmetics: Cosmetic[] = [
  { id: 'snowflakes', kind: 'trail', name: 'Snowflakes', colors: [0xffffff, 0xcdeffc] },
  { id: 'sparklelights', kind: 'trail', name: 'Sparkle Lights', colors: [0xe9484a, 0xf2c14b, 0x4ac06a, 0x4aa0e8] },
  { id: 'evergreen', kind: 'frame', name: 'Evergreen', css: '#2f6a45' },
  { id: 'holly', kind: 'frame', name: 'Holly', css: '#b5402f' },
  { id: 'candyred', kind: 'nameColor', name: 'Candy Red', css: '#c8303a' },
  { id: 'auroragreen', kind: 'nameColor', name: 'Aurora Green', css: '#1f8a5f' },
  { id: 'snowsplash', kind: 'splash', name: 'Snowflake Splash', colors: [0xffffff, 0xcdeffc] },
];

export const cosmeticById: Dict<Cosmetic> = Object.fromEntries(cosmetics.map((c) => [c.id, c]));
// The id if it is a known item of that kind, otherwise null (profiles from other players are never trusted).
export const cosmeticOf = (kind: CosmeticKind, id: unknown): string | null => (typeof id === 'string' && Object.hasOwn(cosmeticById, id) && cosmeticById[id].kind === kind ? id : null);
