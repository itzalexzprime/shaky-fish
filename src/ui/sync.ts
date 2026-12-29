// When a connected device checks and uploads, and what the player sees when both devices were played.
import { fmt } from './dom.ts';
import { toast } from './overlays.ts';
import { modal, screenOpen, say, button } from './link.ts';
import { store } from '../systems/store.ts';
import { visibleInterval } from '../systems/lifecycle.ts';
import { sync, pushChanges, hasChanges, isLinked, applyRemote, keepMine, readSave, lastUploadAt, rebase } from '../online/cloud.ts';
import { leaveNote } from '../online/link.ts';
import { CLOUD } from '../../shared/link.ts';
import type { Save } from '../../shared/types.ts';
type Remote = Parameters<typeof applyRemote>[0];

const FOCUS_GAP_MS = 10 * 1000;
let checkedAt = 0, touchedAt = Date.now(), later = false, warnedOld = false;

function reload() {
  leaveNote('synced');
  location.reload();
}

const summary = (s: Save) => `level ${s.level}, ${fmt(s.money)} D, ${fmt(s.stats.caught)} fish caught`;

function choose(remote: Remote) {
  if (screenOpen() || later) return;
  const m = modal('You played on both devices');
  m.show(
    say('Pick the game to keep. The two cannot be combined.'),
    say(`This device: ${summary(store.get())}`),
    say(`Other device: ${summary(readSave(remote.save))}`),
    button('Keep this device', async () => {
      m.close();
      const status = await keepMine(remote);
      toast(status === 'pushed' ? 'This game is now your account' : 'Saved here. It will upload when the server answers');
    }),
    button('Keep the other one', () => { if (applyRemote(remote, { keep: true })) reload(); else toast('This device has no room to store that game'); }),
    button('Decide later', () => { later = true; m.close(); }, true));
}

async function handle(job: Promise<{ status: string; remote?: Remote }>) {
  const { status, remote } = await job;
  if (status === 'pulled') return reload();
  if (status === 'conflict') return choose(remote as Remote);
  if (status === 'behind') return handle(sync());
  if (status === 'storage') return toast('This device has no room for your other device\'s progress. Free some space');
  if (status === 'too_big') return toast('Your bag is too full to share. Sell some fish so your devices stay in step');
  if ((status === 'old_game' || status === 'newer_game') && !warnedOld) { warnedOld = true; toast('Reload to update the game, so your devices can stay in step'); }
}

function check(minGap = 0) {
  if (!isLinked() || later || Date.now() - checkedAt < minGap) return;
  checkedAt = Date.now();
  handle(sync());
}

export function initSync() {
  rebase();
  check();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
    else if (hasChanges() && !later) pushChanges({ keepalive: true });
  });
  window.addEventListener('focus', () => check(FOCUS_GAP_MS));
  // A screen left open for a while may be behind the other device: check before playing on.
  const touched = () => {
    const idle = Date.now() - touchedAt;
    touchedAt = Date.now();
    if (idle >= CLOUD.recheckAfterIdleMs) check(FOCUS_GAP_MS);
  };
  document.addEventListener('pointerdown', touched, { capture: true, passive: true });
  document.addEventListener('keydown', touched, { capture: true, passive: true });
  visibleInterval(() => { if (!later && hasChanges()) handle(pushChanges()); }, CLOUD.pushEveryMs);

  // Progress goes up a few seconds after it happens, so switching to the other device finds it. A burst of
  // changes (every catch changes the save) is sent as one upload.
  let timer: ReturnType<typeof setTimeout> | null = null;
  store.subscribe(() => {
    if (timer || !isLinked() || later) return;
    const wait = Math.max(CLOUD.settleMs, lastUploadAt + CLOUD.minGapMs - Date.now());
    timer = setTimeout(() => {
      timer = null;
      if (!later && !document.hidden && hasChanges()) handle(pushChanges());
    }, wait);
  });
}
