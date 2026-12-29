import { bus } from '../systems/bus.ts';
import * as net from './net.ts';

// My photo banner on the server: { live, hidden, wait, off, left }, or null until it has been asked for.
export interface MyBanner { live: string | null; hidden: boolean; wait: string | null; off: boolean; left: number }
let mine: MyBanner | null = null;
let last = 0;
export const getBanner = () => mine;

export async function load(force = false) {
  if (!net.canAct() || (!force && Date.now() - last < 60000)) return mine;
  last = Date.now();
  const r = await net.authed('GET', '/api/banner');
  if (r.ok && JSON.stringify(r.data) !== JSON.stringify(mine)) { mine = r.data; bus.emit('banner', mine); }
  return mine;
}

const WHY: Record<string, string> = {
  refused: 'This picture is not allowed here. Try another one', banners_off: 'Photo banners are turned off for you, because two pictures were refused', already_waiting: 'One picture is already waiting for a check',
  daily_limit: 'That was the third picture today. Try again tomorrow', flagged: 'Photo banners are off for this player', bad_picture: 'That picture did not work. Try another one',
};
export async function upload(pixels: string) {
  const r = await net.authed('POST', '/api/banner', { body: { pixels }, timeoutMs: 15000 });
  await load(true);
  return r.ok ? { ok: true } : { ok: false, reason: WHY[r.data?.error] ?? 'Could not reach the server. Try again in a moment' };
}
export async function remove() { const r = await net.authed('POST', '/api/banner/remove', { body: {} }); await load(true); return r.ok; }
export const report = async (code: string) => (await net.authed('POST', '/api/banner/report', { body: { code } })).ok;
