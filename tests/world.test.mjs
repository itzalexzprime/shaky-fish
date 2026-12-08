import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionsAt, weatherForBlock, setDebug, conditions, SEASONS, CONSTANTS as C } from '../src/systems/world.js';
import { balance } from '../src/data/balance.js';

const E = balance.world.epoch;

test('a season lasts exactly 5 hours 15 minutes and a year is 21 hours', () => {
  assert.equal(C.SEASON, 315 * 60 * 1000);
  assert.equal(C.YEAR, 21 * 60 * 60 * 1000);
  for (let k = 0; k < 12; k++) {
    assert.equal(conditionsAt(E + k * C.SEASON + 1000).season, SEASONS[k % 4], `block ${k}`);
    assert.equal(conditionsAt(E + (k + 1) * C.SEASON - 1000).season, SEASONS[k % 4], `end of block ${k}`);
  }
});

test('the season flips on the exact boundary', () => {
  assert.equal(conditionsAt(E + C.SEASON - 1).season, 'spring');
  assert.equal(conditionsAt(E + C.SEASON).season, 'summer');
  assert.equal(conditionsAt(E + 4 * C.SEASON).season, 'spring');
});

test('day and night each last 20 minutes', () => {
  const m = 60 * 1000;
  assert.equal(conditionsAt(E + 1 * m).night, false);
  assert.equal(conditionsAt(E + 19 * m + 59000).night, false);
  assert.equal(conditionsAt(E + 20 * m).night, true);
  assert.equal(conditionsAt(E + 39 * m + 59000).night, true);
  assert.equal(conditionsAt(E + 40 * m).night, false);
  assert.equal(conditionsAt(E + 61 * m).night, true);
});

test('time-left counters match the real boundaries', () => {
  const m = 60 * 1000;
  const c = conditionsAt(E + 5 * m);
  assert.equal(c.dayNightMsLeft, 15 * m);
  assert.equal(c.seasonMsLeft, C.SEASON - 5 * m);
  assert.ok(c.nextChangeMs <= 10 * m + C.WEATHER_BLOCK * 20);
});

test('weather is identical for the same moment and for the whole 15-minute block', () => {
  const t = E + 987 * 60 * 1000;
  assert.equal(conditionsAt(t).weather, conditionsAt(t).weather);
  const blockStart = E + Math.floor((t - E) / C.WEATHER_BLOCK) * C.WEATHER_BLOCK;
  assert.equal(conditionsAt(blockStart + 1).weather, conditionsAt(blockStart + C.WEATHER_BLOCK - 1).weather);
});

test('weather changes between blocks, and the countdown ends at a real change', () => {
  let checked = 0;
  for (let b = 0; b < 400; b++) {
    const c = conditionsAt(E + b * C.WEATHER_BLOCK + 1000);
    if (c.weatherMsLeft > (balance.world.weatherLookAheadBlocks + 1) * C.WEATHER_BLOCK) continue;
    const after = conditionsAt(E + b * C.WEATHER_BLOCK + 1000 + c.weatherMsLeft + 1000);
    assert.notEqual(after.weather, c.weather, `weather should differ after the countdown at block ${b}`);
    checked += 1;
  }
  assert.ok(checked > 100);
});

test('snow only happens in winter, and winter does have snow', () => {
  let winterSnow = 0;
  for (let b = 0; b < 6000; b++) {
    const w = weatherForBlock(b);
    const c = conditionsAt(E + b * C.WEATHER_BLOCK + 500);
    if (w === 'snow') {
      assert.equal(c.season, 'winter', `snow outside winter at block ${b}`);
      winterSnow += 1;
    }
  }
  assert.ok(winterSnow > 100);
});

test('every weather type shows up across a few years', () => {
  const seen = new Set();
  for (let b = 0; b < 252; b++) seen.add(weatherForBlock(b));
  for (const w of ['clear', 'rain', 'storm', 'fog', 'snow']) assert.ok(seen.has(w), w);
});

test('forced values and the debug time offset work', () => {
  const t = E + 100;
  const forced = conditionsAt(t, { season: 'winter', night: true, weather: 'snow' });
  assert.deepEqual([forced.season, forced.night, forced.weather], ['winter', true, 'snow']);
  assert.equal(conditionsAt(t, { season: 'summer', weather: 'snow' }).weather, 'clear', 'snow outside winter is not allowed');
  setDebug({ offsetMs: 0, force: {} });
  const base = conditions().ms;
  setDebug({ offsetMs: C.SEASON });
  assert.ok(conditions().ms - base >= C.SEASON);
  setDebug({ offsetMs: 0, force: {} });
});

test('an event slot exists for later but is empty', () => {
  assert.equal(conditionsAt(E).event, null);
});
