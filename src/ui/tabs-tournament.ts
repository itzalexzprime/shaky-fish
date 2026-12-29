import { store } from '../systems/store.ts';
import { titleName } from '../../shared/title-names.ts';
import { h, raw, fmt, fmtKg } from './dom.ts';
import { icons } from '../art/icons.ts';
import { fishById } from '../data/fish.ts';
import { baitById } from '../data/bait.ts';
import { displayName } from '../systems/roll.ts';
import { formatLeft } from '../systems/world.ts';
import { DEFAULTS } from '../../shared/config.ts';
import { TOURNAMENT_TITLES } from '../../shared/titles.ts';
import { skinById } from '../data/achievements.ts';
import { cosmeticById } from '../data/cosmetics.ts';
import { registerWorldView, toLocal } from './tabs-world.ts';
import { toast } from './overlays.ts';
import { bus } from '../systems/bus.ts';
import * as net from '../online/net.ts';
import * as tournament from '../online/tournament.ts';
import { getIdentity } from '../online/identity.ts';
import type { Claim, Counts, Reward, Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
type Board = NonNullable<ReturnType<typeof tournament.getBoard>>;
type Mine = NonNullable<NonNullable<ReturnType<typeof tournament.getMe>>['reward']>;

// World tab > Tournament: this week's board, my place, prizes, and last week's podium.
const baitLine = (bait?: Counts) => Object.entries(bait ?? {}).map(([id, n]) => `${n} ${baitById[id]?.name ?? id}`).join(', ');
const prize = (r: Reward & { skin?: string }) => [r.title ? `title ${titleName(r.title)}` : null, r.skin ? `${skinById[r.skin]?.name ?? r.skin} rod skin` : null, `${fmt(r.money as number)} D`, baitLine(r.bait)].filter(Boolean).join(' · ');

function catchCell(claim: Claim | null | undefined) {
  const f = claim && fishById[claim.fishId];
  if (!f) return h('span', { class: 'muted small' }, '');
  return h('span', { class: 'board-catch' }, h('img', { src: icons[f.id], alt: '', width: 50, height: 32 }), h('span', { class: 'muted small' }, `${displayName(f, claim!.mutations ?? [])} · ${fmtKg(claim!.kg)}`));
}

function boardRow(row: Board['top'][number], mineName: string | null | undefined) {
  return h('div', { class: `board-row ${row.name === mineName ? 'mine' : ''} ${row.rank <= 3 ? `top-${row.rank}` : ''}` },
    h('b', { class: 'rank' }, row.rank),
    h('div', { class: 'board-name' }, h('strong', { style: row.nameColor ? { color: cosmeticById[row.nameColor]?.css } : null }, raw(row.name)), row.title ? h('span', { class: 'muted small' }, titleName(row.title)) : null, catchCell(row.fish)),
    h('strong', { class: 'board-score' }, `${fmt(row.score)} D`));
}

function prizeCard() {
  const cfg = DEFAULTS;
  const top = cfg.tournamentRewardTop.map((r, i) => h('li', {}, h('b', {}, ['1st', '2nd', '3rd'][i]), ` ${prize({ ...r, title: TOURNAMENT_TITLES[i], skin: ['champion', 'runnerup', 'third'][i] })}`));
  return h('div', { class: 'titan-card' },
    h('strong', { class: 'titan-title' }, 'Prizes'),
    h('ul', { class: 'prize-list' }, top, h('li', {}, h('b', {}, 'Everyone who enters'), ` ${prize(cfg.tournamentRewardEntry)}`)));
}

function rewardCard(reward: Mine, rerender: MenuCtx['rerender']) {
  const btn: HTMLButtonElement = h('button', { class: 'btn', onclick: async () => {
    btn.disabled = true;
    const r = await tournament.claim(reward.week);
    if (r.ok) { toast(`Claimed: ${prize(r.reward!)}`); rerender(false); } else { btn.disabled = false; toast(r.error === 'claimed' ? 'Already claimed' : 'Could not claim right now. Try again soon.'); }
  } }, 'Claim prize');
  return h('div', { class: 'titan-reward' },
    h('div', {}, h('strong', {}, `You placed #${reward.rank} last week`), h('span', { class: 'muted' }, prize(reward))), btn);
}

let opened = 0;
function tournamentView(state: Save, ctx: MenuCtx) {
  if (Date.now() - opened > 5000) { opened = Date.now(); tournament.refreshBoard(true); tournament.loadMe(true); }
  const board = tournament.getBoard();
  const me = tournament.getMe();
  const root = h('div', { class: 'titan-view' });
  if (me?.reward && !state.online.claimedWeeks.includes(me.reward.week)) root.append(rewardCard(me.reward, ctx.rerender));
  if (!board) return h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'Loading the board…'));

  const name = getIdentity()?.name;
  const best = state.online.bestWeek && state.online.bestWeek.week === board.week ? state.online.bestWeek : null;
  root.append(h('div', { class: 'titan-card' },
    h('strong', { class: 'titan-title' }, 'This week\'s tournament'),
    h('p', { class: 'muted' }, 'Your best single catch of the week counts, by its sell value. It resets every Monday at 00:00 UTC, which is in ',
      h('b', { class: 'tick', 'data-until': toLocal(board.endsAt, board.serverTime) }, formatLeft(toLocal(board.endsAt, board.serverTime) - Date.now())), '.'),
    me?.rank
      ? h('p', {}, `You are #${me.rank} of ${board.entries} with ${fmt(me.score)} D.`)
      : best ? h('p', {}, `Your best so far is ${fmt(best.score)} D. ${best.sent ? '' : 'It will be sent as soon as the server is reachable.'}`)
        : h('p', { class: 'muted' }, 'No entry yet. Catch something and your best one is sent in automatically.')));

  root.append(h('h3', { class: 'section' }, `Leaderboard (${fmt(board.entries)} ${board.entries === 1 ? 'entry' : 'entries'})`),
    board.top.length ? h('div', { class: 'board' }, board.top.map((r) => boardRow(r, name))) : h('div', { class: 'empty' }, h('p', { class: 'muted' }, 'Nobody has entered yet. Be the first.')));

  if (board.lastWeek) {
    root.append(h('h3', { class: 'section' }, 'Last week\'s podium'), h('div', { class: 'board' }, board.lastWeek.top.map((r) => boardRow(r, name))));
  }
  root.append(prizeCard());
  return root;
}

registerWorldView('tournament', 'Tournament', tournamentView, { dot: () => { const w = tournament.getMe()?.reward; return !!w && !store.get().online.claimedWeeks.includes(w.week); } });
bus.on('tournament-reward', () => toast('A tournament prize is waiting. Tap Friends, then Leaders.'));
