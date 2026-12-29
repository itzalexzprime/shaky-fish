import { h, raw } from './dom.ts';
import { toast } from './overlays.ts';
import { bus } from '../systems/bus.ts';
import { store } from '../systems/store.ts';
import { pendingCard, clearCard } from '../online/referral.ts';
import { getIdentity } from '../online/identity.ts';
import * as tournament from '../online/tournament.ts';
import * as friends from '../online/friends.ts';
import * as net from '../online/net.ts';
import { characterImg } from './characters.ts';
import { characterById } from '../data/characters.ts';
import { whenFree } from './queue.ts';

// Somebody opened a friend's link: their name and one button. The card waits until this player has a name and a connection.
let asked = false;

function show(card: NonNullable<ReturnType<typeof pendingCard>>, who: NonNullable<Awaited<ReturnType<typeof tournament.lookup>>['player']>) {
  return new Promise<void>((resolve) => {
    const close = () => { el.classList.add('out'); veil.classList.add('out'); setTimeout(() => { el.remove(); veil.remove(); bus.emit('menu', false); resolve(); }, 170); };
    const yes: HTMLButtonElement = h('button', { class: 'btn big', onclick: async () => {
      yes.disabled = true;
      const r = await friends.add(card.id, card.link);
      yes.disabled = false;
      if (!r.ok) return toast(r.reason, { now: true });
      clearCard();
      toast(r.mutual ? 'You are friends now' : 'Request sent. They need to say yes');
      close();
    } }, 'Add friend');
    const no = h('button', { class: 'btn ghost', onclick: () => { clearCard(); close(); } }, 'Not now');
    const look = characterById[who.profile?.character as string] ? who.profile!.character as string : 'base';
    const el = h('div', { class: 'modal catch-card friend-card', role: 'dialog', 'aria-label': 'Add a friend' },
      characterImg(look, 'player-pic'), h('h2', {}, raw(who.name)), h('p', {}, 'wants to fish with you'), h('div', { class: 'row center gap' }, yes, no));
    const veil = h('div', { class: 'veil' });
    bus.emit('menu', true);
    (document.getElementById('ui') as HTMLElement).append(veil, el);
    yes.focus();
  });
}

async function look() {
  const card = pendingCard();
  if (!card || asked || !net.canAct()) return;
  if (card.id === getIdentity()?.publicId) { clearCard(); return; } // my own link
  asked = true;
  await friends.refresh(true);
  if (store.get().friends.some((f) => f.id === card.id && f.mutual)) { clearCard(); return; }
  const r = await tournament.lookup(card.id);
  if (r.error === 'not_found') { clearCard(); return; }
  if (!r.ok) { asked = false; return; }
  whenFree(() => show(card, r.player!));
}

export function initAddFriend() { bus.on('named', look); net.onAfterPoll(look); }
