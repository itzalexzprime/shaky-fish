import { titleName } from '../../shared/title-names.ts';
import { h, raw, fmt } from './dom.ts';
import { bus } from '../systems/bus.ts';
import { store } from '../systems/store.ts';
import { formatLeft } from '../systems/world.ts';
import { registerWorldView, toLocal } from './tabs-world.ts';
import { toast } from './overlays.ts';
import { openMenu } from './menus-bridge.ts';
import { hasName } from '../online/identity.ts';
import * as net from '../online/net.ts';
import * as titan from '../online/titan.ts';
import type { Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
import type { World } from './tabs-world.ts';
type TitanReward = NonNullable<NonNullable<ReturnType<typeof titan.getMe>>['reward']>;

// World tab > Sea Titan: the shared wake meter, the fight, and the reward.
const until = (serverMs: number) => h('b', { class: 'tick', 'data-until': toLocal(serverMs) }, formatLeft(toLocal(serverMs) - Date.now()));
const meter = (pct: number, tone = '') => h('span', { class: `progress wide ${tone}` }, h('i', { style: { width: `${Math.max(0, Math.min(100, pct))}%` } }));

function rewardCard(reward: TitanReward, rerender: MenuCtx['rerender']) {
  const claimBtn: HTMLButtonElement = h('button', { class: 'btn', onclick: async () => {
    claimBtn.disabled = true;
    const r = await titan.claim(reward.cycle);
    if (r.ok) { toast(`Claimed: ${fmt(r.reward!.money as number)} D and ${r.reward!.scales} Titan Scales`); rerender(false); }
    else { claimBtn.disabled = false; toast(r.error === 'claimed' ? 'Already claimed' : 'Could not claim right now. Try again soon.'); }
  } }, 'Claim reward');
  return h('div', { class: 'titan-reward' },
    h('div', {},
      h('strong', {}, 'Your reward is ready'),
      h('span', { class: 'muted' }, `${fmt(reward.money as number)} D · ${reward.scales} Titan Scales${reward.titles?.length ? ` · ${reward.titles.map(titleName).join(' · ')}` : ''}`)),
    claimBtn);
}

function titanView(state: Save, ctx: MenuCtx, world: World) {
  const { wake, boss } = world;
  const me = titan.getMe();
  const root = h('div', { class: 'titan-view' });
  const scales = state.materials?.titanScale ?? 0;

  if (me?.reward && !state.online.claimedBoss.includes(me.reward.cycle)) root.append(rewardCard(me.reward, ctx.rerender));

  const active = boss.status === 'active';
  const settling = boss.status === 'settling';

  if (active || settling) {
    const pct = (boss.hp / boss.maxHp) * 100;
    root.append(h('div', { class: 'titan-card live' },
      h('strong', { class: 'titan-title' }, settling ? 'The Sea Titan is falling…' : 'The Sea Titan is awake'),
      meter(pct, 'danger'),
      h('div', { class: 'row between muted' }, h('span', {}, `${fmt(boss.hp)} / ${fmt(boss.maxHp)} health`), h('span', {}, `${fmt(boss.joined)} fighting`)),
      active ? h('div', { class: 'muted' }, 'It sinks back in ', until(boss.endsAt), ' if nobody finishes it.') : null,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn', disabled: !active || !hasName(), onclick: () => { openMenu(null); bus.emit('titan-start', {}); } }, me?.myDamage ? 'Keep fighting' : 'Join the fight'),
        !hasName() ? h('span', { class: 'muted small' }, 'Pick a display name first.') : me?.myDamage ? h('span', { class: 'muted small' }, `Your damage: ${fmt(me.myDamage)}`) : null)));
  } else {
    const pct = (wake.value / wake.capacity) * 100;
    const cooling = wake.cooldownUntil && toLocal(wake.cooldownUntil) > Date.now();
    root.append(h('div', { class: 'titan-card' },
      h('strong', { class: 'titan-title' }, 'The wake'),
      meter(pct),
      h('div', { class: 'row between muted' }, h('span', {}, `${fmt(wake.value)} / ${fmt(wake.capacity)}`), cooling ? h('span', {}, 'The sea settles for ', until(wake.cooldownUntil)) : h('span', {}, 'Every catch by every player adds to it')),
      h('p', { class: 'muted' }, 'When the wake is full, the Sea Titan wakes and everyone can fight it together. Everyone who joins is rewarded.')));
    if (boss.endedAt) {
      const names = boss.winners.map((w) => w.name);
      root.append(h('div', { class: 'titan-card past' },
        h('strong', {}, boss.status === 'defeated' ? 'The last Titan was defeated' : 'The last Titan sank back unbeaten'),
        boss.status === 'defeated' && names.length ? h('span', { class: 'muted' }, `Final catch by ${names.join(' and ')}`) : null));
    }
  }

  if (boss.top?.length && (active || settling || boss.endedAt)) {
    root.append(h('h3', { class: 'section' }, 'Top damage'),
      h('div', { class: 'list' }, boss.top.map((t, i) => h('div', { class: 'feed-row' }, h('span', {}, raw(`${i + 1}. ${t.name}`)), h('strong', {}, fmt(t.damage))))));
  }

  root.append(h('div', { class: 'titan-scales muted' }, `Titan Scales owned: ${fmt(scales)}. A rare material, kept for something special later.`));
  return root;
}

registerWorldView('titan', 'Sea Titan', titanView);

bus.on('titan-reward', () => toast('Your Sea Titan reward is ready. Tap Map, World, then Sea Titan.'));
bus.on<{ kind: string }[]>('announce', (items) => { if (items.some((i) => i.kind === 'boss')) titan.loadMe(true); });
