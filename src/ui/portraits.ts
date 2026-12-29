import { personPic } from '../art/sheets.ts';
import { characterImg, characterOf } from './characters.ts';
import { store } from '../systems/store.ts';

// The fishermen, Santa and the Trader, and the player as the character they picked.
export const npcPortrait = (npc: { id: string }, size = 64) => personPic(npc.id, Math.max(1, Math.round(size / 32)));
