import { h } from './dom.ts';
import { registerWorldView } from './tabs-world.ts';
import { toast } from './overlays.ts';
import { bus } from '../systems/bus.ts';
import { hasName } from '../online/identity.ts';
import { inviteLink } from '../online/referral.ts';
import * as friendship from '../online/friendship.ts';
import { DEFAULTS } from '../../shared/config.ts';
import { rods } from '../data/rods.ts';
import type { Dict, Rod, Save } from '../../shared/types.ts';
import type { On } from './dom.ts';

const ROD = rods.find((r) => r.friendship) as Rod & { friendship: NonNullable<Rod['friendship']> };

// Copies text. Tries the clipboard first (works on https pages from a tap), then the older way that phones accept, and if both are refused
// it opens a box with the text selected so it can still be copied by hand. Returns true when the text was copied.
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  try {
    const box = h('textarea', { readonly: false, style: { position: 'fixed', top: '0', left: '0', width: '1px', height: '1px', opacity: '0', fontSize: '16px' } }, text);
    document.body.append(box);
    box.focus(); box.select(); box.setSelectionRange(0, text.length);
    const ok = document.execCommand?.('copy');
    box.remove();
    if (ok) return true;
  } catch { /* last resort below */ }
  globalThis.prompt?.('Copy this and send it to your friend:', text);
  return true; // the player has the text in front of them
}

// The friend a Friendship Rod sends copies to: only friends whose invite has COUNTED (level 25 and about an hour of real play) are listed.
export function friendPicker(state: Save) {
  const f = state.friendship;
  const linked = f?.linked ?? [];
  if (!linked.length) return h('p', { class: 'muted small' }, `No linked friend yet. A friend you invite counts once they reach level ${DEFAULTS.inviteMinLevel} and have played about ${DEFAULTS.inviteMinPlayMinutes} minutes. The same goes for whoever invited you.`);
  const select = h('select', { class: 'text-input', 'aria-label': 'Friend who gets copies of your catches', onchange: async (e: On<HTMLSelectElement>) => {
    const r = await friendship.chooseFriend(e.target.value || null);
    toast(r.ok ? (e.target.value ? 'Copies will go to that friend' : 'Copies are off') : 'Could not pick that friend');
  } }, [h('option', { value: '' }, 'Nobody'), ...linked.map((l) => h('option', { value: l.code, selected: f!.friend?.code === l.code }, `${l.name} (${l.role === 'inviter' ? 'invited you' : 'you invited them'})`))]);
  return h('label', { class: 'setting' }, h('div', {}, h('strong', {}, 'Send copies to'), h('span', { class: 'muted small' }, `About ${Math.round(DEFAULTS.friendGiftChance * 100)}% of your catches. You keep yours.`)), select, h('span', {}));
}

function inviteView(state: Save) {
  friendship.refresh(true);
  const f = state.friendship;
  const link = inviteLink();
  const rule = `A friend counts once they reach level ${DEFAULTS.inviteMinLevel} and have played about ${DEFAULTS.inviteMinPlayMinutes} minutes.`;
  const people = (f?.invitees ?? []).map((i) => h('div', { class: 'feed-row' },
    h('div', { class: 'board-name' }, h('strong', {}, i.name), h('span', { class: 'muted small' }, i.counted ? 'Counted' : `Level ${i.level} of ${DEFAULTS.inviteMinLevel} · ${i.minutes} of ${DEFAULTS.inviteMinPlayMinutes} minutes`)),
    h('span', { class: `badge ${i.counted ? 'new' : ''}` }, i.counted ? 'Counts' : 'Joined')));
  const rodLines = [
    f?.invitedBy ? `You were invited by ${f.invitedBy.name}${f.invitedBy.counted ? '' : `. Your invite counts at level ${DEFAULTS.inviteMinLevel} and about ${DEFAULTS.inviteMinPlayMinutes} minutes (now level ${f.invitedBy.level}, ${f.invitedBy.minutes} min)`}.` : null,
    `Friendship Rod, if you were invited: reach level ${ROD.friendship.invitedLevel}, then buy it for ${ROD.price.toLocaleString('en-US')} D.`,
    `Friendship Rod, if you invited someone: reach level ${ROD.friendship.inviterLevel} with at least one counted friend, then buy it for ${ROD.price.toLocaleString('en-US')} D.`,
  ].filter(Boolean);
  return h('div', { class: 'titan-view' },
    h('div', { class: 'titan-card' },
      h('strong', { class: 'titan-title' }, 'Your invite link'),
      hasName()
        ? h('div', { class: 'row gap' }, h('code', { class: 'friend-code', style: { overflowWrap: 'anywhere' } }, link), h('button', { class: 'btn small', onclick: async () => toast((await copyText(link)) ? 'Invite link copied' : 'Could not copy the link') }, 'Copy'))
        : h('p', { class: 'muted' }, 'Choose a display name first. Invites only count for players who have one.'),
      h('p', { class: 'muted' }, `${rule} The server counts the playtime, so it has to be real. You can send up to ${DEFAULTS.invitesPerPlayerPerDay} invites a day. Use "Share your catch" on a catch to send the link with a brag.`)),
    h('div', { class: 'titan-card' }, h('strong', { class: 'titan-title' }, 'Friendship Rod'), ...rodLines.map((t) => h('p', { class: 'muted' }, t))),
    h('h3', { class: 'section' }, `Friends who joined with your link (${f?.invitees?.length ?? 0}, ${f?.counted ?? 0} counted)`),
    h('div', { class: 'list' }, people.length ? people : [h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'Nobody yet. Share your link.'))]));
}

registerWorldView('invite', 'Invite', inviteView);

// A copy of a catch went to the linked friend, or the server said why not.
const WHY: Dict<string | null> = { friend_cap: 'Your friend already got the most they can today.', mythic_cap: 'Only one Mythic gift a day.', level_low: 'Your level is too low for the Friendship Rod gifts.', too_fast: null, not_giftable: null };
const told = new Set<string>();
bus.on<{ ok: boolean; to?: string; error?: string }>('friend-gift', (r) => {
  if (r.ok) return toast(`A copy went to ${r.to}`);
  const text = WHY[r.error as string];
  if (text && !told.has(r.error as string)) { told.add(r.error as string); toast(text); } // each reason once per visit, so it does not nag
});
