import { titleName } from '../../shared/title-names.ts';
import { h } from './dom.ts';
import { icon } from './svg.ts';
import { bus } from '../systems/bus.ts';
import { run, serverNow, isActive, countdown } from '../systems/christmas.ts';
import * as quests from '../systems/advent.ts';
import { opensAt } from '../../shared/advent.ts';
import { XMAS } from '../../shared/christmas.ts';
import { claimDoor } from '../online/advent.ts';
import { cosmeticById } from '../data/cosmetics.ts';
import { skinById } from '../data/achievements.ts';
import { baitById } from '../data/bait.ts';
import { relicById } from '../data/relics.ts';
import { rodById } from '../data/rods.ts';
import { balance } from '../data/balance.ts';
import { registerWorldView } from './tabs-world.ts';
import { toast } from './overlays.ts';
import { audio } from '../systems/audio.ts';
import type { MenuCtx } from './menus-bridge.ts';

// World tab > Advent: 15 doors, one more each day of the Christmas Event.
let chosen: number | null = null; // door shown below the grid

const FESTIVE = ['tree', 'snowflake', 'gift', 'snowflake', 'tree']; // a different little picture per door

export function rewardLines(door: number) {
  const r = quests.REWARDS[door];
  return [
    ...(r.server ?? []).map((g) => (g.kind === 'relic' ? `${g.count} ${relicById[g.relicId as string].name}` : g.kind === 'rod' ? rodById(g.rodId).name : `A ${balance.tiers[g.tier as number]} Frozen Spikes fish`)),
    ...(r.titles ?? []).map((t) => `Title "${titleName(t)}"`),
    ...(r.skins ?? []).map((id) => `${skinById[id].name} rod skin`),
    ...(r.cosmetics ?? []).map((id) => cosmeticById[id].name),
    ...Object.entries(r.bait ?? {}).map(([id, n]) => `${n} ${baitById[id].name}`),
  ];
}

const rewardIcon = (door: number) => {
  const r = quests.REWARDS[door];
  return r.server ? 'gift' : r.titles ? 'scroll' : r.skins ? 'rod' : 'snowflake';
};

function bar(label: string, g: { value: number; target: number }) {
  return h('div', { class: 'door-progress' },
    label ? h('span', { class: 'muted small' }, label) : null,
    h('span', { class: 'progress wide' }, h('i', { style: { width: `${(g.value / g.target) * 100}%` } })),
    h('b', {}, `${g.value}/${g.target}`));
}

function detail(door: number, ctx: MenuCtx) {
  const d = quests.DOORS[door - 1];
  const status = quests.doorStatus(door);
  const p = quests.runState().doors[door];
  const g = quests.progressOf(d, p);
  const altLabel = d.spare ? 'Or catch fish in Frozen Spikes' : 'Or catch any fish';
  const claim: HTMLButtonElement = h('button', { class: 'btn', onclick: async () => {
    claim.disabled = true;
    const r = await claimDoor(door);
    if (r.ok) { audio.play('gift'); toast(`Door ${door}: ${(r.lines as string[]).join(', ')}`); } else toast(r.reason);
    ctx.rerender(false);
  } }, 'Claim');
  return h('div', { class: 'door-detail' },
    h('strong', {}, `Door ${door}`),
    status === 'locked'
      ? h('p', { class: 'muted' }, opensAt(run()!, door) < run()!.endTime ? `Opens in ${countdown(Math.max(0, opensAt(run()!, door) - serverNow()))}` : 'The event ends before this door would open')
      : h('p', {}, quests.questText(d, p)),
    status === 'open' || status === 'ready' ? bar('', g) : null,
    (status === 'open' || status === 'ready') && g.alt ? bar(altLabel, g.alt) : null,
    h('p', { class: 'muted small' }, `Reward: ${rewardLines(door).join(', ')}`),
    status === 'ready' ? claim : status === 'claimed' ? h('span', { class: 'badge new' }, 'Claimed') : status === 'closed' ? h('span', { class: 'badge' }, 'Closed') : null);
}

function adventView(state: unknown, ctx: MenuCtx) {
  quests.tick();
  if (!quests.visible()) return h('div', { class: 'empty' }, h('h3', {}, 'No calendar right now'), h('p', { class: 'muted' }, 'The Advent calendar opens with the Christmas Event.'));
  const now = serverNow();
  const x = run()!;
  const statuses = quests.DOORS.map((d) => quests.doorStatus(d.door));
  const next = quests.DOORS.find((d) => opensAt(x, d.door) > now && opensAt(x, d.door) < x.endTime);
  const today = isActive() ? quests.DOORS.filter((d) => opensAt(x, d.door) <= now).length : 0; // the newest door
  if (chosen == null) chosen = statuses.indexOf('ready') + 1 || today || 1;
  const grid = h('div', { class: 'door-grid' }, quests.DOORS.map((d, i) => {
    const status = statuses[i];
    const art = status === 'locked' || status === 'closed' ? 'lock' : status === 'claimed' ? rewardIcon(d.door) : FESTIVE[i % FESTIVE.length];
    const note = status === 'locked' && opensAt(x, d.door) < x.endTime ? `in ${countdown(opensAt(x, d.door) - now).split(' ')[0]}` : status === 'ready' ? 'Ready!' : status === 'claimed' ? 'Claimed' : '';
    return h('button', { class: `door ${status} ${d.door === today ? 'today' : ''} ${d.door === chosen ? 'picked' : ''}`, 'aria-label': `Door ${d.door}, ${status}`, onclick: () => { chosen = d.door; ctx.rerender(false); } },
      h('b', {}, d.door), icon(art, 22), h('span', {}, note));
  }));
  return h('div', { class: 'advent' },
    h('p', { class: 'muted pad' }, next ? `Next door opens in ${countdown(opensAt(x, next.door) - now)}.` : isActive() ? 'Every door of this run is open.' : `The event is over. Open doors can be claimed for ${countdown(x.endTime + XMAS.claimGraceMs - now)} more.`),
    grid,
    detail(chosen, ctx));
}

registerWorldView('advent', 'Advent', adventView, { offline: true, dot: () => quests.anyReady(), shown: quests.visible }); // only during the event and its catch-up days

bus.on('advent-ready', () => toast('An Advent door is ready. Open World, then Advent'));
