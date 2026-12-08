import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReelParams, makeReelState, stepReel } from '../src/systems/reelSim.js';
import { fishById } from '../src/data/fish.js';
import { seeded } from './helpers.mjs';

const DT = 1 / 60;
const run = (s, p, seconds, hold = () => false) => { for (let i = 0; i < seconds * 60 && !s.result; i++) stepReel(s, p, hold(s), DT); return s; };
const bot = (s) => s.bar > s.fish - s.barV * 0.08;

test('holding lifts the bar and releasing drops it', () => {
  const p = makeReelParams(fishById.cod); const s = makeReelState(p, seeded(1));
  run(s, p, 0.6, () => true);
  assert.ok(s.bar < 0.5);
  const up = s.bar;
  run(s, p, 0.8, () => false);
  assert.ok(s.bar > up);
});

test('progress rises while the fish is inside the bar and drains outside', () => {
  const p = makeReelParams(fishById.cod); const s = makeReelState(p, seeded(1));
  s.grace = 0; s.fish = s.bar; s.fishV = 0; s.target = s.bar;
  const before = s.progress; stepReel(s, p, false, 0.1);
  assert.ok(s.progress > before);
  s.fish = 0.05; s.target = 0.05; s.bar = 0.9; s.barV = 0;
  const mid = s.progress; stepReel(s, p, false, 0.1);
  assert.ok(s.progress < mid);
});

test('haste makes the fish need less time in the bar', () => {
  const slow = makeReelParams(fishById.cod, { haste: 0 }), fast = makeReelParams(fishById.cod, { haste: 20 });
  assert.ok(Math.abs(fast.fill / slow.fill - 1 / 0.8) < 1e-9);
});

test('control makes the bar steadier (less bounce) and more responsive', () => {
  const lo = makeReelParams(fishById.cod, { control: 0 }), hi = makeReelParams(fishById.cod, { control: 40 });
  assert.ok(hi.rest < lo.rest && hi.lift > lo.lift && hi.drag > lo.drag);
});

test('rarer fish have a smaller bar and move faster', () => {
  const c = makeReelParams(fishById.cod), z = makeReelParams(fishById.zeusfish);
  assert.ok(z.barSize < c.barSize && z.fishSpeed > c.fishSpeed);
});

test('progress reaching zero ends the catch, reaching full wins it', () => {
  const p = makeReelParams(fishById.cod); const s = makeReelState(p, seeded(2));
  s.grace = 0; s.fish = 0.05; s.target = 0.05; s.bar = 0.9;
  run(s, p, 20, () => false);
  assert.equal(s.result, 'escaped');
  const s2 = makeReelState(p, seeded(2)); s2.grace = 0; s2.progress = 0.99; s2.fish = s2.bar; s2.target = s2.bar;
  run(s2, p, 2, () => false);
  assert.equal(s2.result, 'caught');
});

test('Mythic and Exotic fish teleport', () => {
  const p = makeReelParams(fishById.phantomray); const s = makeReelState(p, seeded(3));
  s.grace = 0;
  let jumps = 0, last = s.fish;
  for (let i = 0; i < 60 * 12 && !s.result; i++) { stepReel(s, p, bot(s), DT); if (Math.abs(s.fish - last) > 0.2) jumps += 1; last = s.fish; s.progress = 0.5; }
  assert.ok(jumps >= 2, `jumps ${jumps}`);
});

test('Zeus Fish lightning drops progress to 10 percent and the fish stays hooked', () => {
  const p = makeReelParams(fishById.zeusfish); const s = makeReelState(p, seeded(4));
  s.grace = 0; s.progress = 0.8;
  s.bolt = { y: s.bar, age: p.bolt.warn };
  stepReel(s, p, false, DT);
  assert.ok(Math.abs(s.progress - 0.1) < 0.02, `progress ${s.progress}`);
  assert.equal(s.result, null);
});

test('lightning that misses the bar does nothing', () => {
  const p = makeReelParams(fishById.zeusfish); const s = makeReelState(p, seeded(4));
  s.grace = 0; s.progress = 0.8; s.fish = s.bar; s.target = s.bar;
  s.bolt = { y: s.bar < 0.5 ? 0.95 : 0.05, age: p.bolt.warn };
  stepReel(s, p, false, DT);
  assert.ok(s.progress > 0.75);
});

test('Zeus Fork is immune to the lightning', () => {
  const p = makeReelParams(fishById.zeusfish, { immuneLightning: true }); const s = makeReelState(p, seeded(4));
  s.grace = 0; s.progress = 0.8; s.fish = s.bar; s.target = s.bar;
  s.bolt = { y: s.bar, age: p.bolt.warn };
  stepReel(s, p, false, DT);
  assert.ok(s.progress > 0.75);
  assert.ok(s.blocked > 0);
});

test('Cryo Koi freezes the white bar for a second', () => {
  const p = makeReelParams(fishById.cryokoi); const s = makeReelState(p, seeded(5));
  s.grace = 0; s.progress = 0.5; s.freeze.phase = 'on'; s.freeze.t = 0; s.bar = 0.4; s.barV = 0.5;
  stepReel(s, p, true, DT);
  const pinned = s.bar;
  for (let i = 0; i < 40; i++) { stepReel(s, p, i % 2 === 0, DT); s.progress = 0.5; assert.equal(s.bar, pinned); assert.equal(s.barV, 0); }
  run(s, p, 1.2, () => true);
  assert.notEqual(s.freeze.phase, 'on');
  assert.ok(s.bar < pinned, 'the bar moves again afterwards');
});

test('the freeze starts by itself after a warning', () => {
  const p = makeReelParams(fishById.cryokoi); const s = makeReelState(p, seeded(6));
  const seen = new Set();
  for (let i = 0; i < 60 * 30 && !s.result; i++) { stepReel(s, p, bot(s), DT); seen.add(s.freeze.phase); s.progress = 0.5; }
  assert.ok(seen.has('warn') && seen.has('on'));
});

test('Hex Eel flips the controls briefly', () => {
  const p = makeReelParams(fishById.hexeel); const s = makeReelState(p, seeded(7));
  s.grace = 0; s.progress = 0.5; s.bar = 0.5; s.barV = 0;
  s.flip.phase = 'on'; s.flip.t = 0;
  for (let i = 0; i < 20; i++) { stepReel(s, p, true, DT); s.progress = 0.5; }
  assert.ok(s.bar > 0.5, 'holding now drops the bar');
  const normal = makeReelState(p, seeded(7)); normal.grace = 0; normal.progress = 0.5;
  for (let i = 0; i < 20; i++) { stepReel(normal, p, true, DT); normal.progress = 0.5; }
  assert.ok(normal.bar < 0.5, 'holding lifts the bar normally');
  run(s, p, 2, () => false);
  assert.notEqual(s.flip.phase, 'on');
});

test('Frostbite Rod freezes the fish for 1 second at the start of the reel', () => {
  const p = makeReelParams(fishById.salmon, { deepFreeze: true }); const s = makeReelState(p, seeded(8));
  s.fish = 0.2; s.target = 0.8; s.retargetIn = 0;
  run(s, p, 0.7 + 0.9);
  assert.equal(s.fish, 0.2, 'still frozen');
  run(s, p, 0.5);
  assert.notEqual(s.fish, 0.2, 'moves after the freeze');
  const plain = makeReelParams(fishById.salmon); const s2 = makeReelState(plain, seeded(8));
  s2.fish = 0.2; s2.target = 0.8; s2.retargetIn = 0;
  run(s2, plain, 0.9);
  assert.notEqual(s2.fish, 0.2);
});

test('Shaky Wand makes the white bar wobble', () => {
  const calm = makeReelParams(fishById.cod); const wob = makeReelParams(fishById.cod, { wobble: true });
  const a = makeReelState(calm, seeded(9)), b = makeReelState(wob, seeded(9));
  let va = 0, vb = 0;
  for (let i = 0; i < 300; i++) { a.bar = b.bar = 0.5; a.barV = b.barV = 0; stepReel(a, calm, false, DT); stepReel(b, wob, false, DT); va += Math.abs(a.barV - 1.7 * DT); vb += Math.abs(b.barV - 1.7 * DT); a.progress = b.progress = 0.5; }
  assert.ok(vb > va * 1.5, `${vb} vs ${va}`);
  assert.equal(makeReelParams(fishById.cod, { wobble: true, intensity: 0 }).wobble, 0, 'the shake slider turns it down');
});

test('Coral Rod: the bar drifts down slower', () => {
  assert.ok(makeReelParams(fishById.cod, { slowDrift: true }).gravity < makeReelParams(fishById.cod).gravity);
});
