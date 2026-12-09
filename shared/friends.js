// Rules for invites and the Friendship Rod that both the Worker and the game read.
// A level is reported by the game, so the Worker never trusts it blindly: it must be believable for the time the server has actually seen the player online.
// (Real playtime is counted by the server from heartbeats, so a hidden tab or a closed game earns nothing.)
const CURVE = [[0, 3], [5, 30], [10, 50], [20, 90], [60, 160], [180, 300], [600, 550], [1500, 800], [3000, 1000]]; // [minutes played, highest believable level]; about 2x faster than the fastest simulated player

export function maxPlausibleLevel(minutes) {
  if (minutes <= CURVE[0][0]) return CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) {
    const [m1, l1] = CURVE[i];
    if (minutes <= m1) { const [m0, l0] = CURVE[i - 1]; return Math.round(l0 + ((minutes - m0) / (m1 - m0)) * (l1 - l0)); }
  }
  return CURVE[CURVE.length - 1][1];
}

export const DAY_MS = 86400000;
export const dayStart = (ms) => Math.floor(ms / DAY_MS) * DAY_MS; // daily limits reset at 00:00 UTC

// Which fish a friend gift may carry: not Exotic, not Secret, not a global fish. Mythic is allowed but limited (see friendMythicPerDay).
export const GIFT_MAX_TIER = 5;
export const MYTHIC_TIER = 5;
export const isGiftable = (f) => !!f && !f.secret && f.tier <= GIFT_MAX_TIER && f.zone !== 'global';
