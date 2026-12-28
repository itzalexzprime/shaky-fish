import { titleName } from '../../shared/title-names.js';
import { h, raw, fmt, fmtKg } from './dom.js';
import { icons } from '../art/icons.js';
import { fishById } from '../data/fish.js';
import { baitById } from '../data/bait.js';
import { displayName } from '../systems/roll.js';
import { formatLeft } from '../systems/world.js';
import { DEFAULTS } from '../../shared/config.js';
import { TOURNAMENT_TITLES } from '../../shared/titles.js';
import { skinById } from '../data/achievements.js';
import { cosmeticById } from '../data/cosmetics.js';
import { registerWorldView, toLocal } from './tabs-world.js';
import { toast } from './overlays.js';
import { bus } from '../systems/bus.js';
import * as net from '../online/net.js';
import * as tournament from '../online/tournament.js';
import { getIdentity } from '../online/identity.js';

// World tab > Tournament: this week's board, my place, prizes, and last week's podium.
const baitLine = (bait) => Object.entries(bait ?? {}).map(([id, n]) => `${n} ${baitById[id]?.name ?? id}`).join(', ');
const prize = (r) => [r.title ? `title ${titleName(r.title)}` : null, r.skin ? `${skinById[r.skin]?.name ?? r.skin} rod skin` : null, `${fmt(r.money)} D`, baitLine(r.bait)].filter(Boolean).join(' · ');

function catchCell(claim) {
  const f = claim && fishById[claim.fishId];
  if (!f) return h('span', { class: 'muted small' }, '');
  return h('span', { class: 'board-catch' }, h('img', { src: icons[f.id], alt: '', width: 50, height: 32 }), h('span', { class: 'muted small' }, `${displayName(f, claim.mutations ?? [])} · ${fmtKg(claim.kg)}`));
}

function boardRow(row, mineName) {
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

function rewardCard(reward, rerender) {
  const btn = h('button', { class: 'btn', onclick: async () => {
    btn.disabled = true;
    const r = await tournament.claim(reward.week);
    if (r.ok) { toast(`Claimed: ${prize(r.reward)}`); rerender(false); } else { btn.disabled = false; toast(r.error === 'claimed' ? 'Already claimed' : 'Could not claim right now. Try again soon.'); }
  } }, 'Claim prize');
  return h('div', { class: 'titan-reward' },
    h('div', {}, h('strong', {}, `You placed #${reward.rank} last week`), h('span', { class: 'muted' }, prize(reward))), btn);
}

let opened = 0;
function tournamentView(state, ctx) {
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

registerWorldView('tournament', 'Tournament', tournamentView);
bus.on('tournament-reward', () => toast('A tournament prize is waiting. Open World, then Tournament.'));
