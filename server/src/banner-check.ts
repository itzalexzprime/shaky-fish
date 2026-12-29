import { BANNER, BANNER_CHARS, BANNER_PALETTE } from '../../shared/banner.ts';
import type { Env } from './util.ts';

type Verdict = 'safe' | 'unsafe' | 'unchecked';
type ModelAnswer = { response?: unknown; choices?: { message?: { content?: unknown } }[] };

// The automatic look at a photo banner. It can only refuse: whatever passes still waits for the owner, and when the check does not run or
// gives no clear answer the picture is marked "not checked" for the owner to see.
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const ASK = `You moderate profile banners in a fishing game that children play. The picture is low-resolution pixel art made from a photo.
Answer with one word. UNSAFE if it shows or suggests nudity, underwear, sexual content or drawings of genitals, gore, self-harm, drugs, hate symbols or insults, or if you cannot tell. SAFE otherwise.`;
const SCALE = 1; // one pixel each: building a bigger file costs more time than the free plan gives one request
const WAIT_MS = 5000; // a slow answer counts as no answer, and the owner looks at the picture without it

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bytes: number[]) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: ArrayLike<number> & Iterable<number>): number[] => { const body = [...new TextEncoder().encode(type), ...data]; return [...u32(data.length), ...body, ...u32(crc(body))]; };

// The palette letters as a PNG file.
export async function toPng(pixels: string) {
  const w = BANNER.w * SCALE, h = BANNER.h * SCALE, raw = new Uint8Array((w + 1) * h);
  const at = Object.fromEntries([...BANNER_CHARS].map((c, i) => [c, i]));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = at[pixels[Math.floor(y / SCALE) * BANNER.w + Math.floor(x / SCALE)]];
  const zipped = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const palette = BANNER_PALETTE.flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  return Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...u32(w), ...u32(h), 8, 3, 0, 0, 0]), ...chunk('PLTE', palette), ...chunk('IDAT', zipped), ...chunk('IEND', [])]);
}

export const readVerdict = (text: unknown): Verdict => { const t = String(text ?? '').trim().toUpperCase(); return /\bUNSAFE\b/.test(t) ? 'unsafe' : /^\W*SAFE\W*$/.test(t) ? 'safe' : 'unchecked'; };

let fake: Verdict | null = null; // test-only: what the check answers next
export const setFakeVerdict = (v: Verdict | null) => { fake = v; };

// 'safe' | 'unsafe' | 'unchecked'. Never throws.
export async function checkBanner(env: Env, pixels: string): Promise<Verdict> {
  if (env.ALLOW_TEST_HOOKS === 'true') return fake ?? 'unchecked'; // tests never spend the owner's AI allowance
  if (!env.AI) return 'unchecked';
  try {
    const png = await toPng(pixels);
    let bin = '';
    for (const b of png) bin += String.fromCharCode(b);
    const asked = env.AI.run(MODEL, { messages: [{ role: 'user', content: [{ type: 'text', text: ASK }, { type: 'image_url', image_url: { url: `data:image/png;base64,${btoa(bin)}` } }] }], max_tokens: 400, temperature: 0 }) as ModelAnswer;
    const out = await Promise.race([asked, new Promise<never>((_, no) => { setTimeout(() => no(new Error('the check took too long')), WAIT_MS); })]);
    return readVerdict(out?.response ?? out?.choices?.[0]?.message?.content);
  } catch (err) {
    console.error('banner check', (err as Error | null)?.message ?? err);
    return 'unchecked';
  }
}
