import { personPic } from '../art/sheets.js';
import { characterImg, characterOf } from './characters.js';
import { store } from '../systems/store.js';

// The fishermen, Santa and the Trader, and the player as the character they picked.
export const npcPortrait = (npc, size = 64) => personPic(npc.id, Math.max(1, Math.round(size / 32)));
export const playerPortrait = () => characterImg(characterOf(store.get()).id, 'player-pic');
