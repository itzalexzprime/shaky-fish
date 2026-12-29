// Things that are not fish. About 4 percent of bites (see balance.junk).
import type { Dict } from '../../shared/types.ts';

export interface JunkItem { id: string; name: string; desc: string; price: number }
export interface TreasureItem { id: string; name: string; desc: string; price?: number; weight: number; money: [number, number]; bait: Dict<[number, number]> }
export const junk: JunkItem[] = [
  { id: 'oldboot', name: 'Old Boot', price: 2, desc: 'Left foot. Still looking for its friend.' },
  { id: 'suspiciousock', name: 'Suspicious Sock', price: 1, desc: 'Please do not ask whose it is.' },
  { id: 'rustycan', name: 'Rusty Can', price: 3, desc: 'Contains one (1) mystery.' },
  { id: 'tangledline', name: 'Tangled Line', price: 2, desc: 'A knot only a cat could love.' },
  { id: 'soggyhat', name: 'Soggy Hat', price: 4, desc: 'Was a very good hat once.' },
  { id: 'brokenoar', name: 'Broken Oar', price: 5, desc: 'Somebody is rowing in circles right now.' },
  { id: 'rubberduck', name: 'Rubber Duck', price: 6, desc: 'Smiling. Judging. Squeaking.' },
  { id: 'soggynovel', name: 'Soggy Novel', price: 3, desc: 'The last chapter is now a lake.' },
  { id: 'bentfork', name: 'Bent Fork', price: 2, desc: 'Dinner did not go well.' },
  { id: 'mysterykey', name: 'Mystery Key', price: 8, desc: 'Opens something. Possibly your fridge.' },
];

// Chests open on their own and pay out right away. weight = how often.
export const treasure: TreasureItem[] = [
  { id: 'woodchest', name: 'Wooden Chest', weight: 70, money: [150, 600], bait: { worm: [1, 3] }, desc: 'Creaks politely when opened.' },
  { id: 'silverchest', name: 'Silver Chest', weight: 25, money: [1200, 5000], bait: { shiny: [1, 2] }, desc: 'Heavier than it looks, shinier than it should be.' },
  { id: 'goldchest', name: 'Golden Chest', weight: 5, money: [10000, 40000], bait: { golden: [1, 1] }, desc: 'Somebody really wanted this one to stay lost.' },
];

export const junkById: Dict<JunkItem | TreasureItem> = Object.fromEntries([...junk, ...treasure].map((j) => [j.id, j]));
