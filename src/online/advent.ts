import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import * as quests from '../systems/advent.ts';
import { run } from '../systems/christmas.ts';
import { applyGift, applyAdventExtras } from '../systems/actions.ts';
import * as net from './net.ts';
import { ensureIdentity } from './identity.ts';
import type { EventRun, Gift } from '../../shared/types.ts';

// Claiming doors. Relics, fish and rods are only given after the server agrees; cosmetics, titles and bait are given at
// once (also offline) and the server is told later. The server remembers claims per run and player, so nothing is
// granted twice. A display name is not needed, only this player's key.
let busy = false;

async function send(runId: string, door: number) {
  await ensureIdentity();
  return net.authed('POST', '/api/advent/claim', { body: { runId, door } });
}

export async function claimDoor(door: number): Promise<{ ok: boolean; reason?: string; lines?: string[] }> {
  if (busy) return { ok: false, reason: 'One moment' };
  if (quests.doorStatus(door) !== 'ready') return { ok: false, reason: 'This door is not ready' };
  const reward = quests.REWARDS[door];
  if (!quests.needsServer(door)) {
    const lines = applyAdventExtras(reward);
    quests.markClaimed(door, { pending: true });
    sync();
    return { ok: true, lines };
  }
  if (store.isModified()) return { ok: false, reason: 'Your save was changed outside the game, so online rewards are off' };
  if (!net.online()) return { ok: false, reason: 'This reward needs the server. Try again when you are online' };
  busy = true;
  try {
    const runId = (run() as EventRun).runId; // only a ready door gets here, and that needs a run
    const r = await send(runId, door);
    if (!r.ok) return { ok: false, reason: r.data?.error === 'flagged' ? 'Online rewards are off for this account' : 'The server did not allow it just now. Try again soon' };
    // the run may have changed while waiting, and a second tap must never grant twice
    if (run()?.runId !== runId || quests.runState().claimed[door]) return { ok: false, reason: 'Already claimed' };
    quests.markClaimed(door);
    const lines = [...r.data.reward.map((g: Gift) => applyGift(g).title), ...applyAdventExtras(reward)];
    return { ok: true, lines };
  } finally {
    busy = false;
  }
}

// Tells the server about doors that were claimed offline.
let syncing = false;
export async function sync() {
  if (syncing || !run() || !net.online() || store.isModified()) return;
  syncing = true;
  try {
    for (const door of quests.runState().pending) {
      const r = await send(run()!.runId, door);
      // accepted, or refused for good (old run, closed, flagged): either way there is nothing left to send
      if (r.ok || [400, 403, 409].includes(r.status)) quests.dropPending(door);
      else break;
    }
  } finally {
    syncing = false;
  }
}

net.onAfterPoll(async () => {
  quests.tick();
  await sync();
});
bus.on('xmas', () => quests.tick());
