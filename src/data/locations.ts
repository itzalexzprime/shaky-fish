// Each location has its own scenery, fish pool and tier weights (null = use the defaults).
export interface Needs { level?: number; quests?: string[]; stairs?: boolean; elevator?: boolean; night?: boolean; event?: boolean; nullBiome?: boolean; submarine?: boolean; location?: string; area?: string; text?: string }
export interface Place {
  id: string; name: string; tagline: string; blurb: string; tierWeights: number[] | null; art: string; music: string; npcLoc?: string; requires?: Needs; far: { name: string; tierWeights: number[] | null };
  water?: boolean; deep?: boolean; biome?: string; eventOnly?: boolean; climate?: { season: string; blockMinutes: number; cycle: string[] };
  dark?: boolean; weightedFish?: boolean; snowflakes?: number;
}
export const locations: Place[] = [
  {
    id: 'shore', name: 'Shaky Shore', tagline: 'A friendly lake with a pier',
    blurb: 'Home water. Calm, green and full of the usual suspects. Storms and the changing seasons bring out the odd ones.',
    tierWeights: null, art: 'shore', music: 'shore',
    far: { name: 'Open water', tierWeights: [30, 25, 22, 12, 6, 1.2, 0.25] },
  },
  {
    id: 'frost', name: 'Frostmere Lake', tagline: 'Cold water, winter fish',
    blurb: 'A frozen-edged lake under pine hills. Winter and snow bring the best catches, and the coldest ones come out at night.',
    tierWeights: [52, 27, 12, 5, 2, 0.3, 0.08], art: 'frost', music: 'frost',
    far: { name: 'Thin ice', tierWeights: [28, 26, 24, 12, 6, 1, 0.3] },
  },
  {
    id: 'murk', name: 'Murkwater Swamp', tagline: 'Fog, rain and night',
    blurb: 'A mossy swamp that never quite dries out. Fog and rain hide strange fish, and a few only bite after dark.',
    tierWeights: [52, 26, 12, 5, 2, 0.4, 0.04], art: 'murk', music: 'murk',
    far: { name: 'Deep bog', tierWeights: [28, 26, 24, 12, 6, 1.4, 0.15] },
  },
  // ---------------- v4a ----------------
  {
    id: 'rainbow', name: 'Rainbow Islands', tagline: 'Above the clouds',
    blurb: 'Soft islands high over the weather. Reach them by the Rainbow Stairs, which only appear in spring right after rain. Once you have climbed, the islands stay yours.',
    tierWeights: [0, 0, 8, 34, 24, 22, 10], art: 'rainbow', music: 'rainbow', npcLoc: 'rainbow',
    requires: { stairs: true },
    far: { name: 'Cloud sea', tierWeights: [0, 0, 6, 26, 24, 28, 14] },
  },
  {
    id: 'olymp', name: 'Olymp Shore', tagline: 'Marble, thunder and gods',
    blurb: 'The main shore of Olymp. White columns, restless sky and fish that know the old stories. Shocked fish are common here.',
    tierWeights: [0, 0, 0, 0, 56, 30, 14], art: 'olymp', music: 'olymp', npcLoc: 'olymp', water: true,
    requires: { level: 250, quests: ['i1', 'i2', 'i3'], text: "Reach level 250 and finish Iris's first three quests" },
    far: { name: 'Thunder sea', tierWeights: [0, 0, 0, 0, 48, 34, 18] },
  },
  {
    id: 'forge', name: 'Forge of Hephaestus', tagline: 'Fire under the water',
    blurb: 'A volcanic forge where molten rivers meet the sea. Everything here has been hammered into shape.',
    tierWeights: [0, 0, 0, 0, 55, 31, 14], art: 'forge', music: 'forge', npcLoc: 'olymp', water: true,
    requires: { level: 320, area: 'olymp', text: 'Reach level 320 and open Olymp Shore' },
    far: { name: 'Lava sea', tierWeights: [0, 0, 0, 0, 46, 35, 19] },
  },
  {
    id: 'helios', name: 'Helios Gardens', tagline: 'Golden gardens in the sun',
    blurb: 'Terraced gardens that never quite finish being sunrise. The best fish come out in daylight.',
    tierWeights: [0, 0, 0, 0, 55, 31, 14], art: 'helios', music: 'helios', npcLoc: 'olymp', water: true,
    requires: { level: 400, area: 'olymp', text: 'Reach level 400 and open Olymp Shore' },
    far: { name: 'Golden sea', tierWeights: [0, 0, 0, 0, 46, 35, 19] },
  },
  {
    id: 'underworld', name: 'Underworld River', tagline: 'A slow, dark river',
    blurb: 'A cold river that runs below everything. Quiet, grey and watchful. Some fish only rise at night.',
    tierWeights: [0, 0, 0, 0, 55, 31, 14], art: 'underworld', music: 'underworld', npcLoc: 'olymp', water: true,
    requires: { level: 400, area: 'olymp', text: 'Reach level 400 and open Olymp Shore' },
    far: { name: 'The deep bend', tierWeights: [0, 0, 0, 0, 46, 35, 19] },
  },
  {
    id: 'palace', name: "Poseidon's Sea Palace", tagline: 'Pearl halls under the waves',
    blurb: 'A palace of pearl and coral where the sea king keeps court. The water here is full of fish worth bowing to.',
    tierWeights: [0, 0, 0, 0, 54, 32, 14], art: 'palace', music: 'palace', npcLoc: 'palace', water: true,
    requires: { level: 500, area: 'olymp', text: 'Reach level 500 and open Olymp Shore' },
    far: { name: 'Royal deep', tierWeights: [0, 0, 0, 0, 44, 36, 20] },
  },
  // ---------------- v4b ----------------
  {
    id: 'abyss', name: 'The Abyss', tagline: 'Dark water, submarine only',
    blurb: 'Below the Sea Palace the light runs out. Your lantern shows only a small circle; a Glow rod shows more, and some fish never show without one.',
    tierWeights: [0, 0, 0, 14, 36, 30, 20], art: 'abyss', music: 'abyss', npcLoc: 'palace', water: true, dark: true, deep: true,
    requires: { level: 520, area: 'palace', quests: ['s1', 's2', 's3'], text: "Reach level 520 and finish Captain Brine's three quests to get the submarine" },
    far: { name: 'Black water', tierWeights: [0, 0, 0, 8, 30, 34, 28] },
  },
  {
    id: 'depths', name: 'The Depths', tagline: 'The trench under the Abyss',
    blurb: 'The floor of the world. Vents glow, nothing is small, and the Kraken lives here. Every fish is huge.',
    tierWeights: [0, 0, 0, 0, 38, 34, 28], art: 'depths', music: 'depths', npcLoc: 'palace', water: true, dark: true, deep: true,
    requires: { level: 650, area: 'abyss', text: 'Reach level 650 and open the Abyss' },
    far: { name: 'The trench', tierWeights: [0, 0, 0, 0, 30, 36, 34] },
  },
  // ---------------- v4c ----------------
  {
    id: 'owl', name: "Owl's Land", tagline: 'Open at night, by elevator',
    blurb: "A quiet land above the clouds that only opens at night. The owls run the elevator and the enchant table. When the sun comes up, the elevator takes you home.",
    tierWeights: [0, 0, 0, 16, 38, 30, 16], art: 'owl', music: 'owl', npcLoc: 'owl', dark: false,
    requires: { level: 300, elevator: true, night: true, text: "Reach level 300. Owl's Land opens at night, by elevator" },
    far: { name: 'Moon pool', tierWeights: [0, 0, 0, 10, 34, 34, 22] },
  },
  // ---------------- Christmas: only while the event runs ----------------
  {
    id: 'spikes', name: 'Frozen Spikes', tagline: 'Christmas only: ice, snow and aurora',
    blurb: 'A frozen lake ringed with ice spikes, open only during the Christmas Event. It always snows, the water is full of rare things, and Santa sells rods and baits you cannot get anywhere else.',
    tierWeights: null, art: 'spikes', music: 'frost', eventOnly: true,
    requires: { event: true, text: 'Open only during the Christmas Event' },
    far: { name: 'Black ice', tierWeights: null },
    weightedFish: true, // each fish here has its own spawn weight (fish.js, `w`) instead of the tier table
    // always winter, with its own weather pattern: blocks of `blockMinutes` following `cycle`, the same for every player
    climate: { season: 'winter', blockMinutes: 5, cycle: ['snow', 'snow', 'fog'] },
    snowflakes: 230, // falling flakes drawn here (half in Battery Saver)
  },
  // ---------------- The NULL biome: opens by itself, shared by everyone, never for long ----------------
  // `biome: 'null'` is not `eventOnly`: that flag belongs to the Christmas Event and would close this place with it.
  {
    id: 'null', name: 'The NULL', tagline: 'Opens by itself. Never for long',
    blurb: 'A place that is not quite there. Only Legendary and Mythic fish live in it, a trader sells things you cannot get anywhere else, and the whole thing vanishes without warning. Fish caught here pay N$, and only while it is open.',
    tierWeights: null, art: 'null', music: 'abyss', biome: 'null',
    requires: { nullBiome: true, text: 'Open only while the NULL biome is up' },
    far: { name: 'Dead space', tierWeights: null },
    weightedFish: true, // each fish has its own spawn weight (fish.js, `w`)
  },
];

export const locationById = (id: string): Place => locations.find((l) => l.id === id) ?? locations[0];
