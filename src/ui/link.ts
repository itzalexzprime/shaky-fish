// The screens for connecting another device to this account: making a link and opening one.
import { h, setText } from './dom.ts';
import { toast } from './overlays.ts';
import { copyText } from './tabs-invite.ts';
import { store } from '../systems/store.ts';
import { bus } from '../systems/bus.ts';
import { getServerUrl } from '../online/config.ts';
import { takeNote, createLink, linkState, cancelLink, joinAccount } from '../online/link.ts';
import { LINK, parseLink, formatLinkCode } from '../../shared/link.ts';
import type { Dict } from '../../shared/types.ts';

const PROBLEMS: Dict<string> = {
  expired: 'That link has run out. Make a new one on the other device.',
  newer_game: 'The other device has a newer version of the game. Update this one (reload the page) and try again.',
  modified: 'That save was changed outside the game, so it cannot be moved.',
  damaged: 'The game did not arrive in one piece. Make a new link and try again.',
  conflict: 'Both devices were played. Choose which game to keep first, then make a link.',
  storage: 'This device could not store the game. Free some space and try again.',
  locked: 'This save was changed outside the game. Restore a backup first.',
  slow_down: 'Too many tries. Wait a minute.',
  arriving: 'Another device is connecting right now.',
};
const problem = (reason: string | undefined) => PROBLEMS[reason as string] ?? 'Could not reach the server. Check your internet and try again.';

let open = false; // one of these screens at a time

export function modal(title: string) {
  open = true;
  const body = h('div', { class: 'link-body' });
  const veil = h('div', { class: 'veil' });
  const card = h('div', { class: 'modal catch-card link-card', role: 'dialog', 'aria-label': title }, h('h2', {}, title), body);
  bus.emit('menu', true);
  (document.getElementById('ui') as HTMLElement).append(veil, card);
  const close = () => {
    open = false;
    card.classList.add('out'); veil.classList.add('out');
    setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); }, 170);
  };
  const show = (...nodes: (Node | string | null | undefined)[]) => body.replaceChildren(...nodes.filter(Boolean) as (Node | string)[]);
  return { show, close };
}
export const screenOpen = () => open;

export const say = (text: string) => h('p', {}, text);
export const button = (label: string, onclick: () => unknown, ghost = false) => h('button', { class: ghost ? 'btn ghost' : 'btn big', onclick }, label);

function linkFor(code: string) {
  const url = new URL(location.origin + location.pathname);
  url.searchParams.set('link', formatLinkCode(code));
  if (import.meta.env.DEV) url.searchParams.set('server', getServerUrl()); // test copies each have their own server
  return url.href;
}

// ---------------- this device shares ----------------
export function openSend() {
  if (open) return;
  const m = modal('Connect a device');
  let code: string | null = null, expiresAt = 0, made = 0, polledAt = 0, busy = false, countdown: HTMLParagraphElement | null = null;
  const stop = () => clearInterval(timer);
  const leave = () => {
    stop();
    if (code) cancelLink(code); // an unused link stops working
    m.close();
  };

  function offer(message: string) {
    code = null;
    countdown = null;
    m.show(say(message), button('Show a new link', () => { made = 0; fresh(); }), button('Close', leave, true));
  }

  function connected() {
    stop();
    code = null;
    m.show(say('Your other device is connected. Both now use the same game.'), button('Done', m.close));
  }

  async function fresh() {
    busy = true;
    m.show(say('Making a link…'));
    const res = await createLink();
    busy = false;
    if (!res.ok) return offer(problem(res.reason));
    made += 1;
    code = res.code;
    expiresAt = Date.now() + res.expiresInMs;
    polledAt = Date.now();
    const link = linkFor(code as string);
    countdown = h('p', { class: 'link-time' });
    m.show(
      say('Open this on your other device, or paste it there under Profile.'),
      h('code', { class: 'friend-code link-text' }, link),
      button('Copy link', async () => toast((await copyText(link)) ? 'Link copied' : 'Could not copy. Select it and copy by hand')),
      countdown,
      say('Anyone with this link can get into your account, so keep it to yourself.'),
      button('Close', leave, true));
    tick();
  }

  async function tick() {
    if (busy || !code) return;
    const left = Math.max(0, expiresAt - Date.now());
    if (countdown) setText(countdown, `This link works for ${Math.ceil(left / 1000)} more seconds`);
    if (document.hidden || (left > 0 && Date.now() - polledAt < LINK.pollMs)) return;
    busy = true;
    polledAt = Date.now();
    const state = await linkState(code);
    busy = false;
    if (state === 'done') return connected();
    if (state === 'claimed') { setText(countdown as HTMLParagraphElement, 'Your other device is connecting…'); return; }
    if (state === 'gone') {
      if (made < LINK.maxCodes) return fresh();
      return offer('The link ran out.');
    }
  }

  const timer = setInterval(tick, 500);
  fresh();
}

// ---------------- this device joins ----------------
export function openReceive(prefill = '') {
  if (open) return;
  const m = modal('Join your account');

  function ask(message?: string) {
    const input = h('input', { type: 'text', class: 'text-input', placeholder: 'Paste the link here', 'aria-label': 'Link from your other device', value: prefill });
    const next = () => { const code = parseLink(input.value); if (code) confirm(code); else ask('That is not a game link.'); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') next(); });
    m.show(message && say(message), say('On your other device open Profile, then "Connect a device", and copy the link.'), input, button('Continue', next), button('Close', m.close, true));
  }

  function confirm(code: string) {
    const s = store.get();
    m.show(
      say(`This device will use the account from your link. The game here now (level ${s.level}, ${s.stats.caught} fish caught) is set aside.`),
      say('Only continue with a link you made yourself.'),
      button('Join my account', () => join(code)),
      button('Keep this game', m.close, true));
  }

  async function join(code: string) {
    m.show(say('Connecting…'));
    const res = await joinAccount(code);
    if (res.ok) return location.reload();
    prefill = '';
    ask(problem(res.reason));
  }

  const code = parseLink(prefill);
  if (code) confirm(code); else ask();
}

const NOTES: Dict<string> = { joined: 'Connected. This is your account now', synced: 'Updated from your other device' };

export function initLink() {
  const note = takeNote();
  if (NOTES[note as string]) toast(NOTES[note as string]);
  const url = new URL(location.href);
  const code = parseLink(url.searchParams.get('link'));
  if (url.searchParams.has('link')) { // never leave the code in the address bar or history
    url.searchParams.delete('link');
    history.replaceState(null, '', url);
  }
  if (code) openReceive(formatLinkCode(code));
}
