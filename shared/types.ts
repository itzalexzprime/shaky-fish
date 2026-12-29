// The shapes that the game and the server share. A type that only one file needs lives in that file.

export type Rng = () => number;
/** A lookup by id: `map[id]` may find nothing, and the compiler makes you handle that where it matters. */
export type Dict<T> = Record<string, T>;
export type Counts = Dict<number>;

// ---- fish ----
export type Size = 'tiny' | 'giant' | 'colossal';
export interface FishNeeds { seasons?: string[]; night?: boolean; weather?: string[]; event?: string }
export interface Fish {
  id: string; name: string; tier: number; price: number; kg: [number, number]; loc: string[]; desc: string;
  look?: Dict<unknown>; zone?: 'far' | 'global'; req?: FishNeeds; hidden?: boolean; secret?: boolean; perKg?: number; global?: boolean; v4c?: boolean; w?: number;
  reel?: { behavior: string; speedMul?: number };
}
export interface Mutation { id: string; name: string; kind: 'good' | 'bad'; mult?: number; div?: number; oneIn: number; order: number; onlyTiers?: number[]; onlyLocations?: string[]; needsBoost?: boolean }

/** What one catch is, without the player's own bookkeeping. This is what travels to the server. */
export interface Claim { fishId: string; kg: number; size: Size | null; mutations: string[]; rod?: string; price?: number }
export interface BagFish extends Claim { uid: number; price: number; delivery?: number; // the trade delivery it came with
  kind?: undefined; junkId?: undefined; sweet?: boolean; nullFish?: boolean; admin?: boolean }
export interface BagJunk { uid: number; kind: 'junk'; junkId: string; price: number; fishId?: undefined; nullFish?: undefined; admin?: undefined }
export type BagItem = BagFish | BagJunk;
export interface SentFish { uid: number; fishId: string; kg: number; delivery?: number } // a fish that left the bag for a trade

// ---- rods ----
export interface RodEffects {
  bonusFish?: boolean; slowDrift?: boolean; fastBites?: boolean; deepFreeze?: boolean; wobble?: boolean; revealHidden?: boolean; skipShake?: boolean; immuneLightning?: boolean; grip?: boolean;
  gust?: number; slowStart?: number; hugeBar?: number; sizeBoost?: number; fireworks?: boolean; instantBite?: boolean; sureMutation?: boolean; friendship?: boolean; nullSwap?: boolean;
  dayLuck?: number; nightLuck?: number; rainbowLuck?: number; snowLuck?: number; luckBonus?: number; locLuck?: Counts; seasonLuck?: Counts; snowSell?: number; seaKing?: number; exoticDeep?: number;
  mutBoost?: Counts; nightBoost?: Counts; nightMutAll?: number; mastered?: boolean; streak?: number;
}
export interface RodLook { shaft: number; tip: number }
export interface RodMode { name: string; luck?: number; lure?: number; control?: number; haste?: number; slots?: number; effects?: RodEffects }
export interface Rod {
  id: string; name: string; luck: number; lure: number; control: number; haste: number; slots: number; price: number; level: number; look: RodLook;
  passive: { id: string; name: string; text: string } | null; effects: RodEffects;
  unlock?: { types?: number; quest?: string; craft?: Counts; materials?: Counts; text: string }; requires?: { achievement: string; text: string };
  friendship?: { invitedLevel: number; inviterLevel: number }; shop?: string; nullPrice?: number; wishPrice?: number; calendar?: boolean; gift?: boolean; admin?: boolean;
  modes?: Dict<RodMode>; mode?: string; modeName?: string;
}

// ---- mastery ----
export interface Buff { kind: string; mul?: number; points?: number; k?: number; mutation?: string; boost?: number; passives?: string[] }
export interface MasteryQuest { type: string; n: number; tier?: number; progress: number; seen?: string[] }
export interface MasteryEntry { status: 'active' | 'mastered'; times: number; seed?: number; quests: MasteryQuest[]; buff?: Buff | null }

// ---- the world ----
export interface Conditions {
  ms: number; season: string; seasonMsLeft: number; night: boolean; nightness: number; dayNightMsLeft: number; weather: string; weatherMsLeft: number;
  event: { id: string; name: string; msLeft: number } | null; nextChangeMs: number;
}
/** A timed event run by the server, as the game last heard it: Christmas and the NULL biome. */
export interface EventRun { runId: string; startTime: number; endTime: number; active: boolean; offset: number; seen: number; [extra: string]: unknown }

// ---- people ----
export interface Friend { id: string; name: string; level?: number; mutual?: boolean }
export interface BannerChoice { scene: string; fish: string[]; photo: boolean }
export interface Profile {
  level: number; title: string | null; titles: string[]; rarest: Claim | null; shelf: Claim[]; nameColor?: string | null; frame?: string | null; character?: string; rod?: string; types?: number; banner?: BannerChoice;
}
export interface LinkedFriend { code: string; name: string; role: 'inviter' | 'invitee' }
export interface Friendship {
  invitedBy: { code: string; name: string; counted: boolean; level: number; minutes: number } | null;
  invitees: { code: string; name: string; counted: boolean; level: number; minutes: number }[]; counted: number; linked: LinkedFriend[]; friend: LinkedFriend | null; rules?: Counts;
}

// ---- rewards ----
export interface Reward { money?: number; bait?: Counts; title?: string; titles?: string[]; skin?: string; skins?: string[]; materials?: Counts; cosmetics?: string[] }
/** What the admin panel or a friend can send. The server builds it, so `kind` decides which of the other fields are there. */
export interface Gift { kind: string; amount?: number; rodId?: string; fishId?: string; kg?: number; size?: Size | null; mutations?: string[]; relicId?: string; count?: number; enchantId?: string; from?: string | null }

// ---- the save ----
export interface ShelfFish { fishId: string; kg: number; size: Size | null; mutations: string[]; price: number }
export interface BookEntry { caught: number; bestKg: number; mutations: string[] }
export interface Stats {
  caught: number; byLoc: Counts; byZone: Counts; sold: number; mutated: number; maxStack: number; agonoic: number; cosmic: number; giants: number; colossal: number; tiny: number; junk: number; treasure: number;
}
export interface Flags { modified: boolean; reasons: string[]; at: number | null }
export interface Ledger { earned: number; xp: number; trustedUid: number; slackCaught: number; baseRods: string[]; nullEarned: number }
export interface Legit { rods: string[]; uids: number[]; fish: number }
export interface Wish { rodId: string; enchants: string[] }
export interface PendingTrade { path: string; body: Dict<unknown>; items: BagFish[] }
export interface Save {
  version: number; money: number; xp: number; level: number; ownedRods: string[]; rod: string; location: string; zone: 'near' | 'far'; bag: BagItem[]; book: Dict<BookEntry>; nextUid: number;
  boats: string[]; boat: string | null; bait: Counts; activeBait: string | null; stats: Stats; visited: string[]; quests: Dict<{ claimed?: boolean }>; lore: string[]; junkBook: Counts;
  achievements: Counts; titles: string[]; title: string | null; skins: string[]; skin: string | null; shelf: ShelfFish[]; daily: { last: string | null; streak: number };
  spot: string | null; friends: Friend[]; materials: Counts; unlocked: string[]; relics: Counts; enchants: Dict<string>; elevator: { pass: boolean; tokens: number };
  online: { bestWeek: (Claim & { week: number; score: number; claim: Claim; sent?: boolean }) | null; rarest: ShelfFish | null; claimedBoss: number[]; claimedWeeks: number[]; titanFights: number };
  friendship: Friendship | null; ledger: Ledger; flags: Flags; legit: Legit; xmas: EventRun | null; hints: Dict<boolean>; advent: Dict<AdventRun>;
  cosmetics: { owned: string[]; trail: string | null; frame: string | null; nameColor: string | null; splash: string | null; character?: string; rod?: string; banner?: BannerChoice };
  mastery: { rods: Dict<MasteryEntry>; streak: { n: number; rod: string | null; best: number } }; nullCash: number; nullb: EventRun | null;
  newyear: { gift: boolean; wish: Wish | null; asked: boolean; pending: Wish | null }; wishEnchants: Dict<string[]>; rodModes: Dict<string>;
  friendsImported: boolean; trades: { out: Dict<PendingTrade>; got: number[]; sent: SentFish[] }; chestLevel: number;
}
/** Quest progress and opened doors of one Advent run (systems/advent.ts). */
export interface AdventRun { [key: string]: unknown }
