// node --test tools/test/nullbiome.test.mjs
// The NULL biome rules that the game and the server share. Pure: no server needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NULLB, rollNullStart, rollNullMinutes, nullValue, closingSoon, cleanNullMinutes } from '../../shared/null.js';

const MIN = 60000;

test('the numbers match the brief', () => {
  assert.equal(NULLB.chancePerMinute, 1 / 10000);
  assert.equal(NULLB.minMinutes, 40);
  assert.equal(NULLB.maxMinutes, 90);
  assert.equal(NULLB.warnMs, 5 * MIN);
  assert.equal(NULLB.location, 'null');
});

test('rollNullStart: nothing happens when the dice never hit', () => {
  assert.equal(rollNullStart({ from: 0, to: 600 * MIN, rng: () => 0.5 }), null);
});

test('rollNullStart: a hit starts at that minute and the first minute rolled is the one after `from`', () => {
  const calls = [];
  const rng = () => { calls.push(1); return calls.length === 3 ? 0 : 0.99; }; // third minute hits
  assert.equal(rollNullStart({ from: 10 * MIN, to: 20 * MIN, rng }), 13 * MIN);
});

test('rollNullStart: partial minutes are not rolled and catch-up is capped at one day', () => {
  assert.equal(rollNullStart({ from: 0, to: MIN - 1, rng: () => 0 }), null);
  let n = 0;
  rollNullStart({ from: 0, to: 10 * 24 * 60 * MIN, rng: () => { n += 1; return 0.99; } });
  assert.equal(n, NULLB.maxCatchUpMinutes);
});

test('rollNullStart: the chance per minute really is 1 in 10,000', () => {
  let hits = 0;
  const trials = 400000;
  for (let i = 0; i < trials; i++) if (rollNullStart({ from: 0, to: MIN, rng: Math.random }) !== null) hits += 1;
  assert.ok(hits > 15 && hits < 70, `expected about 40 hits, got ${hits}`);
});

test('the length is between 40 and 90 minutes whole minutes', () => {
  assert.equal(rollNullMinutes(() => 0), 40);
  assert.equal(rollNullMinutes(() => 0.999999), 90);
  for (let i = 0; i < 500; i++) {
    const m = rollNullMinutes();
    assert.ok(Number.isInteger(m) && m >= 40 && m <= 90);
  }
});

test('an admin length is a whole number of minutes inside the limits (1 to 180)', () => {
  assert.equal(cleanNullMinutes(60), 60);
  assert.equal(cleanNullMinutes(undefined), null);
  assert.equal(cleanNullMinutes(0), null);
  assert.equal(cleanNullMinutes(181), null);
  assert.equal(cleanNullMinutes(2.5), null);
});

test('nullValue: 1 N$ per 1,000 D of price, at least 1', () => {
  assert.equal(nullValue({ price: 45000 }), 45);
  assert.equal(nullValue({ price: 250000 }), 250);
  assert.equal(nullValue({ price: 400 }), 1);
  assert.equal(nullValue({ price: 45000 * 20 }), 900);
});

test('closingSoon: only inside the last five minutes of a live run', () => {
  const run = { endTime: 100 * MIN, active: true };
  assert.equal(closingSoon(run, 94 * MIN), false);
  assert.equal(closingSoon(run, 95 * MIN), true);
  assert.equal(closingSoon(run, 100 * MIN), false); // already over
  assert.equal(closingSoon(null, 0), false);
  assert.equal(closingSoon({ ...run, active: false }, 96 * MIN), false);
});
