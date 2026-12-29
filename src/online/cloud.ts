// Keeping a linked account's devices in step. Each device remembers which server revision its game came from and
// what it looked like then, so it can tell "the other device moved on" from "I moved on" without trusting clocks.
// Devices that never linked send nothing. No screens here (see ui/sync.ts).
import { request } from './api.ts';
import { ensureIdentity } from './identity.ts';
import { store, incomingProblem, migrate, SAVE_VERSION } from '../systems/store.ts';
import { signText } from '../systems/integrity.ts';
import { storageKey } from '../systems/storageKey.ts';
import { CLOUD } from '../../shared/link.ts';
import { nullValue } from '../../shared/null.ts';
import type { AdventRun, Dict, Save } from '../../shared/types.ts';
import type { DoorProgress, RunState } from '../systems/advent.ts';

interface SyncNote { rev: number; mark: string; sent?: string; v?: number }
export interface RemoteSave { rev: number; save: string; sig: string }
export type UploadStatus = 'pushed' | 'behind' | 'old_game' | 'too_big' | 'offline';
export interface SyncResult { status: UploadStatus | 'current' | 'off' | 'pulled' | 'storage' | 'conflict' | 'damaged' | 'newer_game' | 'modified'; remote?: RemoteSave }

const SYNC = storageKey('shakyfish.sync'); // { rev, mark, sent }
const OTHER = storageKey('shakyfish.other-game'); // the game not chosen when both devices had played

const read = (): SyncNote | null => { try { return JSON.parse(localStorage.getItem(SYNC) as string); } catch { return null; } };
// v: the save version the fingerprint was taken with (see rebase)
const write = (value: SyncNote) => localStorage.setItem(SYNC, JSON.stringify({ ...value, v: SAVE_VERSION }));
export const isLinked = () => !!read();
export const syncedRev = () => read()?.rev ?? null;
export const rememberSync = (rev: number, mark: string) => write({ rev, mark });

// A fingerprint of progress. Things the server or the screen change by themselves do not count as playing.
// The Advent calendar writes an empty entry by itself when a door opens, so only doors with progress or a claim count.
const touched = (p: DoorProgress) => p.main > 0 || p.alt > 0 || p.spare > 0 || (p.seen?.length as number) > 0;
function playedDoors(advent: Dict<AdventRun> = {}) {
  const runs = Object.entries(advent as Dict<Partial<RunState>>).map(([id, r]): [string, Partial<RunState>] => [id, { ...r, doors: Object.fromEntries(Object.entries(r.doors ?? {}).filter(([, p]) => touched(p))) }])
    .filter(([, r]) => [r.doors, r.claimed, r.pending].some((x) => Object.keys(x ?? {}).length));
  return runs.length ? Object.fromEntries(runs) : null;
}
// NULL fish turn into N$ by themselves when the biome closes, so a fish and the N$ it is worth count as the same thing.
function settled<P extends Pick<Save, 'bag' | 'nullCash' | 'ledger'>>(p: P): P {
  const left = (p.bag ?? []).filter((i) => i.nullFish).reduce((n, i) => n + nullValue(i), 0);
  if (!left) return p;
  return { ...p, bag: p.bag.filter((i) => !i.nullFish), nullCash: p.nullCash + left, ledger: { ...p.ledger, nullEarned: (p.ledger.nullEarned ?? 0) + left } };
}
// Where the player stands is not progress either: when the NULL or Frozen Spikes closes, the game walks them home by itself.
const markOf = ({ xmas, nullb, hints, friendship, friends, friendsImported, flags, advent, location, zone, spot, ...raw }: Save) => {
  const progress = settled(raw);
  const doors = playedDoors(advent);
  return signText(JSON.stringify(doors ? { ...progress, advent: doors } : progress));
};
// The fingerprint as the version 11 game took it, to recognise a save that game had already uploaded.
const markBefore12 = ({ xmas, nullb, hints, friendship, flags, advent, ...progress }: Save) => {
  const doors = playedDoors(advent);
  return signText(JSON.stringify(doors ? { ...progress, advent: doors } : progress));
};
export const readSave = (save: string) => migrate(JSON.parse(save));
export const markOfSave = (save: string) => markOf(readSave(save));
export const hasChanges = () => isLinked() && markOf(store.get()) !== read()!.mark;

// After a game update the save has a new shape, so the stored fingerprint no longer matches anything. The copy kept
// from before the update tells whether this device had anything the account had not seen.
export function rebase() {
  const at = read();
  if (!at || at.v === SAVE_VERSION) return;
  const before = store.beforeUpgrade();
  const unplayed = before && [markOf, markBefore12].some((mark) => mark(JSON.parse(before)) === at.mark);
  write({ ...at, mark: unplayed ? markOfSave(before as string) : at.mark });
}

export function snapshot() {
  const { save, sig } = store.exportSave();
  return { body: { save, sig, version: SAVE_VERSION }, mark: markOf(store.get()) };
}

// 'pushed' | 'behind' (the server has something newer) | 'old_game' | 'too_big' | 'offline'
export let lastUploadAt = 0;
async function upload({ keepalive = false } = {}): Promise<UploadStatus> {
  await ensureIdentity();
  lastUploadAt = Date.now();
  const at = read()!; // only linked devices upload
  const { body, mark } = snapshot();
  write({ ...at, sent: mark }); // if the answer is lost, the next check recognises its own upload
  const res = await request('POST', '/api/cloud/push', { body: { ...body, baseRev: at.rev }, keepalive });
  if (res.ok) { rememberSync(res.data.rev, mark); return 'pushed'; }
  if (res.data?.error === 'conflict') return 'behind';
  if ((body.save as string).length > CLOUD.maxSaveChars) return 'too_big';
  return res.data?.error === 'old_game' ? 'old_game' : 'offline';
}

// Takes the other device's game. The page must reload afterwards. Returns false if this device has no room to store it.
export function applyRemote(remote: RemoteSave, { keep = false } = {}) {
  try {
    const mark = markOfSave(remote.save); // of the game as the server has it, so anything merged in counts as new and is uploaded
    store.importSave(keep ? withMyTrades(remote) : remote, { keep });
    rememberSync(remote.rev, mark);
    return true;
  } catch (err) {
    console.warn('Could not store the other device\'s game', err);
    return false;
  }
}

// Both devices played and one game is kept. Trades happened on the server whichever game that is, so the kept one learns what the other did:
// fish it sent away leave this bag too, and requests still under way go on. Fish it received come again from the server (online/trades.ts).
// The numbers of new fish go on from the higher of the two, so a number never means a different fish on each device.
export function mergeTrades(kept: Save, dropped: Save): Save {
  const gone = [...dropped.trades.sent];
  const bag = kept.bag.filter((i) => {
    if (i.kind === 'junk') return true;
    const at = gone.findIndex((x) => x.fishId === i.fishId && x.kg === i.kg && (x.delivery || i.delivery ? x.delivery === i.delivery : x.uid === i.uid));
    if (at >= 0) gone.splice(at, 1);
    return at < 0;
  });
  const waiting = new Set(Object.values(dropped.trades.out).flatMap((p) => p.items.map((i) => i.uid)));
  return {
    ...kept, bag, nextUid: Math.max(kept.nextUid, dropped.nextUid),
    legit: { ...kept.legit, uids: [...new Set([...kept.legit.uids, ...dropped.legit.uids.filter((uid) => waiting.has(uid))])] }, // they may still come home
    trades: { ...kept.trades, out: { ...dropped.trades.out, ...kept.trades.out }, sent: [...kept.trades.sent, ...dropped.trades.sent].slice(-1000) },
  };
}
// The other device's game, with what this one did in trades. It gets a new seal, because it changed.
export function withMyTrades(remote: RemoteSave): RemoteSave {
  const theirs = readSave(remote.save), merged = mergeTrades(theirs, store.get());
  if (JSON.stringify(merged) === JSON.stringify(theirs)) return remote;
  const save = JSON.stringify(merged);
  return { ...remote, save, sig: signText(save) };
}

// Both devices played: this device's game becomes the shared one. The other is kept here, not thrown away.
export async function keepMine(remote: RemoteSave) {
  try { localStorage.setItem(OTHER, JSON.stringify({ at: Date.now(), save: remote.save, sig: remote.sig })); } catch { /* no room: the choice still stands */ }
  const merged = mergeTrades(store.get(), readSave(remote.save));
  store.set({ bag: merged.bag, nextUid: merged.nextUid, legit: merged.legit, trades: merged.trades });
  write({ rev: remote.rev, mark: '' });
  return upload();
}

async function check(): Promise<SyncResult> {
  await ensureIdentity();
  const at = read()!; // only linked devices check
  const res = await request('POST', '/api/cloud/pull', { body: { haveRev: at.rev } });
  if (!res.ok) return { status: 'offline' };
  const remote = res.data;
  if (remote.save === undefined) return { status: hasChanges() ? await upload() : 'current' };
  const problem = incomingProblem(remote);
  if (problem) return { status: problem };
  const theirs = markOfSave(remote.save), mine = markOf(store.get());
  if (theirs === mine) { rememberSync(remote.rev, mine); return { status: 'current' }; }
  if (theirs === at.sent) { rememberSync(remote.rev, theirs); return { status: await upload() }; }
  if (mine === at.mark) return { status: applyRemote(remote) ? 'pulled' : 'storage' };
  return { status: 'conflict', remote };
}

// One exchange with the server at a time.
let busy: Promise<SyncResult> | null = null;
const single = (job: () => Promise<SyncResult>) => { busy ??= job().finally(() => { busy = null; }); return busy; };

export const sync = (): Promise<SyncResult> => (isLinked() ? single(check) : Promise.resolve({ status: 'off' }));
export const pushChanges = (options?: { keepalive?: boolean }): Promise<SyncResult> => (hasChanges() ? single(async () => ({ status: await upload(options) })) : Promise.resolve({ status: 'current' }));
