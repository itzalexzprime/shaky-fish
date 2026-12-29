// node --test tools/test/phones.test.mjs
// Things that only go wrong on phones, checked without one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.ts$/.test(e.name) ? [`${d}/${e.name}`] : []));
const files = ['src', 'shared'].flatMap(walk);

test('no pattern that Safari before 16.4 cannot read: one is enough for a blank page', () => {
  assert.deepEqual(files.filter((f) => /\(\?<[!=]/.test(fs.readFileSync(f, 'utf8'))), []);
});

test('nothing newer than the oldest phone the build is made for', () => {
  const tooNew = /AbortSignal\.(timeout|any)\(|\.toSorted\(|\.toReversed\(|\.findLast\(|\.with\(|Object\.groupBy|structuredClone\(|Promise\.withResolvers/;
  assert.deepEqual(files.filter((f) => tooNew.test(fs.readFileSync(f, 'utf8'))), []);
});

// The browser, as far as cards and music need it.
class El extends EventTarget {
  constructor(src = '') { super(); this.src = src; this.paused = true; El.all.push(this); }
  play() { if (!El.allowed.has(this)) { if (!El.inTap) return Promise.reject(new Error('NotAllowedError')); El.allowed.add(this); } this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
}
El.all = []; El.allowed = new Set(); El.inTap = false;
const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = () => ({ connect() {}, disconnect() {}, gain: param() });

test('cards that open by themselves wait until the line is out of the water', async () => {
  globalThis.document = { hidden: false, querySelector: () => null };
  const { bus } = await import('../../src/systems/bus.ts');
  const { whenFree } = await import('../../src/ui/queue.ts');
  const shown = [];
  bus.emit('state', 'waiting');
  const done = whenFree(() => shown.push('gift'));
  await new Promise((r) => setTimeout(r, 700));
  assert.deepEqual(shown, []);
  for (const s of ['bite', 'minigame', 'result']) bus.emit('state', s);
  bus.emit('state', 'idle');
  await done;
  assert.deepEqual(shown, ['gift']);
});

test('music: a phone that refuses sound outside a tap still plays, and keeps playing when the mood changes', async () => {
  globalThis.Audio = El;
  const src = fs.readFileSync('src/systems/music.ts', 'utf8').replace(/import\.meta\.glob<string>\([^;]*\);/, 'new Proxy({}, { get: (_, k) => String(k) });');
  const { stripTypeScriptTypes } = await import('node:module');
  const m = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(src))}`);
  const ctx = { currentTime: 0, createGain: node, createMediaElementSource: node };
  // the first try comes too early in the tap, as it did before
  m.connectMusic(ctx, node()); m.playMood('day');
  await new Promise((r) => setTimeout(r));
  assert.equal(m.nowPlaying().paused, true);
  El.inTap = true; for (const e of El.all) await e.play(); m.nudgeMusic(); El.inTap = false;
  assert.equal(m.nowPlaying().paused, false);
  m.playMood('night'); // hours later, without any tap
  await new Promise((r) => setTimeout(r));
  assert.deepEqual([m.nowPlaying().mood, m.nowPlaying().paused, El.all.length], ['night', false, 2]);
});

test('letters over the game picture sit on whole screen pixels when a close size exists, and never change much', async () => {
  const { snapFont } = await import('../../src/art/screenText.ts');
  for (const dpr of [1, 2, 2.6, 3]) for (let css = 9; css < 70; css += 0.7) {
    const got = snapFont(css, dpr);
    assert.ok(got / css <= 1.061 && got / css >= 0.879, `${css} at ${dpr} became ${got}`);
  }
  assert.equal(snapFont(18.4, 3) * 3 % 9, 0);
  assert.equal(snapFont(12, 1), 12, 'no close size: left alone');
});
