// node --test tools/test/lang.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => 'ru', setItem() {}, removeItem() {} };
const { tr, plural, setLang, known } = await import('../../src/systems/lang.ts');
const { ru } = await import('../../src/lang/ru.ts');
const { fish } = await import('../../src/data/fish.ts');
const { rods } = await import('../../src/data/rods.ts');
const { mutations } = await import('../../src/data/mutations.ts');
const { displayName } = await import('../../src/systems/roll.ts');
const { found } = await import('../../tools/lang/extract.mjs');
const { KNOWN_TITLES } = await import('../../shared/titles.ts');

test('Russian plurals', () => {
  assert.deepEqual([0, 1, 2, 5, 11, 12, 14, 21, 22, 25, 101, 111, 1.5].map((n) => plural(n, 'рыба', 'рыбы', 'рыб')), ['рыб', 'рыба', 'рыбы', 'рыб', 'рыб', 'рыб', 'рыб', 'рыба', 'рыбы', 'рыб', 'рыба', 'рыб', 'рыбы']);
  assert.equal(tr('Catch 21 mutated fish'), 'Поймай 21 рыбу с мутацией');
  assert.equal(tr('Feeding frenzy: 2 casts left'), 'Рыбье безумие: ещё 2 заброса');
});
test('every fish, rod and mutation has a Russian name', () => {
  for (const x of [...fish, ...rods]) assert.match(tr(x.name), /[а-яё]/i, x.name);
  for (const f of fish) if (f.desc) assert.match(tr(f.desc), /[а-яё]/i, f.id);
  assert.equal(new Set(fish.map((f) => tr(f.name))).size, fish.length, 'no two fish share a name');
  for (const m of mutations) assert.ok(tr(displayName(fish[1], [m.id])) !== displayName(fish[1], [m.id]), m.id);
});
test('mutations agree with the fish', () => {
  assert.equal(tr('Golden Perch'), 'Золотой окунь');
  assert.equal(tr('Golden Cod'), 'Золотая треска');
  assert.equal(tr('Golden Shaky Orca'), 'Золотая трясучая косатка');
  assert.equal(tr('Golden Trout'), 'Золотая форель');
  assert.equal(tr('Greedy Seaweed'), 'Greedy Seaweed');
});
test('names people type are left alone, numbers get Russian spacing', () => {
  assert.equal(tr('Playing as Cod'), 'Ты играешь как Cod');
  assert.equal(tr('Sell all for 1,234,567 D'), 'Продать всё за 1\u00a0234\u00a0567 D');
  assert.equal(tr('Level 5 · 300 D'), 'Уровень 5 · 300 D');
  assert.equal(tr('3 Worm, 2 Shiny Lure'), 'Червяк x3, Блестящая блесна x2');
});
test('every placeholder in a translation exists in its English text', () => {
  for (const [k, v] of Object.entries(ru)) {
    const n = (k.match(/\{=?\}/g) ?? []).length;
    for (const [, i] of v.matchAll(/\{(\d)/g)) assert.ok(Number(i) < n, `${k} -> ${v}`);
    assert.ok(!/\{\}|\{=/.test(v), v);
  }
});
test('nothing a player reads is missing from the Russian file', () => {
  const inside = /^(src\/(art|scenes\/Boot|ui\/dom|ui\/username|online\/referral|systems\/integrity)|shared\/(banner|link|names|titles|advent|boss|christmas))/;
  const missing = [...found].filter(([t, f]) => !inside.test(f) && !KNOWN_TITLES.has(t) && !['Reel', 'Shake', 'Titan', 'Shaky Fish', '{} mutation {}', '{} D · {} Titan Scales{}', '{} and {}'].includes(t) && !known(t.replaceAll('{}', '7')));
  assert.deepEqual(missing, []);
});
test('English stays exactly as written', () => { setLang('en'); assert.equal(tr('Sell all for 1,234 D'), 'Sell all for 1,234 D'); });
