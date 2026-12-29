// node --test tools/test/banner-server.test.mjs
// Photo banners and the new profile parts against the real Worker code (a local Worker with ALLOW_TEST_HOOKS=true).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomKey, publicIdFromKey, formatCode } from '../../shared/names.ts';
import { BANNER, BANNER_CHARS, BANNER_PALETTE, BANNER_SCENES } from '../../shared/banner.ts';
import { validateProfile } from '../../shared/validate.ts';
import { readVerdict, toPng, checkBanner } from '../../server/src/banner-check.ts';
import { KNOWN_TITLES } from '../../shared/titles.ts';
import { titleName } from '../../shared/title-names.ts';

const BASE = process.env.SERVER_URL ?? 'http://127.0.0.1:8788';
const up = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
if (!up) { console.log(`Skipping: no Worker at ${BASE}`); process.exit(0); }
const ADMIN = fs.readFileSync(new URL('../../server/.dev.vars', import.meta.url), 'utf8').match(/ADMIN_KEY\s*=\s*"?([^"\r\n]+)/)[1];
let ip = 10, n = 0;
async function call(method, path, p, body) {
  const res = await fetch(BASE + path, { method, headers: { ...(p === 'admin' ? { 'x-admin-key': ADMIN } : p ? { 'x-player-key': p.key, 'cf-connecting-ip': p.ip } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
async function player(name = `Pic${Date.now().toString(36).slice(-3)}${++n}`) {
  const key = randomKey(), id = await publicIdFromKey(key), p = { key, id, name, ip: `203.0.113.${++ip}`, code: formatCode(id) };
  assert.equal((await call('POST', '/api/register', p, { name })).status, 200);
  assert.equal((await call('POST', '/api/profile', p, { profile: { level: 5, titles: [], shelf: [], banner: { scene: 'ice', fish: ['cod'], photo: true } } })).status, 200);
  return p;
}
const pic = (c = 'A') => c.repeat(BANNER.w * BANNER.h);
const send = (p, pixels = pic()) => call('POST', '/api/banner', p, { pixels });
const seen = async (p) => (await call('GET', `/api/profile?code=${p.code}`)).data.photo;
const listed = async (p) => (await call('GET', '/api/admin/banners', 'admin')).data.banners.find((b) => b.code === p.code);
const decide = async (p, ok, kind = 'new', ts) => call('POST', '/api/admin/banners', 'admin', { code: p.code, kind, ok, ts: ts ?? (await listed(p))?.ts });
const verdict = (v) => call('POST', '/api/dev/banner-check', null, { verdict: v });

test('setup', async () => { assert.equal((await call('POST', '/api/dev/reset', null, {})).status, 200); });

test('only the uploader sees a new picture until the owner says yes', async () => {
  await verdict('safe');
  const p = await player();
  assert.equal((await send(p)).status, 200);
  assert.equal(await seen(p), null);
  assert.equal((await call('GET', '/api/banner', p)).data.wait, pic());
  const list = (await call('GET', '/api/admin/banners', 'admin')).data;
  assert.deepEqual([list.waiting, list.banners[0].name, list.banners[0].checked, list.banners[0].kind], [1, p.name, true, 'new']);
  assert.equal((await decide(p, true)).status, 200);
  assert.equal(await seen(p), pic());
});

test('a picture the check refuses is never stored', async () => {
  await verdict('unsafe');
  const p = await player();
  assert.equal((await send(p)).data.error, 'refused');
  assert.deepEqual((await call('GET', '/api/banner', p)).data, { live: null, hidden: false, wait: null, off: false, left: 2 });
});

test('when the check cannot run the picture waits, marked as not checked', async () => {
  await verdict(null);
  const p = await player();
  await send(p);
  assert.equal(await seen(p), null);
  assert.equal((await call('GET', '/api/admin/banners', 'admin')).data.banners.find((b) => b.code === p.code).checked, false);
});

test('one waiting picture, three a day, two refusals and it is over until the owner allows it again', async () => {
  await verdict('safe');
  const p = await player();
  await send(p);
  assert.equal((await send(p)).data.error, 'already_waiting');
  await decide(p, false); await send(p, pic('B'));
  assert.equal((await decide(p, false)).data.off, true);
  assert.equal((await send(p)).data.error, 'banners_off');
  await call('POST', '/api/admin/banners', 'admin', { code: p.code, allow: true });
  assert.equal((await send(p)).status, 200, 'the third today');
  await call('POST', '/api/banner/remove', p, {});
  assert.equal((await send(p)).data.error, 'daily_limit');
});

test('an old approved picture stays while a new one waits', async () => {
  const p = await player();
  await send(p, pic('C')); await decide(p, true); await send(p, pic('D'));
  assert.equal(await seen(p), pic('C'));
});

test('a picture swapped behind the owner\'s back is never approved', async () => {
  await verdict('safe');
  const p = await player();
  await send(p, pic('N'));
  const { ts } = await listed(p);
  await call('POST', '/api/banner/remove', p, {}); await send(p, pic('X'));
  assert.equal((await decide(p, true, 'new', ts)).data.error, 'changed');
  assert.equal((await call('POST', '/api/admin/banners', 'admin', { code: p.code, kind: 'new', ok: true })).data.error, 'changed', 'a panel that sends no time cannot approve');
  assert.equal(await seen(p), null);
});

test('a report hides the picture at once; once the owner kept it, reports do not hide it again', async () => {
  const p = await player(), q = await player();
  await send(p); await decide(p, true);
  assert.equal((await call('POST', '/api/banner/report', q, { code: p.code })).status, 200);
  assert.equal(await seen(p), null);
  await decide(p, true, 'reported');
  await call('POST', '/api/banner/report', q, { code: p.code });
  assert.equal(await seen(p), pic());
});

test('anything that is not exactly 320x78 palette letters is refused, and so are flagged players and strangers', async () => {
  const p = await player();
  for (const bad of ['', pic().slice(1), `${pic()}A`, `<${pic().slice(1)}`, `${pic().slice(1)}\n`, 5, null, { length: 24960 }]) assert.equal((await send(p, bad)).data.error, 'bad_picture', String(bad).slice(0, 9));
  assert.ok((await send(p, pic().repeat(4))).status >= 400);
  await call('POST', '/api/admin/player/flag', 'admin', { code: p.code });
  assert.equal((await send(p)).data.error, 'flagged');
  assert.equal((await call('POST', '/api/banner', { key: randomKey(), ip: '203.0.113.99' }, { pixels: pic() })).status, 401, 'no name, no picture');
  assert.equal((await call('GET', '/api/admin/banners')).status, 403);
});

test('the profile carries the new parts and drops what does not exist', () => {
  const base = { level: 5, titles: [], shelf: [] };
  assert.deepEqual(validateProfile({ ...base, character: 'mage', rod: 'rusty', types: 12, frame: 'gilded', banner: { scene: 'owl', fish: ['cod', 'nope', 'trout', 'cod', 'cod'], photo: 'yes' } }).profile,
    { level: 5, title: null, titles: [], rarest: null, shelf: [], frame: 'gilded', character: 'mage', rod: 'rusty', types: 12, banner: { scene: 'owl', fish: ['cod', 'trout'], photo: false } });
  assert.deepEqual(validateProfile({ ...base, character: 'constructor', rod: 'toString', types: 1e9, frame: 'x', banner: { scene: '__proto__' } }).profile, { level: 5, title: null, titles: [], rarest: null, shelf: [] });
});

test('the check only trusts a clear SAFE, and a broken or missing AI means "not checked"', async () => {
  assert.deepEqual(['SAFE', 'safe.', 'UNSAFE', 'It is SAFE, not UNSAFE', 'probably safe', '', null].map(readVerdict), ['safe', 'safe', 'unsafe', 'unsafe', 'unchecked', 'unchecked', 'unchecked']);
  assert.equal(await checkBanner({}, pic()), 'unchecked');
  assert.equal(await checkBanner({ AI: { run: async () => { throw new Error('quota'); } } }, pic()), 'unchecked');
  let asked = null;
  assert.equal(await checkBanner({ AI: { run: async (m, input) => { asked = input; return { choices: [{ message: { content: 'SAFE' } }] }; } } }, pic('B')), 'safe');
  assert.match(asked.messages[0].content[1].image_url.url, /^data:image\/png;base64,iVBOR/);
  const png = await toPng(pic('J'));
  assert.deepEqual([...png.slice(16, 26)], [0, 0, 1, 64, 0, 0, 0, 78, 8, 3]);
});

test('the palette, the scenes and the titles are complete', () => {
  assert.deepEqual([BANNER_PALETTE.length, new Set(BANNER_PALETTE).size, new Set(BANNER_CHARS).size, BANNER_SCENES.length], [64, 64, 64, 12]);
  assert.deepEqual([...KNOWN_TITLES].filter((t) => titleName(t) === t), [], 'every title has its funny name');
  assert.equal(new Set([...KNOWN_TITLES].map(titleName)).size, KNOWN_TITLES.size);
});
