// Drawn picture frames for the profile. Each one is earned by playing; test(state) says whether it is yours. The drawings are art/frames.px.ts.
import type { Dict, Save } from '../../shared/types.ts';

const types = (s: Save) => Object.keys(s.book).length;
export interface Frame { id: string; name: string; text: string; test: (s: Save) => boolean }
export const frames: Frame[] = [
  { id: 'driftwood', name: 'Four sticks', text: 'Catch 50 fish', test: (s) => s.stats.caught >= 50 },
  { id: 'rope', name: 'Knot my problem', text: 'Buy a boat', test: (s) => s.boats.length > 0 },
  { id: 'seaweed', name: 'Salad', text: 'Fish up 10 pieces of junk', test: (s) => s.stats.junk >= 10 },
  { id: 'frozen', name: 'Freezer burn', text: 'Reach level 50', test: (s) => s.level >= 50 },
  { id: 'coral', name: 'Do not touch', text: 'Find 50 different fish', test: (s) => types(s) >= 50 },
  { id: 'gilded', name: 'Tax season', text: 'Sell fish for 1,000,000 D in total', test: (s) => s.stats.sold >= 1e6 },
  { id: 'storm', name: 'Bad hair day', text: 'Reach level 200', test: (s) => s.level >= 200 },
  { id: 'scales', name: 'Titan leftovers', text: 'Own a Titan Scale', test: (s) => (s.materials?.titanScale ?? 0) > 0 || (s.online?.titanFights ?? 0) > 0 },
  { id: 'stars', name: 'Look up', text: 'Find 100 different fish', test: (s) => types(s) >= 100 },
  { id: 'glitch', name: 'Frame not found', text: 'Earn N$ in the NULL', test: (s) => (s.ledger?.nullEarned ?? 0) > 0 },
];
export const frameById: Dict<Frame> = Object.fromEntries(frames.map((f) => [f.id, f]));
