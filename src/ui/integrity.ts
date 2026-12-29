import { h } from './dom.ts';
import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { toast } from './overlays.ts';
import { visibleInterval } from '../systems/lifecycle.ts';

// What the player sees when a save fails its checks: a plain explanation, a way back to the last good save, and the choice to keep playing offline.
const AUDIT_EVERY_MS = 3 * 60 * 1000;
const root = () => (document.getElementById('ui') as HTMLElement);
let showing = false;

const when = (ms: number) => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function showModifiedNotice() {
  if (showing) return;
  showing = true;
  const backup = store.backupInfo();
  const reasons = (store.get().flags.reasons ?? []).slice(0, 3);
  const veil = h('div', { class: 'veil' });
  const close = () => { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); showing = false; bus.emit('menu', false); }, 170); };
  const restore = h('button', { class: 'btn big', onclick: () => { if (store.restoreBackup()) { toast('Backup restored. Online features are back on.'); close(); } else toast('The backup could not be restored'); } },
    backup ? `Restore backup from ${when(backup.at)}` : 'No backup available');
  if (!backup) restore.disabled = true;
  const card = h('div', { class: 'modal catch-card', role: 'dialog', 'aria-label': 'Save was changed' },
    h('h2', {}, 'Your save was changed'),
    h('p', { class: 'center' }, 'Something in this save does not add up, so it looks edited outside the game. Nothing was deleted and you can keep playing offline, but the leaderboards, tournament, global fish, Sea Titan and profiles are switched off.'),
    reasons.length ? h('p', { class: 'muted small center' }, `What was found: ${reasons.join('; ')}`) : null,
    restore,
    h('button', { class: 'btn ghost', onclick: close }, 'Keep playing offline'));
  bus.emit('menu', true);
  root().append(veil, card);
}

// A row for Settings: is the save verified, and can it be restored?
export function saveStatusRow() {
  const modified = store.isModified();
  const backup = store.backupInfo();
  return h('div', { class: 'setting' },
    h('div', {}, h('strong', {}, 'Save'), h('span', { class: 'muted small' }, modified
      ? 'Modified outside the game. Online features are off.'
      : backup ? `Verified. Last backup ${when(backup.at)}.` : 'Verified.')),
    modified ? h('button', { class: 'btn small', onclick: () => showModifiedNotice() }, 'Review') : h('span', {}), h('span', {}));
}

// The save belongs to one tab at a time (see store.ts). This one has stopped; a tap takes the game over here.
function showOtherTab() {
  const here = h('button', { class: 'btn big', onclick: () => location.reload() }, 'Play here');
  root().append(h('div', { class: 'veil other-tab' }), h('div', { class: 'modal catch-card other-tab', role: 'dialog', 'aria-label': 'Open in another tab' },
    h('h2', {}, 'Open in another tab'), h('p', { class: 'center' }, 'Your game continues in the other tab. Nothing is lost.'), here));
  bus.emit('menu', true);
  here.focus();
}

export function initIntegrity() {
  bus.on('other-tab', showOtherTab);
  bus.on<{ modified?: boolean } | undefined>('integrity', (flags) => { if (flags?.modified) showModifiedNotice(); });
  if (store.isModified()) setTimeout(showModifiedNotice, 1500);
  // Re-check every few minutes (not while the tab is hidden).
  visibleInterval(() => store.audit(), AUDIT_EVERY_MS);
}
