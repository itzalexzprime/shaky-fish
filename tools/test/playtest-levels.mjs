// Drives the game's real catch / sell / quest / shop code (no browser) for a stretch of levels.
//   node tools/test/playtest-levels.mjs [maxLevel]
const store0 = new Map();
globalThis.localStorage = { getItem: (k) => store0.get(k) ?? null, setItem: (k, v) => store0.set(k, String(v)), removeItem: (k) => store0.delete(k) };
const A = await import('../../src/systems/actions.js');
const { store } = await import('../../src/systems/store.js');
const R = await import('../../src/systems/roll.js');
const { conditions } = await import('../../src/systems/world.js');
const { rodContext } = await import('../../src/systems/rodEffects.js');
const { quests } = await import('../../src/data/quests.js');
const { rods } = await import('../../src/data/rods.js');
const { bus } = await import('../../src/systems/bus.js');

const goal = Number(process.argv[2] ?? 30);
store.reset();
const events = [];
bus.on('achievement', (l) => l.forEach((a) => events.push(`achievement ${a.id} +${a.xpGain}xp`)));
let catches = 0, firstXp = 0, repeatXp = 0; const levelAt = {};
const rodBuys = [];
const t0 = performance.now();
for (let i = 0; i < 20000 && store.get().level < goal; i++) {
  const s = store.get(), rod = A.currentRod(), c = conditions(), ctx = rodContext(rod, c, s.location);
  const f = R.pickFish({ luck: ctx.luck, location: s.location, zone: s.zone, conditions: c, rareBoost: ctx.rareBoost, exoticBoost: ctx.exoticBoost });
  const res = A.recordCatch(f, rod);
  catches++; if (res.firstCatch) firstXp += res.xpGain; else repeatXp += res.xpGain;
  A.sellAll();
  for (const q of quests) { const r = A.claimQuest(q.id); if (r.ok) events.push(`quest ${q.id} +${r.xpGain}xp (L${store.get().level})`); }
  const cand = rods.filter((r) => !r.unlock && !r.requires && r.price > 0 && A.rodAccess(r, store.get()).ok && r.luck > A.currentRod().luck).sort((a, b) => b.luck - a.luck)[0];
  if (cand && A.buyRod(cand.id).ok) rodBuys.push(`${cand.id}@L${store.get().level}/${catches}c`);
  for (const m of [5, 10, 15, 20, 25, 30, 50]) if (store.get().level >= m && levelAt[m] == null) levelAt[m] = catches;
}
const s = store.get();
console.log(JSON.stringify({ level: s.level, xp: s.xp, catches, levelAtCatchNumber: levelAt, xpFromFirstCatches: firstXp, xpFromRepeats: repeatXp, ownedRods: s.ownedRods, rodBuys, achievements: Object.keys(s.achievements).length, events: events.slice(0, 12), ms: Math.round(performance.now() - t0) }, null, 1));
// shop rule check: Mr. Fish needs the achievement even with level and money
store.set({ level: 900, money: 1e12 });
const mf = rods.find((r) => r.id === 'mrfish');
console.log('Mr. Fish locked without achievement:', A.rodAccess(mf, store.get()).kind, '|', A.rodAccess(mf, store.get()).reason);
store.set({ achievements: { ...store.get().achievements, quests: 1 } });
console.log('Mr. Fish after achievement:', A.rodAccess(mf, store.get()).kind);
