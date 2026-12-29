// Numbers the server and the game both need. Every value can be overridden on the server with a
// variable of the same name in wrangler.jsonc (for example HOOK_CHANCE) without touching code.
export const DEFAULTS = {
  // ---- global rare fish ----
  zeroBehavior: 'gone', // when a species hits 0: 'gone' (until a manual restock) or 'restock' (comes back on its own)
  restockAmount: 50, // used by manual restocks and by zeroBehavior 'restock'
  restockAfterHours: 24, // only for zeroBehavior 'restock'
  moveMinutes: 30, // how often every global fish moves to a new spot
  hookChance: 0.2, // chance that a cast in the right zone hooks the fish (decided by the server)
  minCatchMs: 4000, // fastest believable time from hook to landed fish
  hookExpireMs: 180000,
  castMinIntervalMs: 3000, // a normal cast cycle is never faster than this
  maxPerPlayerPerSpecies: 3, // a week, until the Saturday reset; stops one player from emptying the sea
  feedKeep: 200,
  agonoicPerDay: 3,
  agonoicMinIntervalMs: 60000,

  // ---- sea titan ----
  wakeCapacity: 777, // catches by everyone until the Titan wakes
  wakeMaxBatch: 40,
  wakeMinCatchMs: 2500,
  bossHp: 60000, // the most it can have
  bossHpPerPlayer: 6000, // times everyone active lately, and never less than this
  bossActiveMinutes: 10,
  bossDamagePerStrike: 100,
  bossMinStrikeMs: 3000, // one strike needs at least this long, so the server can spot fake bursts
  bossMaxStrikesPerHit: 3,
  bossDurationMinutes: 45,
  bossCooldownMinutes: 60,
  bossFinalWindowMs: 1500, // strikes within this long of the last blow (before or after) count as "at the same time"
  bossRewardMoney: 50000, // for joining
  bossRewardMoneyPerDamage: 10,
  bossRewardScales: 2,
  bossTopDamageScales: 3,
  bossSlayerScales: 5,

  // ---- tournament ----
  tournamentRewardTop: [{ money: 250000, bait: { golden: 3 } }, { money: 150000, bait: { golden: 2 } }, { money: 100000, bait: { golden: 1 } }],
  tournamentRewardEntry: { money: 5000, bait: { shiny: 2 } },
  tournamentMinSubmitMs: 3000, // one entry per player this often at most
  tournamentBoardSize: 25, // how many rows the leaderboard shows
  profilePutMinMs: 20000, // how often a player may update their public profile

  // ---- fair play ----
  flagStrikes: 3, // impossible claims a player may send in one window before they are flagged (one slip is never enough)
  flagStrikeWindowMs: 24 * 60 * 60 * 1000,
  tournamentMaxPerHour: 30, // an honest client sends an entry only when its best catch improves

  // ---- invites and the Friendship Rod ----
  inviteMinLevel: 25, // an invite counts only when the invited player reaches this level...
  inviteMinPlayMinutes: 60, // ...AND has this many minutes of real playtime (counted by the server from heartbeats)
  invitesPerPlayerPerDay: 10, // new players one player can bring in per day
  invitesPerIpPerDay: 3, // new invited players per day that may come from one internet address
  rejectSameIpInvites: 1, // 1: an invited player on the same address as their inviter is not counted (alt accounts); 0 turns the check off
  playCreditMaxMs: 150000, // one heartbeat is worth at most this much playtime (a heartbeat comes about every 2 minutes)
  friendGiftChance: 0.15, // chance per catch that the Power of Friendship sends a copy of the fish to the linked friend
  friendGiftsPerFriendPerDay: 20, // all gifts from one player to one friend per day (Mythic included)
  friendMythicPerDay: 1, // Mythic gifts one player may send per day, to anyone
  friendGiftMinIntervalMs: 6000, // a player cannot send gifts faster than this

  // ---- admin events (the panel) ----
  consolationAmount: 15000, // players who were NOT online during a show that Itz runs from the panel get this when they return (never for natural game events)
  consolationCooldownHours: 12, // one show = one thank-you: another panel event within this long does not pay again

  // ---- player pacing ----
  nameChangeCooldownMs: 10 * 60 * 1000,
  maxBodyBytes: 4096,
};

export type Config = typeof DEFAULTS;

const NUMBER_KEYS = new Set(Object.keys(DEFAULTS).filter((k) => typeof DEFAULTS[k as keyof Config] === 'number'));

// Reads overrides from the Worker's env. VAR_NAME style (HOOK_CHANCE) maps to hookChance.
export function readConfig(env: object = {}): Config {
  const out: Record<string, unknown> = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    const envName = key.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();
    const raw = (env as Record<string, unknown>)[envName];
    if (raw == null || raw === '') continue;
    if (NUMBER_KEYS.has(key)) {
      const n = Number(raw);
      if (Number.isFinite(n)) out[key] = n;
    } else if (key === 'zeroBehavior') {
      out[key] = raw === 'restock' ? 'restock' : 'gone';
    }
  }
  return out as Config;
}
