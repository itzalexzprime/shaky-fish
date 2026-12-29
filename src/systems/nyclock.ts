import { boostOn, wishOpen, giftOpen, snowOn } from '../../shared/newyear.ts';

// The New Year clock. The server's time decides; until the server has answered, this device's clock is used.
let offset = 0;
let forced: boolean | null = null; // tests and the simulator switch the boost on or off by hand

export const syncClock = (serverTime?: number) => { if (Number.isFinite(serverTime)) offset = (serverTime as number) - Date.now(); };
export const nyNow = () => Date.now() + offset;
export const forceBoost = (value: boolean | null) => { forced = value; };

export const boostActive = () => forced ?? boostOn(nyNow());
export const wishActive = () => wishOpen(nyNow());
export const giftActive = () => giftOpen(nyNow());
export const snowActive = () => snowOn(nyNow());
