// node --test tools/test/art.test.mjs
// Every fish and rod has its own drawing, and no two share an outline.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

const { fish } = await import('../../src/data/fish.ts');
const { rods } = await import('../../src/data/rods.ts');
const read = (name) => ({ atlas: JSON.parse(fs.readFileSync(`src/art/px/${name}.json`, 'utf8')), img: png(fs.readFileSync(`src/art/px/${name}.png`)) });

function png(buf) { // 8-bit RGBA only, which is what the art tool writes
  let at = 8, w = 0, h = 0; const parts = [];
  while (at < buf.length) { const len = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), d = buf.subarray(at + 8, at + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); assert.deepEqual([d[8], d[9]], [8, 6]); } if (type === 'IDAT') parts.push(d); at += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), out = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let i = 0; i < row; i++) { const x = raw[y * (row + 1) + 1 + i], a = i >= 4 ? out[y * row + i - 4] : 0, b = y ? out[(y - 1) * row + i] : 0, c = y && i >= 4 ? out[(y - 1) * row + i - 4] : 0; let p = 0; if (f === 1) p = a; if (f === 2) p = b; if (f === 3) p = (a + b) >> 1; if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } out[y * row + i] = (x + p) & 255; } }
  return { w, h, at: (x, y) => out[(y * w + x) * 4 + 3] > 0 };
}

for (const [name, prefix, list] of [['fish', 'fish_', fish], ['rods', 'rod_', rods]]) {
  const { atlas, img } = read(name);
  const mask = (id) => { const { x, y, w, h } = atlas.frames[prefix + id].frame, m = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) m.push(img.at(x + i, y + j)); return m; };
  test(`every one of the ${list.length} ${name} is drawn, with nothing left over`, () => {
    assert.deepEqual(list.filter((f) => !atlas.frames[prefix + f.id]).map((f) => f.id), []);
    assert.equal(Object.keys(atlas.frames).length, list.length);
    for (const f of list) assert.ok(mask(f.id).filter(Boolean).length > 60, `${f.id} is nearly empty`);
  });
  test(`no two ${name} share an outline`, () => {
    const all = list.map((f) => [f.id, mask(f.id)]), close = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      let both = 0, any = 0; all[i][1].forEach((v, k) => { const o = all[j][1][k]; if (v && o) both++; if (v || o) any++; });
      if (both / any > 0.94) close.push(`${all[i][0]} and ${all[j][0]}: ${(100 * both / any).toFixed(1)}%`);
    }
    // the two secret turtles are best friends and look alike on purpose
    assert.deepEqual(close.filter((c) => !c.startsWith('sashaturtle and mashaturtle')), []);
  });
}

test('every picture the code asks for exists', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(ts|css)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const missing = new Set();
  for (const f of walk('src')) {
    const s = fs.readFileSync(f, 'utf8');
    for (const [, n] of s.matchAll(/\bpx\/([a-z_0-9]+)\.png/g)) if (!fs.existsSync(`src/art/px/${n}.png`)) missing.add(`${n} (${f})`);
    if (/import \{[^}]*\bart\b[^}]*\} from/.test(s)) for (const [, n] of s.matchAll(/\bart\.([a-z_0-9]+)\b/g)) if (!fs.existsSync(`src/art/px/${n}.png`)) missing.add(`${n} (${f})`);
  }
  assert.deepEqual([...missing], []);
});
