import { titleName } from '../../shared/title-names.ts';
import { h, fmt } from './dom.ts';
import { npcs, quests } from '../data/quests.ts';
import { baitById } from '../data/bait.ts';
import { locationById } from '../data/locations.ts';
import { claimQuest, questProgress } from '../systems/actions.ts';
import { toast } from './overlays.ts';
import { audio } from '../systems/audio.ts';
import { npcPortrait } from './portraits.ts';
import type { Reward, Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';

const rewardText = (r: Reward) => [r.money ? `${fmt(r.money)} D` : null, ...Object.entries(r.bait ?? {}).map(([id, n]) => `${n} ${baitById[id].name}`), r.title ? `title "${titleName(r.title)}"` : null].filter(Boolean).join(' · ');

export function questsTab(state: Save, ctx: MenuCtx) {
  const npc = npcs.find((n) => n.loc === (locationById(state.location).npcLoc ?? state.location)) ?? npcs[0];
  const mine = quests.filter((q) => q.npc === npc.id);
  const done = mine.filter((q) => state.quests[q.id]?.claimed).length;
  const others = npcs.filter((n) => n.id !== npc.id);

  return h('div', {},
    h('div', { class: 'npc' }, npcPortrait(npc),
      h('div', {}, h('strong', {}, npc.name), h('span', { class: 'muted' }, ` · ${locationById(npc.loc).name}`), h('p', { class: 'npc-say' }, npc.greeting))),
    h('div', { class: 'head-line' }, h('span', { class: 'muted' }, `${done} of ${mine.length} quests done here. Each one reveals a page of lore in your Book.`)),
    h('div', { class: 'list stagger' }, mine.map((q) => {
      const p = questProgress(q, state);
      const claimed = !!state.quests[q.id]?.claimed;
      const action = claimed ? h('span', { class: 'badge new' }, 'Done')
        : p.done ? h('button', { class: 'btn small', onclick: () => { const r = claimQuest(q.id); if (r.ok) { audio.play('coin'); toast(`${r.lore ? `Lore unlocked: ${r.lore.title}` : 'Reward claimed'} · +${fmt(r.xpGain as number)} XP${r.leveledUp ? ` · Level ${r.level}` : ''}`); if (r.leveledUp) audio.play('level'); } else toast(r.reason); } }, 'Claim reward')
          : h('span', { class: 'badge' }, 'In progress');
      return h('div', { class: `quest ${claimed ? 'claimed' : p.done ? 'ready' : ''}` },
        h('div', { class: 'quest-head' }, h('strong', {}, q.name), action),
        h('p', { class: 'muted' }, q.text),
        h('div', { class: 'quest-foot' },
          h('span', { class: 'progress' }, h('i', { style: { width: `${(p.value / p.target) * 100}%` } })),
          h('span', { class: 'muted small' }, q.type === 'catchFish' ? (p.done ? 'Caught' : 'Not yet') : `${fmt(p.value)} / ${fmt(p.target)}`)),
        h('p', { class: 'reward' }, `Reward: ${rewardText(q.reward)}`));
    })),
    h('p', { class: 'muted pad' }, `Other fishermen: ${others.map((o) => `${o.name} (${locationById(o.loc).name})`).join(', ')}. Travel there to meet them.`));
}
