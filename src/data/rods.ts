// effects are read by the game; passive is the text players see.
//   unlock: a rod that cannot be bought and opens another way.
//   requires: { achievement, text }: a rod that is bought with D but only after an achievement is earned.
import type { Rod } from '../../shared/types.ts';

const rod = (r: Omit<Rod, 'passive' | 'effects'> & Partial<Rod>): Rod => ({ passive: null, effects: {}, ...r });

export const rods: Rod[] = [
  rod({ id: 'rusty', name: 'Rusty Stick', luck: 2, lure: 5, control: 0, haste: 0, slots: 1, price: 0, level: 1, look: { shaft: 0x8a5a3c, tip: 0xc8553d } }),
  rod({ id: 'bamboo', name: 'Bamboo Rod', luck: 5, lure: 15, control: 5, haste: 0, slots: 1, price: 100, level: 3, look: { shaft: 0x9bb86b, tip: 0xede0b0 } }),
  rod({ id: 'driftwood', name: 'Driftwood Rod', luck: 8, lure: 20, control: 8, haste: 3, slots: 1, price: 400, level: 6, look: { shaft: 0xb59a78, tip: 0xede0b0 },
    passive: { id: 'bonusFish', name: 'Washed up', text: 'Small chance of a bonus fish' }, effects: { bonusFish: true } }),
  rod({ id: 'coral', name: 'Coral Rod', luck: 20, lure: 30, control: 20, haste: 5, slots: 1, price: 1500, level: 10, look: { shaft: 0xe9806a, tip: 0xf2b84b },
    passive: { id: 'slowDrift', name: 'Calm water', text: 'The bar drifts down slower' }, effects: { slowDrift: true } }),
  rod({ id: 'reef', name: 'Reef Runner', luck: 40, lure: 38, control: 15, haste: 8, slots: 2, price: 4000, level: 15, look: { shaft: 0x2e6577, tip: 0xf2b84b },
    passive: { id: 'fastBites', name: 'Quick bite', text: 'Fish bite faster' }, effects: { fastBites: true } }),
  rod({ id: 'stormcaller', name: 'Stormcaller', luck: 80, lure: 50, control: 25, haste: 12, slots: 2, price: 25000, level: 50, look: { shaft: 0x56607a, tip: 0xf2e06a },
    passive: { id: 'static', name: 'Static', text: 'Chance of the Electric mutation' }, effects: { mutBoost: { electric: 12 } } }),
  rod({ id: 'frostbite', name: 'Frostbite Rod', luck: 100, lure: 45, control: 30, haste: 25, slots: 2, price: 52000, level: 60, look: { shaft: 0x9cc0d6, tip: 0xffffff },
    passive: { id: 'deepFreeze', name: 'Deep Freeze', text: 'The fish is frozen for 1 second at the start of the reel' }, effects: { deepFreeze: true } }),
  rod({ id: 'greedyhook', name: 'Greedy Hook', luck: 60, lure: 55, control: 20, haste: 10, slots: 2, price: 120000, level: 80, look: { shaft: 0xc9a23a, tip: 0xf2b84b },
    passive: { id: 'greed', name: 'Greed', text: 'Higher chance of the Greedy mutation' }, effects: { mutBoost: { greedy: 2.5 } } }),
  rod({ id: 'shakywand', name: 'Shaky Wand', luck: 520, lure: 65, control: 10, haste: 15, slots: 3, price: 170000, level: 150, look: { shaft: 0xa56fd0, tip: 0xf2b84b },
    passive: { id: 'wobble', name: 'Wobble', text: 'Huge luck, but the white bar wobbles' }, effects: { wobble: true } }),
  rod({ id: 'voidlantern', name: 'Void Lantern', luck: 320, lure: 70, control: 40, haste: 30, slots: 3, price: 190000, level: 200, look: { shaft: 0x2a2540, tip: 0x9bf0d4 },
    passive: { id: 'glow', name: 'Glow', text: 'Shows hidden fish' }, effects: { revealHidden: true } }),
  rod({ id: 'ghostline', name: 'Ghostline', luck: 300, lure: 90, control: 35, haste: 20, slots: 3, price: 0, level: 240, look: { shaft: 0xd9e6ee, tip: 0xffffff },
    passive: { id: 'phantomLine', name: 'Phantom Line', text: 'Skips the shake minigame' }, effects: { skipShake: true },
    unlock: { types: 50, text: 'Catch 50 different fish types' } }),
  rod({ id: 'zeusfork', name: 'Zeus Fork', luck: 380, lure: 75, control: 50, haste: 28, slots: 3, price: 200000, level: 280, look: { shaft: 0xf2e06a, tip: 0xffffff },
    passive: { id: 'conduction', name: 'Conduction', text: 'Immune to Zeus Fish lightning' }, effects: { immuneLightning: true } }),
  rod({ id: 'clouddancer', name: 'Cloud Dancer', luck: 350, lure: 100, control: 90, haste: 120, slots: 3, price: 180000, level: 170, look: { shaft: 0xcfe4f8, tip: 0xffffff },
    passive: { id: 'gust', name: 'Gust', text: 'The white bar is bigger for the first 2 seconds' }, effects: { gust: 2 } }),
  rod({ id: 'prism', name: 'Prism Rod', luck: 450, lure: 80, control: 70, haste: 20, slots: 3, price: 0, level: 200, look: { shaft: 0xe86ab8, tip: 0x9fe4ff },
    passive: { id: 'prismatic', name: 'Prismatic', text: '10% chance of the Prismatic mutation. Luck doubles in Rainbow weather' }, effects: { mutBoost: { prismatic: 80 }, rainbowLuck: 2 },
    unlock: { quest: 'i4', text: "Finish Iris's last quest on the Rainbow Islands" } }),
  rod({ id: 'zeusrod', name: 'Zeus Rod', luck: 600, lure: 80, control: 60, haste: 30, slots: 3, price: 200000, level: 300, look: { shaft: 0xf2e06a, tip: 0xf4f0ff },
    passive: { id: 'shocking', name: 'Shocking', text: '20% chance of the Shocked mutation (x7.5)' }, effects: { mutBoost: { shocked: 12 } } }),
  rod({ id: 'magmarod', name: 'Magma Rod', luck: 450, lure: 70, control: 60, haste: 35, slots: 3, price: 350000, level: 320, look: { shaft: 0xb83a1c, tip: 0xffb040 },
    passive: { id: 'forge', name: 'Forge', text: '10% chance of the Golden mutation' }, effects: { mutBoost: { golden: 5 } } }),
  rod({ id: 'heliosrod', name: 'Helios Rod', luck: 950, lure: 85, control: 70, haste: 30, slots: 4, price: 6200000, level: 450, look: { shaft: 0xf8d060, tip: 0xfff4c0 },
    passive: { id: 'sunlight', name: 'Sunlight', text: 'Luck is 30% stronger during the day' }, effects: { dayLuck: 1.3 } }),
  rod({ id: 'hadeshook', name: 'Hades Hook', luck: 900, lure: 80, control: 40, haste: 25, slots: 4, price: 6200000, level: 450, look: { shaft: 0x2a2a3a, tip: 0x9a8ac8 },
    passive: { id: 'pact', name: 'Underworld Pact', text: 'At night 12% chance of Cursed (x25), but -30% Luck by day' }, effects: { nightBoost: { cursed: 120 }, dayLuck: 0.7 } }),
  rod({ id: 'trident', name: "Poseidon's Trident", luck: 1200, lure: 95, control: 120, haste: 30, slots: 4, price: 9800000, level: 550, look: { shaft: 0x2a78a8, tip: 0xe8f4f8 },
    passive: { id: 'seaKing', name: 'Sea King', text: 'Rare and better fish are 30% more likely in Olymp water areas' }, effects: { seaKing: 1.3 } }),
  // v4b: rods made from Abyss materials. They cannot be bought, only crafted.
  rod({ id: 'abyssalangler', name: 'Abyssal Angler', luck: 1500, lure: 110, control: 80, haste: 40, slots: 4, price: 0, level: 560, look: { shaft: 0x1a1a38, tip: 0x9bf0d4 },
    passive: { id: 'deepGlow', name: 'Deep Glow', text: 'Shows hidden fish, 15% chance of Ghost, and more Exotic fish in the Abyss and Depths' },
    effects: { revealHidden: true, mutBoost: { ghost: 37.5 }, exoticDeep: 2.5 },
    unlock: { craft: { abyssPearl: 12 }, text: 'Craft it from 12 Abyss Pearls' } }),
  rod({ id: 'krakenarm', name: 'Kraken Arm', luck: 1400, lure: 100, control: 110, haste: 45, slots: 4, price: 0, level: 650, look: { shaft: 0x6a2a8a, tip: 0xe8508a },
    passive: { id: 'grip', name: 'Grip', text: 'The reel progress drains 50% slower' }, effects: { grip: true },
    unlock: { craft: { krakenInk: 8 }, text: 'Craft it from 8 Kraken Ink' } }),
];

export const rodById = (id: string | null | undefined): Rod => rods.find((r) => r.id === id) ?? rods[0];
// The level a rod opens at. Rods sold for D open at half their level: waiting for a level with the D already in hand was the boring part.
export const rodGate = (r: Rod): number => (r.price > 0 && !r.friendship && !r.unlock ? Math.ceil(r.level / 2) : r.level);

// ---------------- v4c: endgame, seasonal, joke and online rods ----------------
rods.push(
  rod({ id: 'starlight', name: 'Starlight', luck: 1700, lure: 120, control: 90, haste: 40, slots: 4, price: 17000000, level: 700, look: { shaft: 0x2a2a6a, tip: 0xf2e06a },
    passive: { id: 'starlitSky', name: 'Starlit Sky', text: '+60% Luck at night and Cosmic mutation 3x more likely' }, effects: { nightLuck: 1.6, mutBoost: { cosmic: 3 } } }),
  rod({ id: 'chronos', name: 'Chronos', luck: 1900, lure: 120, control: 100, haste: 60, slots: 4, price: 19000000, level: 750, look: { shaft: 0xc8a850, tip: 0xffffff },
    passive: { id: 'timeSlip', name: 'Time Slip', text: 'Skips the shake minigame and a bigger bar for 3 seconds' }, effects: { skipShake: true, gust: 3 } }),
  rod({ id: 'kinggreed', name: 'King Greed', luck: 1800, lure: 110, control: 80, haste: 40, slots: 5, price: 22000000, level: 800, look: { shaft: 0xf2c030, tip: 0xff8a20 },
    passive: { id: 'royalGreed', name: 'Royal Greed', text: 'Greedy mutation 6x and Golden 3x more likely' }, effects: { mutBoost: { greedy: 6, golden: 3 } } }),
  rod({ id: 'touchgrass', name: 'Touch Grass', luck: 80, lure: 40, control: 60, haste: 20, slots: 1, price: 250000, level: 50, look: { shaft: 0x5aa03a, tip: 0xa8e060 },
    passive: { id: 'outside', name: 'Go Outside', text: 'Luck is 6 times higher on Shaky Shore, and only there' }, effects: { locLuck: { shore: 6 } } }),
  rod({ id: 'blossom', name: 'Blossom', luck: 1100, lure: 90, control: 70, haste: 30, slots: 3, price: 12000000, level: 600, look: { shaft: 0xe8a0b4, tip: 0xfde4ec },
    passive: { id: 'springBloom', name: 'Spring Bloom', text: 'Double Luck in spring' }, effects: { seasonLuck: { spring: 2 } } }),
  rod({ id: 'sunburn', name: 'Sunburn', luck: 1100, lure: 90, control: 70, haste: 30, slots: 3, price: 12000000, level: 600, look: { shaft: 0xf2a030, tip: 0xfff0a0 },
    passive: { id: 'summerBlaze', name: 'Summer Blaze', text: 'Double Luck in summer' }, effects: { seasonLuck: { summer: 2 } } }),
  rod({ id: 'harvest', name: 'Harvest', luck: 1100, lure: 90, control: 70, haste: 30, slots: 3, price: 12000000, level: 600, look: { shaft: 0xc8702a, tip: 0xf0c060 },
    passive: { id: 'autumnYield', name: 'Autumn Yield', text: 'Double Luck in autumn' }, effects: { seasonLuck: { autumn: 2 } } }),
  rod({ id: 'slotmachine', name: 'Slot Machine', luck: 200, lure: 60, control: 40, haste: 20, slots: 5, price: 2300000, level: 400, look: { shaft: 0xc83a3a, tip: 0xf2e06a },
    passive: { id: 'jackpot', name: 'Jackpot', text: '5 mutation slots, and every basic mutation is 8x more likely, the bad ones too' }, effects: { mutBoost: { golden: 8, greedy: 8, shaky: 8, unlucky: 8, small: 8 } } }),
  rod({ id: 'overflow', name: 'Overflow', luck: 150, lure: 80, control: 50, haste: 30, slots: 1, price: 150000, level: 120, look: { shaft: 0x4a9ad0, tip: 0xa8e0ff } ,
    passive: { id: 'overflowing', name: 'Overflowing', text: 'Often brings up a bonus fish' }, effects: { bonusFish: true } }),
  rod({ id: 'wetnoodle', name: 'Wet Noodle', luck: 1, lure: 5, control: 120, haste: 0, slots: 1, price: 62000, level: 20, look: { shaft: 0xe8d8a0, tip: 0xc8b070 },
    passive: { id: 'floppy', name: 'Floppy', text: 'The white bar is huge the whole reel. Luck is, well, a noodle' }, effects: { gust: 99 } }),
  rod({ id: 'mrfish', name: 'Mr. Fish', luck: 3000, lure: 130, control: 100, haste: 50, slots: 5, price: 28000000, level: 900, look: { shaft: 0x4a9a6a, tip: 0xf8a8d0 },
    passive: { id: 'fishFriend', name: 'Fish Friend', text: 'Greedy 10x, Golden 5x, Prismatic 5x more likely. Mr. Fish is just happy to be here.' }, effects: { mutBoost: { greedy: 10, golden: 5, prismatic: 5 } },
    requires: { achievement: 'quests', text: "Finish every fisherman's quests first" } }),
  // these four need the online world: global fish teeth and Titan Scales
  rod({ id: 'orcafang', name: 'Orca Fang', luck: 1600, lure: 110, control: 110, haste: 45, slots: 4, price: 0, level: 600, look: { shaft: 0x1b2b36, tip: 0xf4efe6 },
    passive: { id: 'echo', name: 'Echo', text: 'The reel progress drains 50% slower' }, effects: { grip: true },
    unlock: { craft: { orcaTooth: 1, titanScale: 5 }, text: 'Craft it from an Orca Tooth (a global Orca) and 5 Titan Scales' } }),
  rod({ id: 'megalodonjaw', name: 'Megalodon Jaw', luck: 1700, lure: 110, control: 80, haste: 50, slots: 4, price: 0, level: 650, look: { shaft: 0x56637a, tip: 0xdde4ea },
    passive: { id: 'bite', name: 'Big Bite', text: 'Electric mutation 20x and Shocked 5x more likely' }, effects: { mutBoost: { electric: 20, shocked: 5 } },
    unlock: { craft: { megalodonTooth: 1, titanScale: 5 }, text: 'Craft it from a Megalodon Tooth (a global Megalodon) and 5 Titan Scales' } }),
  rod({ id: 'titanspine', name: "Titan's Spine", luck: 2500, lure: 120, control: 100, haste: 60, slots: 5, price: 0, level: 800, look: { shaft: 0x2a4a6a, tip: 0x9bf0d4 },
    passive: { id: 'heartbeat', name: 'Heartbeat', text: 'A bigger bar for 3 seconds and 25% Luck on top' }, effects: { gust: 3, luckBonus: 1.25 },
    unlock: { craft: { titanScale: 25 }, text: 'Craft it from 25 Titan Scales (from the Sea Titan fight)' } }),
  rod({ id: 'leviathanfang', name: 'Leviathan Fang', luck: 3500, lure: 130, control: 110, haste: 60, slots: 5, price: 0, level: 950, look: { shaft: 0x1a2a4a, tip: 0x5ab8e8 },
    passive: { id: 'leviathan', name: 'Leviathan', text: 'More Exotic fish in deep water, Rare and better fish in sea places, and a bigger bar for 3 seconds' }, effects: { exoticDeep: 3, seaKing: 1.4, gust: 3 },
    unlock: { craft: { orcaTooth: 1, megalodonTooth: 1, narwhalTusk: 1, titanScale: 15 }, text: 'Craft it from an Orca Tooth, a Megalodon Tooth, a Narwhal Tusk and 15 Titan Scales' } }),
);

// ---------------- v4.2: the Friendship Rod ----------------
// Two ways in, both end at 2,000 D: the player who was INVITED needs level 25; the INVITER needs level 40 and at least one counted invite
// (a friend who reached level 25 and played about an hour). The server keeps the invite records; see shared/friends.ts and shared/config.ts.
rods.push(
  rod({ id: 'friendshiprod', name: 'Friendship Rod', luck: 140, lure: 50, control: 5, haste: 10, slots: 2, price: 2000, level: 25, look: { shaft: 0xe8809c, tip: 0xffe08a },
    passive: { id: 'friendship', name: 'Power of Friendship', text: 'Sometimes a copy of your catch goes to your linked friend. You keep yours.' }, effects: { friendship: true },
    friendship: { invitedLevel: 25, inviterLevel: 40 } }),
);

// ---------------- Christmas ----------------
// shop: 'christmas'  sold by Santa in Frozen Spikes while the event runs; owners keep and use them everywhere.
rods.push(
  rod({ id: 'iciclerod', name: 'Icicle Rod', luck: 85, lure: 48, control: 22, haste: 10, slots: 2, price: 20000, level: 40, shop: 'christmas', look: { shaft: 0x8fd0e8, tip: 0xffffff },
    passive: { id: 'coldSnap', name: 'Cold Snap', text: '+25% Luck in Winter' }, effects: { seasonLuck: { winter: 1.25 } } }),
  rod({ id: 'snowstormrod', name: 'Snowstorm Rod', luck: 190, lure: 62, control: 30, haste: 18, slots: 2, price: 750000, level: 120, shop: 'christmas', look: { shaft: 0xdfe9f5, tip: 0x5ab8e8 },
    passive: { id: 'blizzardLuck', name: 'Blizzard Luck', text: '+40% Luck while it snows' }, effects: { snowLuck: 1.4 } }),
  rod({ id: 'aurorarod', name: 'Aurora Rod', luck: 340, lure: 78, control: 38, haste: 26, slots: 3, price: 14000000, level: 250, shop: 'christmas', look: { shaft: 0x2f6a5a, tip: 0xd8a8ff },
    passive: { id: 'northernLights', name: 'Northern Lights', text: '+15% mutation chance at night' }, effects: { nightMutAll: 1.15 } }),
);
// ---------------- The NULL biome ----------------
// shop: 'null'  sold by the Trader in the NULL biome for N$ (nullPrice), at any level. Owners keep and use them everywhere.
// `level` here is only how strong the rod is (mastery quests scale with it); buying never checks it.
rods.push(
  rod({ id: 'staticstick', name: 'Static Stick', luck: 250, lure: 60, control: 70, haste: 20, slots: 2, price: 0, nullPrice: 1500, level: 40, shop: 'null', look: { shaft: 0x3a3a52, tip: 0x3af0e8 },
    passive: { id: 'staticNoise', name: 'Static Noise', text: 'Electric mutation 8x more likely' }, effects: { mutBoost: { electric: 8 } } }),
  rod({ id: 'pixelpole', name: 'Pixel Pole', luck: 600, lure: 70, control: 80, haste: 25, slots: 2, price: 0, nullPrice: 4000, level: 100, shop: 'null', look: { shaft: 0x5af08a, tip: 0xffffff },
    passive: { id: 'lowRes', name: 'Low Res', text: 'The white bar is bigger for the first 2 seconds' }, effects: { gust: 2 } }),
  rod({ id: 'glitchrod', name: 'Glitch Rod', luck: 900, lure: 80, control: 70, haste: 30, slots: 3, price: 0, nullPrice: 9000, level: 200, shop: 'null', look: { shaft: 0xd83ad0, tip: 0x3af0e8 },
    passive: { id: 'glitched', name: 'Glitched', text: 'Shaky 10x and Prismatic 6x more likely' }, effects: { mutBoost: { shaky: 10, prismatic: 6 } } }),
  rod({ id: 'bufferrod', name: 'Buffer Rod', luck: 1200, lure: 85, control: 95, haste: 35, slots: 3, price: 0, nullPrice: 15000, level: 250, shop: 'null', look: { shaft: 0x2e4a8a, tip: 0xf2e06a },
    passive: { id: 'buffering', name: 'Buffering', text: 'The reel progress drains 50% slower' }, effects: { grip: true } }),
  rod({ id: 'ghostprotocol', name: 'Ghost Protocol', luck: 1500, lure: 95, control: 80, haste: 40, slots: 4, price: 0, nullPrice: 25000, level: 300, shop: 'null', look: { shaft: 0xcfd8e8, tip: 0x9bf0d4 },
    passive: { id: 'ghostMode', name: 'Ghost Mode', text: 'Skips the shake, shows hidden fish, Ghost mutation 30x more likely' }, effects: { skipShake: true, revealHidden: true, mutBoost: { ghost: 30 } } }),
  rod({ id: 'voidpointer', name: 'Void Pointer', luck: 2000, lure: 105, control: 100, haste: 45, slots: 4, price: 0, nullPrice: 40000, level: 400, shop: 'null', look: { shaft: 0x14101e, tip: 0xff3a5a },
    passive: { id: 'dangling', name: 'Dangling', text: 'A bigger bar for 3 seconds and +50% Luck at night' }, effects: { gust: 3, nightLuck: 1.5 } }),
  rod({ id: 'kernelcaster', name: 'Kernel Caster', luck: 2600, lure: 115, control: 105, haste: 55, slots: 5, price: 0, nullPrice: 65000, level: 550, shop: 'null', look: { shaft: 0x5a1a8a, tip: 0xf040c8 },
    passive: { id: 'rootAccess', name: 'Root Access', text: '+20% Luck, and Cosmic and Prismatic 4x more likely' }, effects: { luckBonus: 1.2, mutBoost: { cosmic: 4, prismatic: 4 } } }),
  rod({ id: 'nullscepter', name: 'The Null Scepter', luck: 3600, lure: 130, control: 120, haste: 60, slots: 5, price: 0, nullPrice: 100000, level: 700, shop: 'null', look: { shaft: 0x0a0a12, tip: 0x3af0e8 },
    passive: { id: 'nothing', name: 'Nothing', text: 'A bigger bar for 3 seconds, slower drain, and Golden, Greedy and Cosmic more likely' }, effects: { gust: 3, grip: true, mutBoost: { golden: 6, greedy: 6, cosmic: 3 } } }),
);
// calendar: true  only from door 15 of the Advent calendar. It can be used from level 60.
rods.push(
  rod({ id: 'candycanerod', name: 'Candy Cane Rod', luck: 130, lure: 52, control: 24, haste: 14, slots: 2, price: 0, wishPrice: 150000, level: 60, calendar: true, look: { shaft: 0xd8303a, tip: 0xffffff },
    passive: { id: 'sweetTooth', name: 'Sweet Tooth', text: '+10% sell price on fish caught while it snows' }, effects: { snowSell: 1.1 } }),
);

// ---------------- New Year 2026 ----------------
// gift: true  handed out once per player by the server (shared/newyear.ts), never sold.
// modes: the player switches between them next to Equip. A mode replaces the numbers it names.
// `slots` is the most any mode has: the server and the save check read it, and each mode rolls with its own number.
rods.push(
  rod({ id: 'firework2026', name: 'Firework 2026 Rod', luck: 250, lure: 60, control: 60, haste: 25, slots: 5, price: 0, level: 1, gift: true, look: { shaft: 0xdd4650, tip: 0xffd76a },
    passive: { id: 'countdown', name: 'Countdown', text: 'Two modes. Calm: a bigger bar for 2 seconds. Show: far more luck, but dodge the fireworks' },
    modes: {
      calm: { name: 'Calm', luck: 250, lure: 60, slots: 3, effects: { gust: 2 } },
      show: { name: 'Show', luck: 800, lure: 42, slots: 5, effects: { slowStart: 5, fireworks: true } },
    } }),
);

// admin: true  only the owner can have these, and only from the admin panel. Their catches are tagged and stay out of trades and leaderboards.
rods.push(
  rod({ id: 'itzrod', name: "Itz's Rod", luck: 845749874985749, lure: 130, control: 120, haste: 60, slots: 5, price: 0, level: 1, admin: true, look: { shaft: 0xffd76a, tip: 0xffffff },
    passive: { id: 'because', name: 'Because I can', text: 'Luck has left the building' } }),
  rod({ id: 'banhammer', name: 'Ban Hammer', luck: 5000, lure: 400, control: 120, haste: 60, slots: 5, price: 0, level: 1, admin: true, look: { shaft: 0x59627f, tip: 0xdd4650 },
    passive: { id: 'banned', name: 'Banned', text: 'A huge bar, and fish bite the moment the line lands' }, effects: { hugeBar: 3, instantBite: true, skipShake: true } }),
  rod({ id: 'glitchcrown', name: 'Glitch Crown', luck: 5000, lure: 130, control: 100, haste: 50, slots: 5, price: 0, level: 1, admin: true, look: { shaft: 0xb98cff, tip: 0x6fe3ff },
    passive: { id: 'corrupted', name: 'Corrupted', text: 'Every catch has a random mutation' }, effects: { sureMutation: true } }),
);

// The rod as it works in the chosen mode (the first mode when none was chosen).
export function rodInMode(r: Rod, modeId?: string | null): Rod {
  if (!r.modes) return r;
  const id = Object.hasOwn(r.modes, modeId ?? '') ? modeId as string : Object.keys(r.modes)[0]; // hasOwn: modeId is one of the keys
  const { effects = {}, name: modeName, ...numbers } = r.modes[id];
  return { ...r, ...numbers, effects: { ...r.effects, ...effects }, mode: id, modeName };
}
