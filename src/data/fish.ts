// The full fish list. Tier: 0 Common, 1 Uncommon, 2 Rare, 3 Epic, 4 Legendary, 5 Mythic, 6 Exotic.
//   kg:     [min, max] weight range
//   loc:    where it lives (shore, frost, murk)
//   req:    optional conditions that must ALL match: seasons[], night (true/false), weather[]
//   zone:   'far' = only reachable by boat, 'global' = shared by every player (server decides)
//   hidden: only appears for rods that reveal hidden fish
//   reel:   optional special reel behaviour: lightning | freeze | flip
//   look:   placeholder art. Swap for a real sprite later.
import type { Conditions, Dict, Fish, FishNeeds } from '../../shared/types.ts';
import { balance } from './balance.ts';
export const tierLabel = (f: Fish): string => (f.secret ? 'Secret' : balance.tiers[f.tier]);
const F = (id: string, name: string, tier: number, price: number, kg: [number, number], loc: string[], look: Dict<unknown>, desc: string, extra: Partial<Fish> = {}): Fish => ({ id, name, tier, price, kg, loc, look, desc, ...extra });
const SH = ['shore'], FR = ['frost'], MU = ['murk'];
const AB = ['abyss'], DP = ['depths'], OW = ['owl'], EV = ['shore', 'frost', 'murk'];
const SP = ['spikes'], NL = ['null'];
const RB = ['rainbow'], OL = ['olymp'], FO = ['forge'], HE = ['helios'], UW = ['underworld'], PA = ['palace'];

export const fish: Fish[] = [
  // ---------------- Common ----------------
  F('cod', 'Cod', 0, 20, [0.8, 12], ['shore', 'frost'], { shape: 'fusiform', color: 0xb9a07a, accent: 0xede0c8 }, 'Looks permanently disappointed in you.'),
  F('sardine', 'Sardine', 0, 8, [0.02, 0.2], SH, { shape: 'fusiform', color: 0x9fb4c0, accent: 0xe8eef2, scale: 0.6 }, 'Arrives in a tin. Eventually.'),
  F('perch', 'Perch', 0, 12, [0.2, 2.5], ['shore', 'frost', 'murk'], { shape: 'fusiform', color: 0x8aa04a, accent: 0xf2b84b, extras: ['stripes'] }, 'Wears stripes and still thinks it blends in.'),
  F('minnow', 'Minnow', 0, 5, [0.005, 0.05], ['shore', 'murk'], { shape: 'fusiform', color: 0xc9d4d8, accent: 0xffffff, scale: 0.45 }, 'Tiny, brave and completely lost.'),
  F('carp', 'Carp', 0, 15, [1, 14], ['shore', 'murk'], { shape: 'round', color: 0xc98b4a, accent: 0xf0d28a, extras: ['whiskers'] }, 'Chewed on your bait out of pure spite.'),
  F('sunfish', 'Sunfish', 0, 10, [0.1, 1.5], ['shore', 'murk'], { shape: 'round', color: 0xf2b84b, accent: 0xfbe3a0 }, 'Flat, round and always sunbathing.'),
  F('bluegill', 'Bluegill', 0, 14, [0.1, 1.6], ['shore', 'frost'], { shape: 'round', color: 0x4f7fb0, accent: 0xf2b84b }, 'Has a very opinionated ear flap.'),
  F('catfish', 'Catfish', 0, 25, [1, 22], ['shore', 'murk'], { shape: 'fusiform', color: 0x6d6a60, accent: 0xb7b2a2, extras: ['whiskers'] }, 'Dogs are jealous of its whiskers.'),
  F('blossombream', 'Blossom Bream', 0, 14, [0.3, 3], SH, { shape: 'fusiform', color: 0xe8a0b4, accent: 0xfde4ec, extras: ['spots'] }, 'Smells like flowers. Looks very pleased about it.', { req: { seasons: ['spring'] } }),
  F('mapleminnow', 'Maple Minnow', 0, 7, [0.01, 0.08], SH, { shape: 'fusiform', color: 0xd9722e, accent: 0xf3c08a, scale: 0.5 }, 'Turns orange every autumn, like it is embarrassed.', { req: { seasons: ['autumn'] } }),
  F('icefinminnow', 'Icefin Minnow', 0, 6, [0.005, 0.05], FR, { shape: 'fusiform', color: 0xbfe3f0, accent: 0xffffff, scale: 0.45, extras: ['ice'] }, 'Small, cold and extremely dramatic about it.'),
  F('frostperch', 'Frost Perch', 0, 13, [0.2, 2.2], FR, { shape: 'fusiform', color: 0x7fb0c8, accent: 0xe8f6fb, extras: ['stripes'] }, 'Wears a scarf. It is a fin, but it counts.'),
  F('snowtailcarp', 'Snowtail Carp', 0, 16, [1, 12], FR, { shape: 'round', color: 0xdfe8ee, accent: 0xffffff, extras: ['whiskers'] }, 'Tail covered in snow. Refuses to brush it off.'),
  F('slushbluegill', 'Slush Bluegill', 0, 12, [0.1, 1.4], FR, { shape: 'round', color: 0x7aa5c8, accent: 0xdbeaf3 }, 'Half fish, half slush, fully annoyed.'),
  F('chillbacksmelt', 'Chillback Smelt', 0, 9, [0.03, 0.3], FR, { shape: 'fusiform', color: 0xa9cdd8, accent: 0xf0fbff, scale: 0.6 }, 'Smells fine, actually. The name is unfair.'),
  F('mudminnow', 'Mud Minnow', 0, 5, [0.005, 0.04], MU, { shape: 'fusiform', color: 0x8a7a55, accent: 0xcbb88a, scale: 0.45 }, 'Covered in mud. Swears it is a style.'),
  F('bogsunfish', 'Bog Sunfish', 0, 11, [0.1, 1.3], MU, { shape: 'round', color: 0xb89a3a, accent: 0xe8d489 }, 'Sunbathes in the shade. Somehow tanned.'),
  F('swampcarp', 'Swamp Carp', 0, 15, [1, 13], MU, { shape: 'round', color: 0x7a8a4a, accent: 0xc3cf8d, extras: ['whiskers'] }, 'Tastes like pond. The pond is not sorry.'),
  F('slimeloach', 'Slime Loach', 0, 9, [0.05, 0.5], MU, { shape: 'long', color: 0x8aa060, accent: 0xc8d9a0, scale: 0.55 }, 'Slippery. Do not shake its hand.'),
  F('murkcatfish', 'Murk Catfish', 0, 24, [1.2, 24], MU, { shape: 'fusiform', color: 0x5a5a48, accent: 0x9d9d84, extras: ['whiskers'] }, 'Hides in the dark and judges your cast.'),

  // ---------------- Uncommon ----------------
  F('trout', 'Trout', 1, 50, [0.5, 8], ['shore', 'frost'], { shape: 'fusiform', color: 0x7da07a, accent: 0xf3c9c0, extras: ['spots'] }, 'Covered in freckles and refuses to explain them.'),
  F('pike', 'Pike', 1, 80, [1.5, 18], ['shore', 'frost', 'murk'], { shape: 'long', color: 0x5f8a4a, accent: 0xd7e0a0, extras: ['spots'] }, 'All teeth, no small talk.'),
  F('bass', 'Bass', 1, 65, [0.8, 9], ['shore', 'murk'], { shape: 'fusiform', color: 0x6a8f5f, accent: 0xe4ecc0, extras: ['stripe'] }, 'Loud opinions, quiet lake.'),
  F('eel', 'Eel', 1, 100, [0.4, 6], ['shore', 'murk'], { shape: 'long', color: 0x4a5a4e, accent: 0x9aab94 }, 'Slips out of every handshake.'),
  F('crab', 'Crab', 1, 45, [0.2, 3], SH, { shape: 'crab', color: 0xd9674a, accent: 0xf2b8a0 }, 'Walks sideways to avoid eye contact.'),
  F('pufferfish', 'Pufferfish', 1, 90, [0.3, 4], SH, { shape: 'puffer', color: 0xe5c77a, accent: 0xfff2c8 }, 'Pretends to be a balloon at parties.'),
  F('thundertench', 'Thunder Tench', 1, 88, [0.5, 5], SH, { shape: 'fusiform', color: 0x56607a, accent: 0xc9d0e0, extras: ['bolt'], scale: 0.9 }, 'Only bites when the sky is yelling.', { req: { weather: ['storm'] } }),
  F('rainbowtrout', 'Rainbow Trout', 1, 70, [0.6, 9], SH, { shape: 'fusiform', color: 0x5fb0a8, accent: 0xf3a6c8, extras: ['stripe'] }, 'Looks best in wet weather and knows it.', { req: { weather: ['rain'] } }),
  F('frostfincod', 'Frostfin Cod', 1, 60, [1, 16], FR, { shape: 'fusiform', color: 0x9ec8dc, accent: 0xf4fcff, extras: ['ice'] }, 'Only shows up in winter and brings the whole winter with it.', { req: { seasons: ['winter'] } }),
  F('glaciertrout', 'Glacier Trout', 1, 55, [0.6, 8], FR, { shape: 'fusiform', color: 0x8fb8d8, accent: 0xe0f1fb, extras: ['spots'] }, 'Has never once felt warm. Proud of it.'),
  F('iciclepike', 'Icicle Pike', 1, 85, [1.5, 15], FR, { shape: 'long', color: 0xc4e6f4, accent: 0xffffff, extras: ['ice'] }, 'Pointy at both ends and in personality.'),
  F('polarchar', 'Polar Char', 1, 75, [0.5, 6], FR, { shape: 'fusiform', color: 0xd9825a, accent: 0xfbe3d2, extras: ['spots'] }, 'Orange belly, cold heart.'),
  F('gatorgar', 'Gator Gar', 1, 90, [3, 30], MU, { shape: 'long', color: 0x667a3a, accent: 0xc3cf8d, extras: ['plates'] }, 'Looks like a log. Bites like a log with teeth.'),
  F('mossbackbass', 'Mossback Bass', 1, 62, [0.8, 9], MU, { shape: 'fusiform', color: 0x59743c, accent: 0xb6c98a, extras: ['stripe'] }, 'Has moss on its back and calls it a hat.'),
  F('fogeel', 'Fog Eel', 1, 95, [0.5, 6], MU, { shape: 'long', color: 0x9fb0b0, accent: 0xe0eaea }, 'Barely there. Suspiciously cozy about it.', { req: { weather: ['fog'] } }),
  F('rainpoolperch', 'Rainpool Perch', 1, 52, [0.3, 3], MU, { shape: 'fusiform', color: 0x6a9ab0, accent: 0xcfe6f0, extras: ['stripes'] }, 'Swims only in puddles it made itself.', { req: { weather: ['rain'] } }),

  // ---------------- Rare ----------------
  F('salmon', 'Salmon', 2, 250, [2, 20], ['shore', 'frost'], { shape: 'fusiform', color: 0xe08a74, accent: 0xf9d3c4 }, 'Swims upstream just to prove a point.'),
  F('lanternfish', 'Lanternfish', 2, 400, [0.05, 0.6], ['shore', 'murk'], { shape: 'fusiform', color: 0x2f4a7a, accent: 0x7fd6e8, extras: ['glow'], scale: 0.8 }, 'Carries its own flashlight, still bumps into things.', { req: { night: true } }),
  F('swordfish', 'Swordfish', 2, 500, [20, 140], SH, { shape: 'fusiform', color: 0x4c6a8c, accent: 0xcbd7e4, extras: ['sword'], scale: 1.15 }, 'Brings a sword to a fishing trip.'),
  F('jellyfish', 'Jellyfish', 2, 300, [0.1, 5], ['shore', 'murk'], { shape: 'jelly', color: 0xe7a3c8, accent: 0xf8d6e8 }, 'A bag of vibes with a mean streak.'),
  F('seaturtle', 'Sea Turtle', 2, 450, [20, 150], ['shore', 'murk'], { shape: 'turtle', color: 0x5f9a62, accent: 0xd8c27a }, 'Slow, wise and in no hurry for you.'),
  F('fogbelljelly', 'Fogbell Jelly', 2, 320, [0.2, 4], SH, { shape: 'jelly', color: 0xcdd7e0, accent: 0xffffff }, 'Rings faintly in the mist. Nobody knows why.', { req: { weather: ['fog'] } }),
  F('stormmarlin', 'Storm Marlin', 2, 480, [40, 260], SH, { shape: 'fusiform', color: 0x3a5a8a, accent: 0xbfd0e8, extras: ['sword'], scale: 1.2 }, 'Rides the waves like it owns them.', { req: { weather: ['storm'] } }),
  F('aurorasalmon', 'Aurora Salmon', 2, 420, [3, 22], FR, { shape: 'fusiform', color: 0x6fd6b2, accent: 0xb9a8f0, extras: ['glow'] }, 'Glows green and purple. Definitely not a spy.', { req: { night: true } }),
  F('snowflakeray', 'Snowflake Ray', 2, 340, [5, 60], FR, { shape: 'ray', color: 0xe9f5fb, accent: 0xc4dff0, scale: 0.8 }, 'No two are alike. Both of them were rude.', { req: { weather: ['snow'] } }),
  F('yetibcrab', 'Yeti Crab', 2, 300, [0.4, 4], FR, { shape: 'crab', color: 0xeef4f8, accent: 0xc4d6e0 }, 'Furry and pale. Seen only by people nobody believes.', { req: { seasons: ['winter'] } }),
  F('wispfish', 'Wisp Fish', 2, 460, [0.1, 1.2], MU, { shape: 'fusiform', color: 0x9bf0d4, accent: 0xffffff, extras: ['glow'], scale: 0.8 }, 'Might be a fish. Might be a swamp light. Will not say.', { req: { night: true, weather: ['fog'] }, hidden: true }),
  F('cypresscatfish', 'Cypress Catfish', 2, 300, [4, 40], MU, { shape: 'fusiform', color: 0x7a5a40, accent: 0xc8a888, extras: ['whiskers'], scale: 1.1 }, 'Lives under tree roots and pays no rent.', { req: { weather: ['rain'] } }),
  F('marshmudskipper', 'Marsh Mudskipper', 2, 280, [0.1, 0.9], MU, { shape: 'fusiform', color: 0xa89a5a, accent: 0xe0d6a0, extras: ['spots'], scale: 0.8 }, 'Walks on land and will not stop telling you about it.', { req: { weather: ['rain'] } }),

  // ---------------- Epic ----------------
  F('hammerhead', 'Hammerhead Shark', 3, 1500, [80, 400], SH, { shape: 'shark', color: 0x7a8ca0, accent: 0xe4eaf0, extras: ['hammer'], scale: 1.25 }, 'Has the most dramatic forehead in the lake.'),
  F('moonlitkoi', 'Moonlit Koi', 3, 2200, [2, 18], SH, { shape: 'fusiform', color: 0xf4efe0, accent: 0xe9806a, extras: ['patches', 'glow'] }, 'Only comes out when the lake is feeling poetic.', { req: { night: true } }),
  F('anglerfish', 'Anglerfish', 3, 2600, [3, 40], ['shore', 'frost'], { shape: 'angler', color: 0x3a3a52, accent: 0xf2b84b, extras: ['lure'] }, 'Fishes for you while you fish for it.', { req: { night: true } }),
  F('tempestbarracuda', 'Tempest Barracuda', 3, 1900, [8, 45], SH, { shape: 'long', color: 0x2f3a58, accent: 0xa0b0d0, extras: ['stripes'], scale: 1.1 }, 'Surfs on lightning and complains about the signal.', { req: { night: true, weather: ['storm'] } }),
  F('rimefangeel', 'Rimefang Eel', 3, 2000, [4, 30], FR, { shape: 'long', color: 0xa8d0e8, accent: 0xffffff, extras: ['ice', 'glow'] }, 'Bites with frost. Hide your toes.', { req: { seasons: ['winter'], night: true }, hidden: true }),
  F('glaciershark', 'Glacier Shark', 3, 2400, [90, 420], FR, { shape: 'shark', color: 0x9cc0d6, accent: 0xeaf6fc, extras: ['ice'], scale: 1.25 }, 'A shark that is mostly iceberg. Do not ask about the iceberg.', { req: { seasons: ['winter'], weather: ['snow'] } }),
  F('nightshark', 'Night Shark', 3, 2300, [120, 450], ['murk', 'shore'], { shape: 'shark', color: 0x2a3550, accent: 0x7a8cc0, extras: ['glow'], scale: 1.3 }, 'Why is there a shark in a swamp? Nobody asked it.', { req: { night: true, weather: ['storm'] } }),
  F('voodooangler', 'Voodoo Angler', 3, 2550, [3, 38], MU, { shape: 'angler', color: 0x4a3050, accent: 0x9cf0a0, extras: ['lure'] }, 'Its lure whispers your name. Do not answer.', { req: { night: true, weather: ['fog'] } }),

  // ---------------- Far zone (reached by boat) ----------------
  F('shoaltuna', 'Shoal Tuna', 2, 480, [30, 200], SH, { shape: 'fusiform', color: 0x4a6a90, accent: 0xd0dcea, scale: 1.15 }, 'Fast, serious and probably training for something.', { zone: 'far' }),
  F('icebreakerpike', 'Icebreaker Pike', 2, 450, [8, 60], FR, { shape: 'long', color: 0xaed4e8, accent: 0xffffff, extras: ['ice'], scale: 1.15 }, 'Breaks the ice just to say hello.', { zone: 'far' }),
  F('mosskinggar', 'Moss King Gar', 2, 420, [20, 120], MU, { shape: 'long', color: 0x4f6a35, accent: 0xc3cf8d, extras: ['plates'], scale: 1.2 }, 'Crowned himself and nobody argued.', { zone: 'far' }),
  F('tidalmanta', 'Tidal Manta', 3, 2400, [80, 320], SH, { shape: 'ray', color: 0x3a5a8a, accent: 0xc4d6ea, scale: 1.3 }, 'Flies underwater and refuses to explain how.', { zone: 'far' }),
  F('auroraray', 'Aurora Ray', 3, 2500, [60, 260], FR, { shape: 'ray', color: 0x6fd6b2, accent: 0xb9a8f0, extras: ['glow'], scale: 1.3 }, 'Wears the northern lights like a coat.', { zone: 'far', req: { night: true } }),
  F('bogleviathan', 'Bog Leviathan Eel', 3, 2450, [30, 200], MU, { shape: 'long', color: 0x3a4a2e, accent: 0x9fb090, extras: ['glow'], scale: 1.3 }, 'Smaller than the rumours. Still enormous.', { zone: 'far', req: { weather: ['fog'] } }),

  // ---------------- Legendary ----------------
  F('goldensturgeon', 'Golden Sturgeon', 4, 9000, [60, 320], ['shore', 'frost'], { shape: 'long', color: 0xf2b84b, accent: 0xfff0b8, extras: ['plates'], scale: 1.3 }, 'Older than the pier, richer than you.'),
  F('ghosteel', 'Ghost Eel', 4, 14000, [3, 25], ['shore', 'murk'], { shape: 'long', color: 0xbfd3e0, accent: 0xffffff, extras: ['glow'], alpha: 0.85 }, 'Appears in your bag, then briefly in your dreams.', { req: { night: true } }),
  F('harvestmoonkoi', 'Harvest Moon Koi', 4, 12000, [3, 22], SH, { shape: 'fusiform', color: 0xf2c14b, accent: 0xfff0c0, extras: ['patches', 'glow'], scale: 1.1 }, 'Appears under a big orange moon. Tastes like nostalgia.', { req: { seasons: ['autumn'], night: true, weather: ['clear'] } }),
  F('frostmawsturgeon', 'Frostmaw Sturgeon', 4, 11000, [70, 340], FR, { shape: 'long', color: 0xcfe8f5, accent: 0xffffff, extras: ['plates', 'glow'], scale: 1.3 }, 'As old as the first snowfall and twice as grumpy.', { req: { seasons: ['winter'], night: true, weather: ['snow'] } }),
  F('drownedsturgeon', 'Drowned Sturgeon', 4, 9800, [60, 300], MU, { shape: 'long', color: 0x4f6a5a, accent: 0xa6c2b0, extras: ['plates'], scale: 1.3 }, 'Sank long ago and simply kept going.', { req: { night: true, weather: ['rain'] }, hidden: true }),

  // ---------------- Mythic ----------------
  F('phantomray', 'Phantom Ray', 5, 60000, [40, 260], ['shore', 'murk'], { shape: 'ray', color: 0x6a4fa0, accent: 0xc9b8f0, extras: ['glow'], scale: 1.3 }, 'Blinks across the water. Do not blink back.', { req: { night: true } }),
  F('hexeel', 'Hex Eel', 5, 62000, [15, 90], MU, { shape: 'long', color: 0x7a3fa8, accent: 0xd9a8ff, extras: ['glow'], scale: 1.2 }, 'Flips your world upside down. Mostly your controls.', { req: { night: true, weather: ['fog'] }, reel: { behavior: 'flip' } }),

  // ---------------- Exotic ----------------
  F('zeusfish', 'Zeus Fish', 6, 250000, [100, 500], SH, { shape: 'fusiform', color: 0xf2e06a, accent: 0xfffbe0, extras: ['bolt'], scale: 1.4 }, 'Throws lightning when it loses its temper.', { req: { weather: ['storm'] }, reel: { behavior: 'lightning' } }),
  F('cryokoi', 'Cryo Koi', 6, 260000, [30, 160], FR, { shape: 'fusiform', color: 0x9fe4ff, accent: 0xffffff, extras: ['patches', 'glow', 'ice'], scale: 1.4 }, 'Freezes time. Also freezes your bar. Sorry.', { req: { seasons: ['winter'], night: true, weather: ['snow'] }, reel: { behavior: 'freeze' } }),

  // ---------------- v4a: Rainbow Islands (above the clouds) ----------------
  F('cloudcarp', 'Cloud Carp', 3, 6000, [5, 60], RB, { shape: 'round', color: 0xdfe9f5, accent: 0xffffff, extras: ['spots'], scale: 1.1 }, 'Round, soft and mostly vapour. Please do not squeeze.'),
  F('prismtrout', 'Prism Trout', 4, 14000, [10, 90], RB, { shape: 'fusiform', color: 0xf0a8c0, accent: 0x9fe4ff, extras: ['stripes'], scale: 1.2 }, 'Splits sunlight into seven opinions.'),
  F('skybream', 'Sky Bream', 4, 16000, [20, 120], RB, { shape: 'round', color: 0x8fd0f0, accent: 0xfff0b8, extras: ['patches'], scale: 1.2 }, 'Swims upside down because the ground is below it.'),
  F('rainfinkoi', 'Rainfin Koi', 5, 70000, [30, 220], RB, { shape: 'fusiform', color: 0xffb870, accent: 0xb8f0c8, extras: ['patches', 'glow'], scale: 1.3 }, 'Every fin is a different colour and none of them match on purpose.'),
  F('spectrumray', 'Spectrum Ray', 5, 75000, [60, 400], RB, { shape: 'ray', color: 0xb8a0f0, accent: 0xa0f0d8, extras: ['glow'], scale: 1.4 }, 'A flying carpet that has seen things.'),
  F('auroraeel', 'Aurora Eel', 5, 80000, [20, 150], RB, { shape: 'long', color: 0x70e0c0, accent: 0xd8a8ff, extras: ['glow'], scale: 1.3 }, 'Ripples in green and violet, and sulks if you call it a ribbon.'),
  F('pastelpike', 'Pastel Pike', 5, 72000, [15, 130], RB, { shape: 'long', color: 0xf8c8d8, accent: 0xc8e8f8, extras: ['stripes'], scale: 1.2 }, 'Fierce, but in a very soft shade.'),
  F('halomanta', 'Halo Manta', 5, 90000, [100, 700], RB, { shape: 'ray', color: 0xfff0b8, accent: 0xffffff, extras: ['glow', 'spots'], scale: 1.5 }, 'Wears a ring of light and has never once been humble about it.'),
  F('irisdragonfish', 'Iris Dragonfish', 6, 300000, [80, 500], RB, { shape: 'long', color: 0xe86ab8, accent: 0xf8e060, extras: ['glow', 'stripes'], scale: 1.6 }, 'Messenger of the rainbow. The message is "bite".', { reel: { behavior: 'flip', speedMul: 1.05 } }),
  F('nimbuswhale', 'Nimbus Whale', 6, 520000, [4000, 12000], RB, { shape: 'shark', color: 0xe8eef8, accent: 0xa8b8d0, extras: ['patches'], scale: 1.9 }, 'A thundercloud that learned to swim and kept the grumbling.', { reel: { behavior: 'freeze', speedMul: 1.1 } }),
  F('sunbowleviathan', 'Sunbow Leviathan', 6, 480000, [1500, 5000], RB, { shape: 'long', color: 0xf8a840, accent: 0xff6a8a, extras: ['glow', 'bolt'], scale: 1.9 }, 'The whole rainbow, coiled up and furious.', { reel: { behavior: 'lightning', speedMul: 1.1 } }),
  F('rainbowkoiking', 'Rainbow Koi King', 6, 350000, [200, 900], RB, { shape: 'fusiform', color: 0xffd060, accent: 0x80e0f0, extras: ['patches', 'glow'], scale: 1.7 }, 'Only holds court while the rainbow is up.', { req: { weather: ['rainbow'] }, reel: { behavior: 'flip', speedMul: 1.1 } }),

  // ---------------- v4a: Olymp Shore ----------------
  F('marblecarp', 'Marble Carp', 4, 25000, [20, 150], OL, { shape: 'round', color: 0xe8e4dc, accent: 0x9fb0c8, extras: ['stripes'], scale: 1.2 }, 'Carved, apparently, by someone with a lot of free time.'),
  F('olivebass', 'Olive Bass', 4, 28000, [15, 110], OL, { shape: 'fusiform', color: 0x8a9a4a, accent: 0xe8e0a0, extras: ['spots'], scale: 1.2 }, 'Takes itself as seriously as a laurel wreath.'),
  F('ambrosiatrout', 'Ambrosia Trout', 5, 150000, [30, 240], OL, { shape: 'fusiform', color: 0xf8e0a0, accent: 0xffffff, extras: ['glow'], scale: 1.3 }, 'Tastes like a very good idea. Do not eat it; it is divine.'),
  F('laureleel', 'Laurel Eel', 5, 160000, [30, 200], OL, { shape: 'long', color: 0x7a9a50, accent: 0xf8e8a0, extras: ['stripes'], scale: 1.3 }, 'Crowned for winning a race nobody else entered.'),
  F('thundersturgeon', 'Thunder Sturgeon', 6, 700000, [300, 1500], OL, { shape: 'long', color: 0x7a86b0, accent: 0xf2e06a, extras: ['plates', 'bolt'], scale: 1.8 }, 'Zeus left it here to keep an eye on things. It is bored.', { reel: { behavior: 'lightning', speedMul: 1.1 } }),
  F('pegasusray', 'Pegasus Ray', 6, 800000, [500, 2500], OL, { shape: 'ray', color: 0xf4f0ff, accent: 0xb8c8f0, extras: ['glow'], scale: 1.8 }, 'Winged, white and certain it could fly if it really wanted to.', { reel: { behavior: 'flip', speedMul: 1.1 } }),

  // ---------------- v4a: Forge of Hephaestus ----------------
  F('embercarp', 'Ember Carp', 4, 40000, [25, 160], FO, { shape: 'round', color: 0xd8542c, accent: 0xf8c060, extras: ['glow'], scale: 1.2 }, 'Keeps the water warm and the mood the opposite.'),
  F('anvilpike', 'Anvil Pike', 5, 220000, [60, 320], FO, { shape: 'long', color: 0x4a4a52, accent: 0xe8a060, extras: ['plates'], scale: 1.3 }, 'Hammered into shape and still annoyed about it.'),
  F('magmaleviathan', 'Magma Leviathan', 6, 1000000, [2000, 9000], FO, { shape: 'shark', color: 0xb83a1c, accent: 0xffb040, extras: ['glow', 'plates'], scale: 2 }, 'Poured, not born. Please do not hold it too long.', { reel: { behavior: 'lightning', speedMul: 1.15 } }),

  // ---------------- v4a: Helios Gardens ----------------
  F('sunscalebream', 'Sunscale Bream', 4, 42000, [20, 130], HE, { shape: 'round', color: 0xf8c840, accent: 0xfff4c0, extras: ['spots'], scale: 1.2 }, 'Each scale is a tiny sunrise. Together, a very long morning.'),
  F('daybreakkoi', 'Daybreak Koi', 5, 230000, [40, 260], HE, { shape: 'fusiform', color: 0xffa860, accent: 0xfff0c0, extras: ['patches', 'glow'], scale: 1.3 }, 'Only visits while the sun is up and is smug about it.', { req: { night: false } }),
  F('heliosdragonfish', 'Helios Dragonfish', 6, 1100000, [400, 2000], HE, { shape: 'long', color: 0xf8d060, accent: 0xff8a40, extras: ['glow', 'stripes'], scale: 1.8 }, 'Drags the sun across the sky and expects a tip.', { req: { night: false }, reel: { behavior: 'flip', speedMul: 1.15 } }),

  // ---------------- v4a: Underworld River ----------------
  F('styxeel', 'Styx Eel', 4, 45000, [20, 140], UW, { shape: 'long', color: 0x3a4a5a, accent: 0x8ac0d0, extras: ['glow'], scale: 1.2 }, 'Swears oaths on the river it lives in. It is never late.'),
  F('shadecatfish', 'Shade Catfish', 5, 240000, [50, 300], UW, { shape: 'fusiform', color: 0x2a2a3a, accent: 0x9a8ac8, extras: ['whiskers', 'glow'], scale: 1.4 }, 'Mostly shadow. The whiskers are the part that bite.', { req: { night: true } }),
  F('cerberusgar', 'Cerberus Gar', 6, 1200000, [1000, 6000], UW, { shape: 'long', color: 0x4a2a3a, accent: 0xe84a4a, extras: ['plates', 'glow'], scale: 2 }, 'Three heads, one bad attitude and a lot of teeth to share.', { reel: { behavior: 'flip', speedMul: 1.15 } }),

  // ---------------- v4a: Poseidon's Sea Palace ----------------
  F('pearlsnapper', 'Pearl Snapper', 4, 46000, [25, 160], PA, { shape: 'fusiform', color: 0xf4e8e8, accent: 0xa8d8e8, extras: ['spots'], scale: 1.2 }, 'Pretty, polished and a little too pleased about it.'),
  F('tridentmarlin', 'Trident Marlin', 5, 250000, [100, 600], PA, { shape: 'fusiform', color: 0x2a78a8, accent: 0xe8f4f8, extras: ['sword'], scale: 1.5 }, 'Has three points and makes every one of them.'),
  F('krakenpup', 'Kraken Pup', 6, 1400000, [3000, 15000], PA, { shape: 'jelly', color: 0x5a3a8a, accent: 0xd8a8f0, extras: ['glow'], scale: 1.9 }, 'Only a pup. Do not ask what the parents look like.', { reel: { behavior: 'freeze', speedMul: 1.15 } }),

  // ---------------- Global fish (only 50 of each in the whole world, handed out by the server) ----------------
  F('orca', 'Orca', 6, 120000, [2000, 6000], [], { shape: 'shark', color: 0x1b2b36, accent: 0xf4efe6, extras: ['patches'], scale: 1.6 }, 'Black, white and extremely sure of itself.', { zone: 'global', global: true, reel: { behavior: 'flip', speedMul: 1.15 } }),
  F('narwhal', 'Narwhal', 6, 180000, [800, 1600], [], { shape: 'fusiform', color: 0xa9bccb, accent: 0xeef4f8, extras: ['sword', 'spots'], scale: 1.5 }, 'The unicorn of the sea. It would like you to stop saying that.', { zone: 'global', global: true, reel: { behavior: 'freeze', speedMul: 1.1 } }),
  F('megalodon', 'Megalodon', 6, 500000, [15000, 50000], [], { shape: 'shark', color: 0x56637a, accent: 0xdde4ea, scale: 1.9 }, 'Extinct, apparently. Nobody told it.', { zone: 'global', global: true, reel: { behavior: 'lightning', speedMul: 1.2 } }),
  // ---------------- v4b: The Abyss ----------------
  F('gloomcod', 'Gloom Cod', 3, 9000, [20, 160], AB, { shape: 'fusiform', color: 0x3a4a68, accent: 0x8aa0c8 }, 'A cod that gave up on daylight and never looked back.'),
  F('deeplantern', 'Deep Lantern Fish', 3, 12000, [5, 60], AB, { shape: 'fusiform', color: 0x2a3a58, accent: 0x9bf0d4, extras: ['glow', 'spots'] }, 'Carries its own light. Still gets lost.'),
  F('ghostcatfish', 'Ghost Catfish', 3, 11000, [30, 300], AB, { shape: 'fusiform', color: 0xc8d4e0, accent: 0xffffff, extras: ['whiskers', 'glow'] }, 'See-through, whiskery and very rude about it.', { hidden: true }),
  F('pressurepuffer', 'Pressure Puffer', 4, 55000, [20, 220], AB, { shape: 'puffer', color: 0x5a4a78, accent: 0xc8b0f0, extras: ['spots'] }, 'Puffs up so the deep cannot squash it. Mostly works.'),
  F('blackeel', 'Black Eel', 4, 60000, [40, 350], AB, { shape: 'long', color: 0x1a1a28, accent: 0x6a5a98 }, 'Black on black. You only notice it when it bites.'),
  F('vampiresquid', 'Vampire Squid', 4, 70000, [30, 200], AB, { shape: 'jelly', color: 0x6a1a30, accent: 0xe8508a, extras: ['glow'] }, 'Not a vampire. Not a squid. Has opinions about both.'),
  F('fangtooth', 'Fangtooth', 4, 65000, [10, 90], AB, { shape: 'fusiform', color: 0x3a3a48, accent: 0xe8e0d0 }, 'All fangs, no chin, no regrets.'),
  F('viperfish', 'Viperfish', 4, 80000, [20, 120], AB, { shape: 'long', color: 0x2a4a58, accent: 0x9bf0d4, extras: ['glow'] }, 'Hunts with a lamp on a stick. Very efficient.', { hidden: true }),
  F('anglerking', 'Angler King', 5, 300000, [200, 900], AB, { shape: 'angler', color: 0x3a2a48, accent: 0xf2e06a, extras: ['glow'] }, 'Has a lamp, a crown and a terrible attitude.'),
  F('ghostshark', 'Ghost Shark', 5, 340000, [500, 3000], AB, { shape: 'shark', color: 0xb8c4d4, accent: 0xffffff, extras: ['patches'] }, 'Moves like it forgot to be solid.', { hidden: true }),
  F('abyssalray', 'Abyssal Ray', 5, 320000, [300, 2500], AB, { shape: 'ray', color: 0x2a2a48, accent: 0x7a6ac8, extras: ['spots'] }, 'Glides like a slow black kite.'),
  F('oarfish', 'Oarfish', 5, 360000, [800, 4000], AB, { shape: 'long', color: 0xc0c8d8, accent: 0xe8508a }, 'Long, silver and always rumoured to predict things.'),
  F('giantsquid', 'Giant Squid', 6, 1500000, [2000, 9000], AB, { shape: 'jelly', color: 0x8a2a3a, accent: 0xf0a0a8, scale: 1.6 }, 'Bigger than the boat. Hopes you noticed.', { reel: { behavior: 'freeze', speedMul: 1.05 } }),
  F('phantommanta', 'Phantom Manta', 6, 1800000, [3000, 12000], AB, { shape: 'ray', color: 0xa8b8d8, accent: 0xffffff, extras: ['glow'], scale: 1.6 }, 'A shadow with wings that remembers every boat.', { hidden: true, reel: { behavior: 'flip' } }),
  F('deepdragon', 'Deep Dragon', 6, 2000000, [1500, 8000], AB, { shape: 'long', color: 0x3a1a58, accent: 0xf2b84b, extras: ['glow', 'stripes'], scale: 1.6 }, 'Breathes bubbles. Very hot ones.', { reel: { behavior: 'flip', speedMul: 1.1 } }),
  F('voidwhale', 'Void Whale', 6, 3500000, [10000, 40000], AB, { shape: 'shark', color: 0x14142a, accent: 0x5a4ab8, extras: ['glow'], scale: 1.6 }, 'Sings so low you feel it in the reel.', { reel: { behavior: 'freeze', speedMul: 1.1 } }),
  // ---------------- v4b: The Depths ----------------
  F('lavamoray', 'Lava Moray', 5, 660000, [200, 1200], DP, { shape: 'long', color: 0xc83a1c, accent: 0xf8b040, extras: ['glow', 'spots'] }, 'Lives in a vent and takes its soup very hot.'),
  F('abyssjelly', 'Abyss Jelly', 4, 150000, [5, 60], DP, { shape: 'jelly', color: 0x8a4ac8, accent: 0xe8c8ff, extras: ['glow'] }, 'Glows to say hello. Stings to say goodbye.'),
  F('trenchcrab', 'Trench Crab', 4, 120000, [50, 400], DP, { shape: 'crab', color: 0xa84a3a, accent: 0xf0c8a0 }, 'Walks sideways to avoid questions.'),
  F('hadalsnailfish', 'Hadal Snailfish', 4, 130000, [10, 80], DP, { shape: 'fusiform', color: 0xe8c8c8, accent: 0xffffff }, 'The deepest fish there is. Looks like a sad ghost.'),
  F('ventturtle', 'Vent Turtle', 5, 600000, [300, 1500], DP, { shape: 'turtle', color: 0x8a5a3a, accent: 0xe8a040, extras: ['patches'] }, 'Warms up at volcanic vents. Slowly.'),
  F('gulpereel', 'Gulper Eel', 5, 620000, [400, 2000], DP, { shape: 'long', color: 0x2a2a3a, accent: 0xc8508a }, 'Mostly mouth. Mouth-first.'),
  F('starlessray', 'Starless Ray', 5, 680000, [600, 4000], DP, { shape: 'ray', color: 0x14142a, accent: 0x6a6a98, extras: ['spots'] }, 'Has never seen a star and is fine with that.'),
  F('blindshark', 'Blind Shark', 5, 650000, [800, 5000], DP, { shape: 'shark', color: 0x4a4a58, accent: 0xa8a8b8 }, 'Cannot see you. Does not need to.', { hidden: true }),
  F('tombfish', 'Tombfish', 5, 700000, [500, 3500], DP, { shape: 'round', color: 0x5a5a48, accent: 0xd8d0b8, extras: ['plates'] }, 'Armoured like a small sunken cathedral.', { hidden: true }),
  F('elderangler', 'Elder Angler', 6, 5000000, [8000, 40000], DP, { shape: 'angler', color: 0x2a1a3a, accent: 0xff6a8a, extras: ['glow'], scale: 1.6 }, 'Older than the lamp it carries.', { reel: { behavior: 'flip', speedMul: 1.1 } }),
  F('kraken', 'Kraken', 6, 6000000, [20000, 80000], DP, { shape: 'jelly', color: 0x4a2a6a, accent: 0xe8508a, extras: ['glow'], scale: 1.6 }, 'The real one. It has heard the stories and did not enjoy them.', { reel: { behavior: 'lightning', speedMul: 1.15 } }),
  F('trenchleviathan', 'Trench Leviathan', 6, 8000000, [30000, 120000], DP, { shape: 'long', color: 0x1a2a4a, accent: 0x5ab8e8, extras: ['glow', 'stripes'], scale: 1.6 }, 'Fills the trench. Everything else lives around it.', { reel: { behavior: 'freeze', speedMul: 1.15 } }),
  F('midnightmegalodon', 'Midnight Megalodon', 6, 7500000, [40000, 150000], DP, { shape: 'shark', color: 0x10101e, accent: 0x6a5ac8, extras: ['glow'], scale: 1.6 }, 'Older than teeth. Only shows up when you can see.', { hidden: true, reel: { behavior: 'lightning', speedMul: 1.1 } }),
  F('titanlarva', 'Titan Larva', 6, 9000000, [60000, 200000], DP, { shape: 'long', color: 0x5a8ac8, accent: 0xf2e06a, extras: ['glow'], scale: 1.6 }, 'Small, for a Titan. That is the scary part.', { reel: { behavior: 'freeze', speedMul: 1.2 } }),
  // ---------------- v4c: Owl's Land (night only) ----------------
  F('featherfin', 'Featherfin', 3, 14000, [2, 30], OW, { shape: 'fusiform', color: 0x8a7a5a, accent: 0xe8dcc0, extras: ['stripes'] }, 'Has feathers. Nobody asked.', { v4c: true }),
  F('nightperch', 'Night Perch', 3, 15000, [3, 40], OW, { shape: 'fusiform', color: 0x3a3a6a, accent: 0xa8a8e8, extras: ['stripes'] }, 'Only bites when the owls are awake.', { v4c: true }),
  F('hootcarp', 'Hoot Carp', 3, 16000, [10, 120], OW, { shape: 'round', color: 0x6a5a4a, accent: 0xe8d8b0, extras: ['whiskers'] }, 'Makes a noise like a very small owl.', { v4c: true }),
  F('owlfish', 'Owlfish', 4, 90000, [20, 200], OW, { shape: 'round', color: 0x7a6a4a, accent: 0xf2e0a0, extras: ['spots'] }, 'Stares at you. Blinks once. Judges.', { v4c: true }),
  F('talonpike', 'Talon Pike', 4, 95000, [20, 180], OW, { shape: 'long', color: 0x5a4a3a, accent: 0xe8c878 }, 'Hunts like a bird and swims like a regret.', { v4c: true }),
  F('duskeel', 'Dusk Eel', 4, 100000, [30, 250], OW, { shape: 'long', color: 0x4a3a5a, accent: 0xc8a8e8, extras: ['glow'] }, 'Appears at the exact moment the sky changes its mind.', { v4c: true }),
  F('moonbass', 'Moon Bass', 4, 105000, [40, 300], OW, { shape: 'fusiform', color: 0xb8c0d8, accent: 0xffffff, extras: ['patches'] }, 'Pale, round and slightly smug.', { v4c: true }),
  F('stargazer', 'Stargazer', 5, 450000, [100, 900], OW, { shape: 'round', color: 0x3a3a5a, accent: 0xf2e06a, extras: ['spots', 'glow'] }, 'Looks up all day. Has seen everything twice.', { v4c: true }),
  F('lunaray', 'Luna Ray', 5, 480000, [300, 2500], OW, { shape: 'ray', color: 0xc8d0e8, accent: 0xffffff, extras: ['glow'] }, 'Glides like moonlight on a pond.', { v4c: true }),
  F('nocturnekoi', 'Nocturne Koi', 5, 500000, [200, 1800], OW, { shape: 'fusiform', color: 0x2a2a5a, accent: 0xf2b84b, extras: ['patches', 'glow'] }, 'Plays a very slow song on every bite.', { v4c: true }),
  F('eclipseeel', 'Eclipse Eel', 5, 520000, [400, 3000], OW, { shape: 'long', color: 0x1a1a2a, accent: 0xf2b84b, extras: ['glow'] }, 'One long, dark second of silence.', { v4c: true }),
  F('owlking', 'Owl King', 6, 2500000, [800, 6000], OW, { shape: 'round', color: 0x6a4a2a, accent: 0xf2e0a0, extras: ['spots', 'glow'], scale: 1.6 }, 'Rules the night shift. Has a crown, a mouse and a grudge.', { v4c: true, reel: { behavior: 'flip', speedMul: 1.1 } }),
  F('celestialwhale', 'Celestial Whale', 6, 4000000, [8000, 40000], OW, { shape: 'shark', color: 0x2a2a5a, accent: 0xf2e06a, extras: ['glow', 'patches'], scale: 1.6 }, 'Swims between the stars and the lake with equal ease.', { v4c: true, reel: { behavior: 'freeze', speedMul: 1.1 } }),
  F('dreamserpent', 'Dream Serpent', 6, 3000000, [1500, 9000], OW, { shape: 'long', color: 0x6a3a8a, accent: 0xf8c0e8, extras: ['glow', 'stripes'], scale: 1.6 }, 'Only exists when you are not sure it does.', { v4c: true, reel: { behavior: 'flip', speedMul: 1.1 } }),
  F('constellationray', 'Constellation Ray', 6, 3500000, [3000, 15000], OW, { shape: 'ray', color: 0x14143a, accent: 0xf2e06a, extras: ['spots', 'glow'], scale: 1.6 }, 'Wears a map of the night sky on its back.', { v4c: true, reel: { behavior: 'lightning', speedMul: 1.1 } }),
  F('midnightphoenixfish', 'Midnight Phoenix Fish', 6, 5000000, [2000, 12000], OW, { shape: 'fusiform', color: 0xc8401c, accent: 0xf8d040, extras: ['glow', 'bolt'], scale: 1.6 }, 'Burns bright, sinks, comes back at midnight.', { v4c: true, reel: { behavior: 'lightning', speedMul: 1.1 } }),
  // ---------------- v4c: Blood Moon fish (shore, frost and murk, only during a Blood Moon) ----------------
  F('crimsoncarp', 'Crimson Carp', 4, 60000, [20, 180], EV, { shape: 'round', color: 0x9a1a2a, accent: 0xe86a7a, extras: ['whiskers'] }, 'Red as a warning. Tastes like one too.', { v4c: true, req: { event: 'bloodmoon' } }),
  F('bloodpike', 'Blood Pike', 4, 65000, [20, 160], EV, { shape: 'long', color: 0x7a1a1a, accent: 0xe8a0a0, extras: ['spots'] }, 'The moon made it angry.', { v4c: true, req: { event: 'bloodmoon' } }),
  F('scarletgar', 'Scarlet Gar', 5, 300000, [100, 800], EV, { shape: 'long', color: 0xa8201c, accent: 0xf2a8a0, extras: ['stripes'] }, 'All teeth and a very bad mood.', { v4c: true, req: { event: 'bloodmoon' } }),
  F('hemoeel', 'Hemo Eel', 5, 330000, [120, 900], EV, { shape: 'long', color: 0x5a0a1a, accent: 0xe8506a, extras: ['glow'] }, 'Hums a tune only vampires like.', { v4c: true, req: { event: 'bloodmoon' } }),
  F('bloodmoonleviathan', 'Blood Moon Leviathan', 6, 1200000, [1000, 8000], EV, { shape: 'long', color: 0x6a0a1a, accent: 0xf0402c, extras: ['glow', 'stripes'], scale: 1.6 }, 'Rises with the red moon and sinks with it.', { v4c: true, req: { event: 'bloodmoon' }, reel: { behavior: 'lightning', speedMul: 1.1 } }),
  // ---------------- v4c: Meteor Shower fish ----------------
  F('stardustminnow', 'Stardust Minnow', 3, 8000, [0.1, 2], EV, { shape: 'fusiform', color: 0xd8d0f0, accent: 0xffffff, extras: ['glow'] }, 'Sparkles when it swims. Pretends not to.', { v4c: true, req: { event: 'meteor' } }),
  F('meteorperch', 'Meteor Perch', 4, 55000, [5, 60], EV, { shape: 'fusiform', color: 0xc86a2a, accent: 0xf8d870, extras: ['stripes'] }, 'Hit the water at speed and then stayed.', { v4c: true, req: { event: 'meteor' } }),
  F('cometray', 'Comet Ray', 5, 280000, [200, 1500], EV, { shape: 'ray', color: 0x5a8ac8, accent: 0xf8f8ff, extras: ['glow'] }, 'Leaves a tail. Does not leave a tip.', { v4c: true, req: { event: 'meteor' } }),
  F('fallingstarkoi', 'Falling Star Koi', 5, 310000, [100, 800], EV, { shape: 'fusiform', color: 0xf8d870, accent: 0xffffff, extras: ['patches', 'glow'] }, 'Make a wish. It will ignore it.', { v4c: true, req: { event: 'meteor' } }),
  F('impactwhale', 'Impact Whale', 6, 1100000, [3000, 15000], EV, { shape: 'shark', color: 0x3a2a2a, accent: 0xf89040, extras: ['glow'], scale: 1.6 }, 'Landed in the lake. The lake is still thinking about it.', { v4c: true, req: { event: 'meteor' }, reel: { behavior: 'freeze', speedMul: 1.1 } }),
  // ---------------- v4c: a few more for the Olymp places ----------------
  F('slagcarp', 'Slag Carp', 4, 40000, [30, 200], FO, { shape: 'round', color: 0x6a3a2a, accent: 0xf08a3a, extras: ['whiskers'] }, 'Still hot from the forge.', { v4c: true }),
  F('moltenmoray', 'Molten Moray', 5, 200000, [100, 700], FO, { shape: 'long', color: 0xc8401c, accent: 0xf8c040, extras: ['glow'] }, 'Drips when it is angry.', { v4c: true }),
  F('magmakraken', 'Magma Kraken', 6, 900000, [1000, 6000], FO, { shape: 'jelly', color: 0x8a1a0a, accent: 0xf8a040, extras: ['glow'], scale: 1.6 }, 'Hammered into shape. It did not enjoy it.', { v4c: true }),
  F('sunperch', 'Sun Perch', 4, 40000, [20, 180], HE, { shape: 'fusiform', color: 0xf8c040, accent: 0xfff4c0, extras: ['stripes'] }, 'Warm to the touch and proud of it.', { v4c: true }),
  F('ambertrout', 'Amber Trout', 5, 210000, [80, 600], HE, { shape: 'fusiform', color: 0xd89a2a, accent: 0xfff0b0, extras: ['spots'] }, 'Set in resin, apparently by choice.', { v4c: true }),
  F('solarsturgeon', 'Solar Sturgeon', 6, 950000, [1200, 7000], HE, { shape: 'long', color: 0xf8d040, accent: 0xffffff, extras: ['plates', 'glow'], scale: 1.6 }, 'The garden’s old gold. Polish it, and it politely refuses.', { v4c: true }),
  F('styxcatfish', 'Styx Catfish', 4, 42000, [30, 220], UW, { shape: 'fusiform', color: 0x3a3a4a, accent: 0xa8b8c8, extras: ['whiskers'] }, 'Swore an oath on the river and keeps it.', { v4c: true }),
  F('ashenpike', 'Ashen Pike', 5, 205000, [100, 700], UW, { shape: 'long', color: 0x6a6a78, accent: 0xd8d8e8 }, 'Grey, long and always quietly disappointed.', { v4c: true }),
  F('charoncarp', 'Charon Carp', 6, 920000, [1000, 6500], UW, { shape: 'round', color: 0x2a2a3a, accent: 0x9a8ac8, extras: ['whiskers', 'glow'], scale: 1.6 }, 'Ferries other fish. The fare is unclear.', { v4c: true }),
  F('coralbass', 'Coral Bass', 4, 48000, [30, 200], PA, { shape: 'fusiform', color: 0xe8806a, accent: 0xfff0e0, extras: ['spots'] }, 'Pink from the palace gardens.', { v4c: true }),
  F('nautilusmarlin', 'Nautilus Marlin', 5, 260000, [120, 800], PA, { shape: 'long', color: 0x4a8ac8, accent: 0xf0e8d0, extras: ['stripes'] }, 'Fast, curly, and a little shell-shocked.', { v4c: true }),
  F('seakingshark', 'Sea King Shark', 6, 1500000, [3000, 15000], PA, { shape: 'shark', color: 0x1a6a8a, accent: 0xf2e06a, extras: ['plates'], scale: 1.6 }, 'Wears the palace’s spare crown.', { v4c: true }),
  // ---------------- Christmas: Frozen Spikes. `w` is the base spawn weight in percent, before luck. ----------------
  // Prices are the rarity's usual band plus about 20% as an event premium.
  F('iceperch', 'Ice Perch', 1, 90, [0.5, 3], SP, { shape: 'fusiform', color: 0x8fd0e8, accent: 0xf0fbff, extras: ['stripes', 'ice'] }, 'Wears its stripes frozen on.', { w: 10 }),
  F('frozencod', 'Frozen Cod', 2, 460, [2, 12], SP, { shape: 'fusiform', color: 0xaac4d8, accent: 0xffffff, extras: ['ice'] }, 'Already frozen. Saves you a step.', { w: 9 }),
  F('icicleeel', 'Icicle Eel', 3, 2400, [3, 20], SP, { shape: 'long', color: 0xbfe8ff, accent: 0xffffff, extras: ['ice', 'glow'] }, 'Snaps if you bend it. It will not let you bend it.', { w: 10 }),
  F('snowdrifttrout', 'Snowdrift Trout', 3, 2500, [2, 15], SP, { shape: 'fusiform', color: 0xe6eff6, accent: 0x9cc0d6, extras: ['spots'] }, 'Hides in the snow by standing very still.', { w: 10 }),
  F('candycanecarp', 'Candy Cane Carp', 3, 2700, [5, 30], SP, { shape: 'round', color: 0xf4f0f0, accent: 0xd83a3a, extras: ['stripes', 'whiskers'] }, 'Tastes of peppermint. Please do not check.', { w: 10 }),
  F('ornamentpuffer', 'Ornament Pufferfish', 3, 2900, [1, 6], SP, { shape: 'puffer', color: 0xc8303a, accent: 0xf2c14b, extras: ['glow'] }, 'Puffs up into a bauble and waits to be hung.', { w: 10 }),
  F('gingerbreadgoby', 'Gingerbread Goby', 3, 2300, [0.3, 2], SP, { shape: 'fusiform', color: 0xb06a32, accent: 0xfff0d8, extras: ['spots'], scale: 0.8 }, 'Iced by hand. Whose hand, nobody says.', { w: 10 }),
  F('polarauroraray', 'Polar Aurora Ray', 4, 14500, [20, 120], SP, { shape: 'ray', color: 0x6fe0c0, accent: 0xd8a8ff, extras: ['glow', 'ice'], scale: 1.3 }, 'A piece of the night sky that fell in.', { w: 10, req: { night: true } }),
  F('santaclawscrab', 'Santa Claws Crab', 4, 13500, [5, 40], SP, { shape: 'crab', color: 0xc8302a, accent: 0xffffff }, 'Red coat, white trim, very firm handshake.', { w: 10 }),
  F('snowglobejelly', 'Snowglobe Jelly', 4, 14000, [2, 25], SP, { shape: 'jelly', color: 0xcfeaff, accent: 0xffffff, extras: ['glow'] }, 'It only comes up while it snows. It brought its own.', { w: 10, req: { weather: ['snow'] } }),
  F('frostspikewyrm', 'Frost Spike Wyrm', 5, 73000, [100, 600], SP, { shape: 'long', color: 0x5aa8d8, accent: 0xffffff, extras: ['ice', 'glow', 'plates'], scale: 1.5 }, 'The spikes around the lake are its relatives.', { w: 1, reel: { behavior: 'chill' } }),
  // ---------------- The NULL biome: only Legendary and Mythic, no Exotic. `w` is the base spawn weight before luck. ----------------
  // Their D price is only the base: a NULL fish pays 1 N$ per 1,000 D of it (shared/null.ts).
  F('glitchperch', 'Glitch Perch', 4, 42000, [20, 140], NL, { shape: 'fusiform', color: 0xd83ad0, accent: 0x3af0e8, extras: ['stripes', 'glow'] }, 'Flickers between two colours and refuses to pick one.', { w: 10 }),
  F('undefinedeel', 'Undefined Eel', 4, 44000, [20, 160], NL, { shape: 'long', color: 0x2a2a3c, accent: 0x3af0e8, extras: ['glow'] }, 'Nobody can say what it is. The lake just shrugs.', { w: 10 }),
  F('deadpixelpuffer', 'Dead Pixel Puffer', 4, 41000, [10, 60], NL, { shape: 'puffer', color: 0x1c1c2a, accent: 0xf040c8, extras: ['spots'] }, 'One bright spot that never changes. It is very proud of it.', { w: 10 }),
  F('segfaultray', 'Segfault Ray', 4, 46000, [60, 260], NL, { shape: 'ray', color: 0x4a2a8a, accent: 0xff4a6a, extras: ['glow', 'plates'], scale: 1.3 }, 'Crashes into the pier. Every. Single. Time.', { w: 10 }),
  F('stacktracecrab', 'Stack Trace Crab', 4, 43000, [15, 90], NL, { shape: 'crab', color: 0x2a2a3a, accent: 0x5af08a, extras: ['plates'] }, 'Leaves a long list of footprints and no explanation.', { w: 10 }),
  F('kernelpanicshark', 'Kernel Panic Shark', 5, 230000, [300, 1200], NL, { shape: 'shark', color: 0x1a1030, accent: 0xff3a5a, extras: ['glow', 'plates'], scale: 1.5 }, 'Everything stops when it swims by. Even the water.', { w: 3 }),
  F('bluescreenjelly', 'Blue Screen Jelly', 5, 215000, [80, 400], NL, { shape: 'jelly', color: 0x1a4ad8, accent: 0xffffff, extras: ['glow'], scale: 1.3 }, 'Sad face, error code, and a very long wait.', { w: 2 }),
  F('memoryleakwyrm', 'Memory Leak Wyrm', 5, 270000, [200, 900], NL, { shape: 'long', color: 0x5a1a8a, accent: 0x3af0e8, extras: ['glow', 'plates'], scale: 1.5 }, 'Keeps getting longer. Nobody remembers asking it to.', { w: 2 }),
  // ---------------- v4c: Secret (about 1 in 5,000,000 casts; worth 100,000 D per kg, no mutations) ----------------
  F('sashaturtle', 'Sasha', 6, 0, [8, 9], [], { shape: 'turtle', color: 0x4a9a6a, accent: 0xf8d870, extras: ['patches', 'glow'], scale: 1.4 }, 'A very calm turtle. Knows exactly what she is worth.', { v4c: true, secret: true, perKg: 100000 }),
  F('mashaturtle', 'Masha', 6, 0, [8, 9], [], { shape: 'turtle', color: 0x5a7ac8, accent: 0xf8a8d0, extras: ['patches', 'glow'], scale: 1.4 }, 'Sasha’s best friend. Equally unbothered.', { v4c: true, secret: true, perKg: 100000 }),
];

export const fishById: Dict<Fish> = Object.fromEntries(fish.map((f) => [f.id, f]));

const reqMatch = (req: FishNeeds | undefined, c: Conditions) => {
  if (!req) return true;
  if (req.seasons && !req.seasons.includes(c.season)) return false;
  if (req.night != null && req.night !== c.night) return false;
  if (req.weather && !req.weather.includes(c.weather)) return false;
  if (req.event && req.event !== c.event?.id) return false;
  return true;
};

// Can this fish be caught right now, here, with this rod?
// zone: 'near' (from the pier) or 'far' (from a boat). Far-only fish never show up near the pier.
export function fishAvailable(f: Fish, { location, conditions, revealHidden = false, zone = 'near' }: { location: string; conditions: Conditions; revealHidden?: boolean; zone?: string }) {
  if (!f.loc.includes(location)) return false;
  if (f.zone === 'far' && zone !== 'far') return false;
  if (f.hidden && !revealHidden) return false;
  return reqMatch(f.req, conditions);
}

export function describeReq(f: Fish) {
  const r = f.req;
  if (!r) return 'Any time';
  const parts = [];
  if (r.seasons) parts.push(r.seasons.map((s) => s[0].toUpperCase() + s.slice(1)).join(' or '));
  if (r.night != null) parts.push(r.night ? 'Night' : 'Day');
  if (r.weather) parts.push(r.weather.map((w) => w[0].toUpperCase() + w.slice(1)).join(' or '));
  if (r.event) parts.push(r.event === 'bloodmoon' ? 'Blood Moon' : 'Meteor Shower');
  return parts.join(' + ');
}
