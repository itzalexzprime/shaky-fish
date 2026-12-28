// node --test tools/test/bugs-2026-12.test.mjs
// The bugs found in December 2026, one test each. No server needed. (Typing, sailing and two tabs are checked in a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
(await import('../../src/systems/nyclock.js')).forceBoost(false);

const { store } = await import('../../src/systems/store.js');
const A = await import('../../src/systems/actions.js');
const world = await import('../../src/systems/world.js');
const { atPlace, conditions } = world;
const { pickFish } = await import('../../src/systems/roll.js');
const { fishById } = await import('../../src/data/fish.js');
const { rodById } = await import('../../src/data/rods.js');
const nb = await import('../../src/systems/nullbiome.js');
const cloud = await import('../../src/online/cloud.js');
const { checkState } = await import('../../src/systems/integrity.js');

const reset = (patch = {}) => { store.reset(); store.set(patch); };
const DAY = { ms: 0, night: false, weather: 'clear', season: 'summer' };

test('bonus fish in the late places are fish that live there, not always Cod', () => {
  for (const location of ['rainbow', 'olymp', 'forge', 'palace', 'abyss', 'depths', 'owl']) {
    for (let i = 0; i < 40; i++) {
      const f = pickFish({ luck: 100, location, zone: 'near', conditions: { ...DAY, night: true }, maxTier: 1 });
      assert.ok(f.loc.includes(location), `${f.name} does not live in ${location}`);
      assert.ok(!f.secret && !f.global);
    }
  }
});

test('the weather outside does not reach the NULL', () => {
  assert.equal(atPlace({ ...DAY, weather: 'snow' }, 'null', {}).weather, 'clear');
  assert.equal(atPlace({ ...DAY, weather: 'rain' }, 'shore', {}).weather, 'rain');
});

test('Frozen Spikes goes by its own sky: a storm elsewhere does not stop the rowboat', () => {
  const realNow = Date.now;
  let t = realNow(), found = false;
  try {
    for (let i = 0; i < 40000 && !found; i++) { t += 15 * 60000; Date.now = () => t; found = conditions().weather === 'storm'; }
    assert.ok(found, 'found a storm');
    reset({ boats: ['rowboat'], boat: 'rowboat', location: 'shore', level: 1 });
    assert.equal(A.zoneChange('far').ok, false);
    assert.equal(A.zoneChange('far', { ...store.get(), location: 'spikes' }).ok, true);
  } finally { Date.now = realNow; }
});

test('the NULL closing by itself does not look like playing on this device', () => {
  const now = Date.now();
  reset({ location: 'shore' });
  nb.sync({ runId: 'n1', startTime: now - 60000, endTime: now + 3600000, active: true }, now);
  const fish = { uid: 1, fishId: 'glitchperch', kg: 50, size: null, mutations: [], price: fishById.glitchperch.price, nullFish: true };
  store.set({ bag: [fish], nextUid: 2 });
  cloud.rememberSync(1, cloud.markOfSave(store.exportSave().save));
  assert.equal(cloud.hasChanges(), false);
  nb.sync(null, now);
  assert.equal(store.get().bag.length, 0);
  assert.ok(store.get().nullCash > 0);
  assert.equal(cloud.hasChanges(), false, 'nobody played');
  store.set({ location: 'shore', zone: 'near' });
  assert.equal(cloud.hasChanges(), false, 'being walked home is not playing');
  store.set({ money: 5 });
  assert.equal(cloud.hasChanges(), true, 'real play still counts');
});

test('the Candy Cane Rod from the calendar passes the save check', () => {
  reset();
  A.applyGift({ kind: 'rod', rodId: 'candycanerod' });
  assert.deepEqual(checkState(store.get()), []);
  assert.ok(rodById('candycanerod').calendar);
});

