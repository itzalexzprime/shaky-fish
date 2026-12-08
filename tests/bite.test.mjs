import test from 'node:test';
import assert from 'node:assert/strict';
import { biteWait, CAST_OVERHEAD_SECONDS } from '../src/systems/bite.js';
import { rods } from '../src/data/rods.js';
import { baits } from '../src/data/bait.js';
import { seeded } from './helpers.mjs';

// Press Cast to first minigame = the throw + the bite wait + the "!" pause.
const total = (rod, bait, rng) => CAST_OVERHEAD_SECONDS + biteWait(rod, bait, rng);

test('a cast reaches the minigame in about 4 to 7 seconds for every rod, with or without bait', () => {
  const rng = seeded(3);
  for (const rod of rods) for (const bait of [null, ...baits]) {
    let lo = Infinity, hi = 0;
    for (let i = 0; i < 4000; i++) { const t = total(rod, bait, rng); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    assert.ok(lo >= 3.99, `${rod.id}/${bait?.id} fastest ${lo.toFixed(2)}`);
    assert.ok(hi <= 7.1, `${rod.id}/${bait?.id} slowest ${hi.toFixed(2)}`);
  }
});

test('the first rod averages about 5.5 seconds and better rods are faster, never instant', () => {
  const rng = seeded(8);
  const avg = (rod) => { let s = 0; for (let i = 0; i < 20000; i++) s += total(rod, null, rng); return s / 20000; };
  const rusty = avg(rods[0]), reef = avg(rods.find((r) => r.id === 'reef')), ghost = avg(rods.find((r) => r.id === 'ghostline'));
  assert.ok(rusty > 5 && rusty < 6.2, `rusty ${rusty}`);
  assert.ok(reef < rusty && ghost < rusty);
  assert.ok(ghost >= 4, `ghostline ${ghost}`);
});
