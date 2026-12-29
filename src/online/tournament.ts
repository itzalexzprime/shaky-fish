import { bus } from '../systems/bus.ts';
import { store } from '../systems/store.ts';
import { applyReward } from '../systems/actions.ts';
import { request } from './api.ts';
import * as net from './net.ts';
import { weekIdOf } from '../../shared/tournament.ts';

// The client side of stage 3c: sending my best catch of the week, collecting prizes, and keeping my public
// profile up to date. Every one of these is optional; offline, the game just remembers and tries again later.
const ME_POLL_MS = 30000;
const PROFILE_MIN_MS = 30000;

let me = null;
let lastMeAt = 0;
let announced = null;
let submitting = false;
let lastProfile = '';
let lastProfileAt = 0;

const claimOf = (item, rod) => ({ fishId: item.fishId, kg: item.kg, size: item.size ?? null, mutations: [...(item.mutations ?? [])], ...(rod ? { rod } : {}) }); // the rod lets the server check the mutations against its slots
const setOnline = (patch) => { const s = store.get(); store.set({ online: { ...s.online, ...patch } }); };

// ---- every catch: remember the best of the week, and my rarest ever ----
bus.on('caught', ({ item, rod }) => {
  if (item.admin) return; // a catch with an admin rod never enters a leaderboard
  if (!item) return;
  const s = store.get();
  const week = weekIdOf(Date.now());
  const patch = {};
  if (!s.online.rarest || item.price > s.online.rarest.price) patch.rarest = { ...claimOf(item, rod), price: item.price };
  const best = s.online.bestWeek;
  if (!best || best.week !== week || item.price > best.score) patch.bestWeek = { week, score: item.price, claim: claimOf(item, rod), sent: false };
  if (Object.keys(patch).length) setOnline(patch);
  submitBest();
});

// Sends the best catch of this week if the server has not got it yet.
export async function submitBest() {
  if (submitting || !net.canAct()) return;
  const best = store.get().online.bestWeek;
  if (!best || best.sent || best.week !== weekIdOf(Date.now())) return;
  submitting = true;
  try {
    const r = await net.authed('POST', '/api/tournament/submit', { body: { catch: best.claim } });
    const now = store.get().online.bestWeek;
    const same = now && now.week === best.week && now.score === best.score;
    if (r.ok && same) setOnline({ bestWeek: { ...now, sent: true } });
    else if (r.status === 400 && same) setOnline({ bestWeek: { ...now, sent: true } }); // the server will never accept this one
    else if (r.status === 429) setTimeout(submitBest, (Number(r.data?.retryMs) || 4000) + 200);
    if (r.ok) { bus.emit('tournament', {}); refreshBoard(true); loadMe(true); }
  } finally { submitting = false; }
}

// ---- the board ----
let boardCache = { at: 0, data: null };
export const getBoard = () => boardCache.data;

export async function refreshBoard(force = false) {
  if (!force && Date.now() - boardCache.at < 8000) return boardCache.data;
  boardCache.at = Date.now();
  const r = await request('GET', '/api/tournament', { auth: false });
  if (r.ok) { boardCache = { at: Date.now(), data: r.data }; bus.emit('tournament', {}); }
  return boardCache.data;
}

// ---- me: my place this week and any prize waiting from a finished week ----
export const getMe = () => me;

export async function loadMe(force = false) {
  if (!net.canAct()) return me;
  if (!force && Date.now() - lastMeAt < ME_POLL_MS) return me;
  lastMeAt = Date.now();
  const r = await net.authed('GET', '/api/tournament/me');
  if (r.ok) {
    me = r.data;
    bus.emit('tournament', {});
    const reward = me.reward;
    if (reward && !store.get().online.claimedWeeks.includes(reward.week) && announced !== reward.week) {
      announced = reward.week;
      bus.emit('tournament-reward', reward);
    }
  }
  return me;
}

export async function claim(week) {
  const r = await net.authed('POST', '/api/tournament/claim', { body: { week } });
  if (!r.ok) return { error: r.data?.error ?? 'offline' };
  const rw = r.data.reward;
  applyReward({ money: rw.money, bait: rw.bait, title: rw.title, skin: rw.skin });
  const s = store.get();
  setOnline({ claimedWeeks: [...s.online.claimedWeeks, week].slice(-60) });
  await loadMe(true);
  return { ok: true, reward: rw };
}

// ---- my public profile ----
function profileNow() {
  const s = store.get();
  return {
    level: s.level, title: s.title && s.titles.includes(s.title) ? s.title : null, titles: [...s.titles],
    rarest: s.online.rarest ? claimOf(s.online.rarest) : null,
    shelf: s.shelf.slice(0, 5).map((x) => claimOf(x)),
    nameColor: s.cosmetics.nameColor, frame: s.cosmetics.frame, character: s.cosmetics.character ?? 'base', rod: favouriteRod(s),
    types: Object.keys(s.book).length, banner: { scene: 'pier', fish: [], photo: false, ...s.cosmetics.banner },
  };
}
// The rod shown on my profile: the one I picked, otherwise the one in my hands.
export const favouriteRod = (s) => (s.ownedRods.includes(s.cosmetics.rod) ? s.cosmetics.rod : s.rod);

async function syncProfile() {
  if (!net.canAct() || Date.now() - lastProfileAt < PROFILE_MIN_MS) return;
  const p = profileNow();
  const text = JSON.stringify(p);
  if (text === lastProfile) return;
  lastProfileAt = Date.now();
  const r = await net.authed('POST', '/api/profile', { body: { profile: p } });
  if (r.ok || r.status === 400) lastProfile = text; // a profile the server refuses is not retried until it changes
}

export async function search(q) {
  const r = await request('GET', `/api/players/search?q=${encodeURIComponent(q)}`, { auth: false });
  if (r.ok) return { ok: true, players: r.data.players };
  return { error: r.status === 400 ? 'bad_query' : r.status === 429 ? 'slow' : 'offline' };
}

export async function lookup(code) {
  const r = await request('GET', `/api/profile?code=${encodeURIComponent(code)}`, { auth: false });
  if (r.ok) return { ok: true, player: r.data };
  if (r.status === 404) return { error: 'not_found' };
  if (r.status === 400) return { error: 'bad_code' };
  return { error: 'offline' };
}

net.onAfterPoll(async () => {
  await submitBest();
  await loadMe();
  await syncProfile();
});
