import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinalCredit, planRewards } from '../../shared/boss.js';
import { DEFAULTS } from '../../shared/config.js';

const c = (player, total) => ({ player, name: player.toUpperCase(), total });

test('final credit: a lone final blow is credited to that player', () => {
  assert.deepEqual(resolveFinalCredit([c('a', 500)]).map((w) => w.player), ['a']);
});

test('final credit: at the same moment, the player with more total damage wins', () => {
  assert.deepEqual(resolveFinalCredit([c('a', 400), c('b', 900)]).map((w) => w.player), ['b']);
  assert.deepEqual(resolveFinalCredit([c('b', 900), c('a', 400)]).map((w) => w.player), ['b'], 'order does not matter');
});

test('final credit: exactly equal damage names both', () => {
  assert.deepEqual(resolveFinalCredit([c('a', 700), c('b', 700)]).map((w) => w.player).sort(), ['a', 'b']);
});

test('final credit: with three players only the tied leaders are named', () => {
  assert.deepEqual(resolveFinalCredit([c('a', 700), c('b', 700), c('c', 100)]).map((w) => w.player).sort(), ['a', 'b']);
  assert.deepEqual(resolveFinalCredit([c('a', 1), c('b', 2), c('c', 3)]).map((w) => w.player), ['c']);
  assert.deepEqual(resolveFinalCredit([]), []);
});

const players = [{ player: 'a', name: 'A', damage: 1000 }, { player: 'b', name: 'B', damage: 400 }, { player: 'c', name: 'C', damage: 0 }];

test('rewards: everyone who joined gets money, scales and the Fighter title; people who did no damage get nothing', () => {
  const r = planRewards(players, [c('b', 400)], DEFAULTS);
  assert.deepEqual(Object.keys(r).sort(), ['a', 'b']);
  assert.equal(r.a.money, DEFAULTS.bossRewardMoney + 1000 * DEFAULTS.bossRewardMoneyPerDamage);
  assert.ok(r.a.titles.includes('Titan Fighter') && r.b.titles.includes('Titan Fighter'));
  assert.ok(r.a.scales >= DEFAULTS.bossRewardScales);
});

test('rewards: top damage gets Breaker, the final catch gets Slayer, other players are not left out', () => {
  const r = planRewards(players, [c('b', 400)], DEFAULTS);
  assert.ok(r.a.titles.includes('Titan Breaker') && !r.a.titles.includes('Titan Slayer'));
  assert.ok(r.b.titles.includes('Titan Slayer') && !r.b.titles.includes('Titan Breaker'));
  assert.equal(r.b.role, 'final catch');
  const tie = planRewards(players, [c('a', 1000), c('b', 400)], DEFAULTS);
  assert.ok(tie.a.titles.includes('Titan Slayer') && tie.b.titles.includes('Titan Slayer'), 'a tie rewards both names');
});

test('rewards: if the Titan escapes everyone still gets something, no titles and no winner', () => {
  const r = planRewards(players, [], DEFAULTS, { escaped: true });
  assert.deepEqual(Object.keys(r).sort(), ['a', 'b']);
  assert.deepEqual(r.a.titles, []);
  assert.equal(r.a.scales, 1);
  assert.equal(r.a.money, Math.round((DEFAULTS.bossRewardMoney + 10000) / 2));
});
