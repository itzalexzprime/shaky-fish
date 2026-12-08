import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { api, BASE, registered, reset, setTime, sleep, Player } from './helpers.mjs';

const dev = (path, body) => api(BASE, 'POST', `/api/dev/${path}`, { body });
const state = async () => (await api(BASE, 'GET', '/api/state')).data;
const boss = async () => (await api(BASE, 'GET', '/api/boss')).data;
const strike = (p, n = 1) => p.call('POST', '/api/boss/hit', { n });
const feedTexts = async () => (await api(BASE, 'GET', '/api/feed?limit=10')).data.feed.map((f) => f.text);
const wake = (p, n) => p.call('POST', '/api/wake', { n });

// Starts a fresh fight by filling the wake meter (the test servers have a capacity of 60 and 1000 health).
async function startFight() {
  await reset();
  const r = await dev('wake', { value: 60 });
  assert.equal(r.status, 200);
  const b = await boss();
  assert.equal(b.status, 'active');
  return b;
}

// Gives a player this much damage, one strike at a time (strikes need a little time between them).
async function dealDamage(p, strikes) {
  for (let i = 0; i < strikes; i++) { const r = await strike(p); assert.equal(r.status, 200, JSON.stringify(r.data)); await sleep(230); }
}

describe('the wake meter is shared by everyone', () => {
  before(async () => { await reset(); });

  it('starts empty with the configured capacity', async () => {
    const s = await state();
    assert.deepEqual([s.wake.value, s.wake.capacity], [0, 60]);
    assert.equal(s.boss.status, 'idle');
  });

  it('adds up catches reported by different players', async () => {
    const a = await registered('Wake A'); const b = await registered('Wake B');
    assert.equal((await wake(a, 5)).status, 200);
    assert.equal((await wake(b, 5)).status, 200);
    await sleep(1100);
    assert.equal((await wake(a, 10)).status, 200);
    assert.equal((await wake(b, 10)).status, 200);
    assert.equal((await state()).wake.value, 30);
  });

  it('rejects impossible batches: far more catches than time allows, bad counts, strangers', async () => {
    const a = await registered('Wake Cheater');
    assert.equal((await wake(a, 5)).status, 200);
    const flood = await wake(a, 40);
    assert.equal(flood.status, 429); assert.equal(flood.data.error, 'too_fast');
    for (const n of [0, 41, 1.5, '5', null, -3]) assert.equal((await wake(a, n)).status, 400, String(n));
    assert.equal((await wake(new Player('Nobody'), 1)).status, 401);
    assert.equal((await state()).wake.value, 35, 'only the believable batch counted');
  });

  it('wakes the Titan when the meter fills, announces it, and stops counting during the fight', async () => {
    await reset();
    const a = await registered('Waker');
    await dev('wake', { value: 59 });
    assert.equal((await wake(a, 1)).status, 200);
    const b = await boss();
    assert.equal(b.status, 'active'); assert.equal(b.hp, 1000); assert.equal(b.maxHp, 1000); assert.equal(b.cycle, 1);
    assert.equal((await feedTexts())[0], 'The Sea Titan has awoken! Join the fight.');
    await sleep(300);
    const during = await wake(a, 1);
    assert.equal(during.data.ignored, true);
    assert.equal((await state()).wake.value, 60);
  });
});

describe('fighting the Sea Titan', () => {
  before(async () => { await startFight(); });

  it('only accepts strikes while the Titan is awake', async () => {
    await reset();
    const a = await registered('Early Bird');
    const r = await strike(a);
    assert.equal(r.status, 409); assert.equal(r.data.error, 'not_active');
    await startFight();
  });

  it('applies server-set damage per strike and tracks each player', async () => {
    const a = await registered('Striker A'); const b = await registered('Striker B');
    const r1 = await a.call('POST', '/api/boss/hit', { n: 1, damage: 999999, hp: 0 });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.hp, 900, 'the client cannot choose the damage');
    assert.equal(r1.data.myDamage, 100);
    await sleep(250); assert.equal((await strike(b)).status, 200);
    await sleep(250); assert.equal((await strike(a)).status, 200);
    const pub = await boss();
    assert.equal(pub.hp, 700); assert.equal(pub.joined, 2);
    assert.deepEqual(pub.top.map((t) => [t.name, t.damage]), [['Striker A', 200], ['Striker B', 100]]);
  });

  it('rejects strikes that come faster than a strike can be made, and bad requests', async () => {
    const c = await registered('Speedy');
    assert.equal((await strike(c)).status, 200);
    const fast = await strike(c);
    assert.equal(fast.status, 429); assert.equal(fast.data.error, 'too_fast');
    await sleep(1500);
    const burst = await strike(c, 3);
    assert.equal(burst.status, 200, 'saved-up time allows a short burst');
    const flood = await strike(c, 3);
    assert.equal(flood.status, 429);
    for (const n of [0, 4, 2.5, '1', null]) assert.equal((await strike(c, n)).status, 400, String(n));
    assert.equal((await strike(new Player('Stranger'))).status, 401);
  });

  it('keeps each fight separate and counts every player only once on the board', async () => {
    const pub = await boss();
    assert.equal(pub.cycle, 1);
    assert.ok(new Set(pub.top.map((t) => t.name)).size === pub.top.length);
  });
});

describe('who is named for the final catch', () => {
  it('names the player with more total damage when two land the final blows at the same moment', async () => {
    await startFight();
    const a = await registered('Heavy Hitter'); const b = await registered('Light Hitter'); const c = await registered('Bystander');
    await dealDamage(a, 3); await dealDamage(b, 1); await dealDamage(c, 2);
    await dev('boss-hp', { hp: 100 });
    const [ra, rb] = await Promise.all([strike(a), strike(b)]);
    assert.equal(ra.status, 200); assert.equal(rb.status, 200);
    await sleep(1700);
    const final = await boss();
    assert.equal(final.status, 'defeated');
    assert.deepEqual(final.winners.map((w) => w.name), ['Heavy Hitter']);
    assert.equal((await feedTexts())[0], 'The Sea Titan was defeated! Final catch by Heavy Hitter.');
    // the bystander never landed the final catch but is still rewarded
    const me = (await c.call('GET', '/api/me')).data;
    assert.ok(me.boss.reward, 'bystander has a reward');
    assert.ok(me.boss.reward.titles.includes('Titan Fighter'));
    assert.ok(!me.boss.reward.titles.includes('Titan Slayer'));
  });

  it('names BOTH players when their total damage is exactly equal', async () => {
    await startFight();
    const a = await registered('Twin One'); const b = await registered('Twin Two');
    await dealDamage(a, 3); await dealDamage(b, 3);
    await dev('boss-hp', { hp: 200 });
    const [ra, rb] = await Promise.all([strike(a), strike(b)]);
    assert.equal(ra.status, 200); assert.equal(rb.status, 200);
    await sleep(1700);
    const final = await boss();
    assert.equal(final.status, 'defeated');
    assert.deepEqual(final.winners.map((w) => w.name).sort(), ['Twin One', 'Twin Two']);
    const text = (await feedTexts())[0];
    assert.match(text, /^The Sea Titan was defeated! Final catch by (Twin One and Twin Two|Twin Two and Twin One)\.$/);
    for (const p of [a, b]) assert.ok((await p.call('GET', '/api/me')).data.boss.reward.titles.includes('Titan Slayer'));
  });

  it('credits only the last blow when the other player is too late, even if they dealt more damage overall', async () => {
    await startFight();
    const big = await registered('Big Total'); const closer = await registered('Closer');
    await dealDamage(big, 4); await dealDamage(closer, 1);
    await sleep(1500); // everyone's earlier strikes are now outside the final window
    await dev('boss-hp', { hp: 100 });
    assert.equal((await strike(closer)).status, 200);
    await sleep(1700); // the final-blow window has closed
    const late = await strike(big);
    assert.equal(late.status, 409); assert.equal(late.data.error, 'not_active');
    const final = await boss();
    assert.deepEqual(final.winners.map((w) => w.name), ['Closer']);
    const reward = (await big.call('GET', '/api/me')).data.boss.reward;
    assert.ok(reward.titles.includes('Titan Breaker') && reward.titles.includes('Titan Fighter'), 'top damage is rewarded too');
  });

  it('saves the killing blow: health hits 0, the fight settles, and health always equals max minus total damage', async () => {
    await startFight();
    const a = await registered('Kill Saver');
    await dealDamage(a, 2);
    await dev('boss-hp', { hp: 300 }); // the server counts 200 so far; 300 left would make 500 total
    const before = await boss();
    assert.equal(before.hp, 300);
    await dealDamage(a, 3); // 200, 100, then 0: the third is the killing blow
    const after = await boss();
    assert.equal(after.hp, 0, 'the lethal strike must be saved');
    assert.ok(['settling', 'defeated'].includes(after.status), 'status ' + after.status);
    await sleep(1700);
    assert.equal((await boss()).status, 'defeated');
  });

  it('also counts a strike that landed just BEFORE the last blow, because that is "at the same time" too', async () => {
    await startFight();
    const a = await registered('Slightly Early'); const b = await registered('Lands It');
    await dealDamage(a, 4); await dealDamage(b, 1);
    await sleep(1500);
    await dev('boss-hp', { hp: 200 });
    assert.equal((await strike(a)).status, 200); // does not kill, but is part of the lethal moment
    await sleep(300);
    assert.equal((await strike(b)).status, 200); // the killing blow
    await sleep(1700);
    const final = await boss();
    assert.deepEqual(final.winners.map((w) => w.name), ['Slightly Early'], 'more total damage wins when both struck within the window');
  });

  it('does NOT count a strike that landed well before the last blow', async () => {
    await startFight();
    const a = await registered('Long Ago'); const b = await registered('Final Blow Only');
    await dealDamage(a, 4); await dealDamage(b, 1);
    await sleep(1800);
    await dev('boss-hp', { hp: 100 });
    assert.equal((await strike(b)).status, 200);
    await sleep(1700);
    assert.deepEqual((await boss()).winners.map((w) => w.name), ['Final Blow Only']);
  });

  it('counts a strike that lands during the window as a final blow, but not one after it', async () => {
    await startFight();
    const a = await registered('First Blow'); const b = await registered('Just In Time'); const c = await registered('Too Slow');
    await dealDamage(a, 2); await dealDamage(b, 3); await dealDamage(c, 1);
    await dev('boss-hp', { hp: 100 });
    assert.equal((await strike(a)).status, 200);
    await sleep(400);
    assert.equal((await strike(b)).status, 200, 'inside the 1.2 s window');
    await sleep(1300);
    assert.equal((await strike(c)).status, 409, 'after the window');
    const final = await boss();
    assert.deepEqual(final.winners.map((w) => w.name), ['Just In Time'], 'B had more total damage than A');
  });
});

describe('rewards', () => {
  let fighterA, fighterB, cycle;
  before(async () => {
    await startFight();
    fighterA = await registered('Reward A'); fighterB = await registered('Reward B');
    await dealDamage(fighterA, 3); await dealDamage(fighterB, 1);
    await sleep(1500); // A's strikes fall outside the final window, so only B lands the last blow
    await dev('boss-hp', { hp: 100 });
    await strike(fighterB);
    await sleep(1700);
    cycle = (await boss()).cycle;
  });

  it('lists a reward for everyone who joined: money, Titan Scales and titles', async () => {
    const a = (await fighterA.call('GET', '/api/me')).data.boss.reward;
    assert.equal(a.cycle, cycle);
    assert.equal(a.money, 50000 + 300 * 10);
    assert.ok(a.scales >= 2);
    assert.deepEqual([...a.titles].sort(), ['Titan Breaker', 'Titan Fighter']);
    const b = (await fighterB.call('GET', '/api/me')).data.boss.reward;
    assert.deepEqual([...b.titles].sort(), ['Titan Fighter', 'Titan Slayer']);
  });

  it('can be claimed once, only by the player it belongs to, and not by someone who never joined', async () => {
    const ok = await fighterA.call('POST', '/api/boss/claim', { cycle });
    assert.equal(ok.status, 200); assert.equal(ok.data.ok, true);
    const again = await fighterA.call('POST', '/api/boss/claim', { cycle });
    assert.equal(again.status, 409); assert.equal(again.data.error, 'claimed');
    const outsider = await registered('Outsider');
    assert.equal((await outsider.call('POST', '/api/boss/claim', { cycle })).data.error, 'no_reward');
    assert.equal((await fighterA.call('POST', '/api/boss/claim', { cycle: 999 })).data.error, 'no_reward');
    for (const bad of [0, -1, 'x', 1.5, null]) assert.equal((await fighterA.call('POST', '/api/boss/claim', { cycle: bad })).status, 400);
    assert.equal((await fighterA.call('GET', '/api/me')).data.boss.reward, null, 'a claimed reward is no longer pending');
    assert.ok((await fighterB.call('GET', '/api/me')).data.boss.reward, 'the other player still has theirs');
  });

  it('starts a new fight with a new cycle and fresh damage after the meter fills again', async () => {
    await dev('wake', { value: 60 });
    const b = await boss();
    assert.equal(b.status, 'active'); assert.equal(b.cycle, cycle + 1); assert.equal(b.hp, 1000); assert.deepEqual(b.top, []);
    assert.equal((await fighterA.call('GET', '/api/me')).data.boss.myDamage, 0);
  });
});

describe('the Titan sinks back if nobody finishes it', () => {
  it('escapes when time runs out; joiners still get a smaller reward and nobody is named', async () => {
    await startFight();
    const a = await registered('Brave One');
    await dealDamage(a, 2);
    await setTime(61 * 60 * 1000);
    const b = await boss();
    assert.equal(b.status, 'escaped'); assert.deepEqual(b.winners, []);
    assert.equal((await feedTexts())[0], 'The Sea Titan sank back into the deep.');
    const reward = (await a.call('GET', '/api/me')).data.boss.reward;
    assert.deepEqual(reward.titles, []); assert.equal(reward.scales, 1); assert.equal(reward.money, Math.round((50000 + 200 * 10) / 2));
    await setTime(0);
    assert.equal((await strike(a)).data.error, 'not_active');
  });
});
