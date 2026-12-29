import type { Counts, Dict } from './types.ts';

// The 15 admin events. One data file shared by the game, the Worker and the admin panel.
//   minutes: the default length (the panel can change it)    icon: an SVG path (24x24, drawn as a stroke)
//   tier:    normal | op | ultra   (Ultra OP events ask for a confirm click in the panel)
//   fx:      what the game does while the event runs. Every key is optional:
//     luckAdd         +N luck points (the rod luck shown in the game is already a percent, so +100 is "+100% luck")
//     lureAdd         +N lure (bites come sooner)
//     xpMult          multiplies the XP from catches
//     sellMult        multiplies what fish sell for
//     barMult         the white reel bar is this much bigger       fishSpeedMult  the fish moves this much faster (0.85 = 15% slower)
//     mutMult         { mutationId: n }  multiplies that mutation's chance
//     goodMutMult     multiplies every good mutation's chance (except ones that only come from boosts, like Cursed)
//     mutSet          { mutationId: chance }  the chance of the first slot becomes exactly this
//     tierMult        { tierIndex: n }  multiplies the chance of a rarity tier (5 = Mythic, 6 = Exotic)
//     relicMult       multiplies relic drop chances (Event relics are left out)
//     doubleCatch     every catch counts twice
//     forceNight      it is night
//     elevatorFree    the Owl's Land elevator costs nothing
//     secretOdds      Sasha and Masha show up about once in this many casts
//     chaos           { everySec, ranges }  the rod's luck, lure, control and haste are re-rolled on a timer
export interface Fx {
  luckAdd?: number; lureAdd?: number; xpMult?: number; sellMult?: number; barMult?: number; fishSpeedMult?: number; mutMult?: Counts; goodMutMult?: number; mutSet?: Counts; tierMult?: Counts;
  relicMult?: number; doubleCatch?: boolean; forceNight?: boolean; elevatorFree?: boolean; secretOdds?: number; chaos?: Chaos;
}
export interface Chaos { everySec: number; ranges: Dict<[number, number]> }
export interface GameEvent { id: string; name: string; tier: EventTier; minutes: number; text: string; fx: Fx; icon: string }
/** Several events at once: every number is there, ready to use. */
export interface MergedFx {
  luckAdd: number; lureAdd: number; xpMult: number; sellMult: number; barMult: number; fishSpeedMult: number; mutMult: Counts; goodMutMult: number; mutSet: Counts; tierMult: Counts;
  relicMult: number; doubleCatch: boolean; forceNight: boolean; elevatorFree: boolean; secretOdds: number | null; chaos: Chaos | null;
}
export type EventTier = 'normal' | 'op' | 'ultra';

export const EVENT_TIERS: Record<EventTier, { label: string; confirm: boolean }> = {
  normal: { label: 'Normal', confirm: false },
  op: { label: 'OP', confirm: false },
  ultra: { label: 'Ultra OP', confirm: true },
};

export const EVENTS: GameEvent[] = [
  { id: 'luckyhour', name: 'Lucky Hour', tier: 'normal', minutes: 60, text: '+100% luck', fx: { luckAdd: 100 },
    icon: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z' },
  { id: 'fastbites', name: 'Fast Bites', tier: 'normal', minutes: 30, text: '+30 lure speed', fx: { lureAdd: 30 },
    icon: 'M13 2L4 14h7l-1 8 9-12h-7z' },
  { id: 'xprush', name: 'XP Rush', tier: 'normal', minutes: 30, text: 'Double XP from catches', fx: { xpMult: 2 },
    icon: 'M6 13l6-6 6 6M6 19l6-6 6 6' },
  { id: 'coinrain', name: 'Coin Rain', tier: 'normal', minutes: 30, text: 'Fish sell for 1.5x', fx: { sellMult: 1.5 },
    icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v8M9.5 10.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4' },
  { id: 'calmwaters', name: 'Calm Waters', tier: 'normal', minutes: 30, text: 'A bigger white bar and slower fish', fx: { barMult: 1.25, fishSpeedMult: 0.85 },
    icon: 'M3 9c2.5-3 4.5 3 7 0s4.5 3 7 0 3 0 4 0M3 15c2.5-3 4.5 3 7 0s4.5 3 7 0 3 0 4 0' },

  { id: 'goldentide', name: 'Golden Tide', tier: 'op', minutes: 30, text: 'Golden mutation 10x more likely', fx: { mutMult: { golden: 10 } },
    icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2' },
  { id: 'mutationstorm', name: 'Mutation Storm', tier: 'op', minutes: 20, text: 'Every good mutation 5x more likely', fx: { goodMutMult: 5 },
    icon: 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8 7h8M8 17h8' },
  { id: 'thunderday', name: 'Thunder Day', tier: 'op', minutes: 30, text: 'Electric and Shocked 15x more likely', fx: { mutMult: { electric: 15, shocked: 15 } },
    icon: 'M7 16a4 4 0 0 1-.5-7.9A5.5 5.5 0 0 1 17 7a4.5 4.5 0 0 1 0 9M12 11l-2.5 4h3.5L11 20' },
  { id: 'relicrain', name: 'Relic Rain', tier: 'op', minutes: 30, text: 'Relics drop 10x as often (Event relics excluded)', fx: { relicMult: 10 },
    icon: 'M6 4h12l3 5-9 11L3 9zM3 9h18M9 4l-2 5 5 11M15 4l2 5-5 11' },
  { id: 'doubletrouble', name: 'Double Trouble', tier: 'op', minutes: 20, text: 'Every catch counts twice', fx: { doubleCatch: true },
    icon: 'M9 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z' },

  { id: 'mythicmadness', name: 'Mythic Madness', tier: 'ultra', minutes: 15, text: 'Mythic and Exotic fish 10x more likely', fx: { tierMult: { 5: 10, 6: 10 } },
    icon: 'M3 12c3-5 8-6 12-3l5-2v10l-5-2c-4 3-9 2-12-3zM8 11.5h.01' },
  { id: 'ultraluck', name: 'Ultra Luck', tier: 'ultra', minutes: 15, text: '+5000% luck', fx: { luckAdd: 5000 },
    icon: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z' },
  { id: 'cosmicnight', name: 'Cosmic Night', tier: 'ultra', minutes: 20, text: 'Always night, Cosmic mutation 25%, free Owl\'s Land elevator', fx: { forceNight: true, mutSet: { cosmic: 0.25 }, elevatorFree: true },
    icon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5zM17 4v3M15.5 5.5h3' },
  { id: 'secretstampede', name: 'Secret Stampede', tier: 'ultra', minutes: 15, text: 'Sasha and Masha about 1 in 5,000 (no mutations, same price)', fx: { secretOdds: 5000 },
    icon: 'M4 14a8 6 0 0 1 16 0zM8 14V9M12 14V8M16 14V9M5 17l-2 2M19 17l2 2' },
  { id: 'itzchaos', name: "Itz's Chaos", tier: 'ultra', minutes: 10, text: 'Rod stats re-rolled every 60 seconds',
    fx: { chaos: { everySec: 60, ranges: { luck: [0, 2500], lure: [0, 130], control: [0, 120], haste: [0, 100] } } }, // slots stay as they are, so no catch can exceed what its rod allows
    icon: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3' },
];

export const eventById: Dict<GameEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

// Merges the effects of several running events into one set of numbers the game can read.
export function mergeFx(ids: string[]): MergedFx {
  const out: MergedFx = { luckAdd: 0, lureAdd: 0, xpMult: 1, sellMult: 1, barMult: 1, fishSpeedMult: 1, mutMult: {}, goodMutMult: 1, mutSet: {}, tierMult: {}, relicMult: 1, doubleCatch: false, forceNight: false, elevatorFree: false, secretOdds: null, chaos: null };
  for (const id of ids) {
    const fx = eventById[id]?.fx;
    if (!fx) continue;
    out.luckAdd += fx.luckAdd ?? 0;
    out.lureAdd += fx.lureAdd ?? 0;
    for (const k of ['xpMult', 'sellMult', 'barMult', 'fishSpeedMult', 'goodMutMult', 'relicMult'] as const) out[k] *= fx[k] ?? 1;
    for (const [m, n] of Object.entries(fx.mutMult ?? {})) out.mutMult[m] = (out.mutMult[m] ?? 1) * n;
    for (const [t, n] of Object.entries(fx.tierMult ?? {})) out.tierMult[t] = (out.tierMult[t] ?? 1) * n;
    Object.assign(out.mutSet, fx.mutSet ?? {});
    out.doubleCatch ||= !!fx.doubleCatch;
    out.forceNight ||= !!fx.forceNight;
    out.elevatorFree ||= !!fx.elevatorFree;
    if (fx.secretOdds) out.secretOdds = Math.min(out.secretOdds ?? Infinity, fx.secretOdds);
    if (fx.chaos) out.chaos = fx.chaos;
  }
  return out;
}

// ---- gifts (the panel builds them, the Worker checks them, the game applies them) ----
export const GIFT_LIMITS = { money: 1e12, xp: 1e9, relicCount: 100 };
