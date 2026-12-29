import { h, fmt } from './dom.ts';
import { relics, relicGroups } from '../data/relics.ts';
import { enchants, enchantGroups, enchantById } from '../data/enchants.ts';
import { rodById } from '../data/rods.ts';
import { fishById } from '../data/fish.ts';
import { displayName } from '../systems/roll.ts';
import { mutations } from '../data/mutations.ts';
import { enchantStatus, applyEnchant, MACHINE, machineAccess, machineCost, useMachine, ELEVATOR } from '../systems/magic.ts';
import { toast } from './overlays.ts';
import type { BagFish, Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
import type { On } from './dom.ts';
import type { Relic } from '../data/relics.ts';
import type { Mutation } from '../../shared/types.ts';

// The Magic tab: relics you found, the enchant table (only at Owl's Land) and the Mutation Machine.
let pickedRod: string | null = null;

function relicsSection(state: Save) {
  return h('section', { class: 'magic-sec' },
    h('h3', {}, 'Relics'),
    h('p', { class: 'muted' }, 'Found while fishing. Spend them on enchants at the table in Owl’s Land.'),
    h('div', { class: 'relic-row' }, relics.map((r) => h('div', { class: 'relic', title: r.text },
      h('strong', {}, fmt(state.relics[r.id] ?? 0)), h('span', {}, r.name), h('small', { class: 'muted' }, relicGroups.find((g) => g.id === r.group)!.label)))));
}

function enchantSection(state: Save, ctx: MenuCtx) {
  const here = state.location === 'owl';
  const owned = state.ownedRods.map((id) => rodById(id));
  if (!owned.some((r) => r.id === pickedRod)) pickedRod = state.rod;
  const rod = rodById(pickedRod);
  const current = state.enchants[pickedRod as string];
  const rodPick = h('select', { class: 'rod-pick', 'aria-label': 'Rod to enchant', onchange: (e: On<HTMLSelectElement>) => { pickedRod = e.target.value; ctx.rerender(false); } },
    owned.map((r) => h('option', { value: r.id, selected: r.id === pickedRod }, `${r.name}${state.enchants[r.id] ? ` (${enchantById[state.enchants[r.id]].name})` : ''}`)));
  const body = !here
    ? h('p', { class: 'muted' }, `The enchant table is in Owl’s Land. It opens at night, by elevator (${fmt(ELEVATOR.token)} D a ride, or ${fmt(ELEVATOR.pass)} D for unlimited rides).`)
    : h('div', {},
      h('p', { class: 'muted' }, 'A rod holds one enchant. A new enchant replaces the old one, and the old one is lost.'),
      h('div', { class: 'row gap' }, rodPick, h('span', { class: 'muted' }, current ? `Now: ${enchantById[current].name}` : 'No enchant yet')),
      ...enchantGroups.map((g) => {
        const list = enchants.filter((e) => e.group === g.id);
        return h('div', { class: 'ench-group' }, h('h4', {}, g.label),
          h('div', { class: 'list' }, list.map((e) => {
            const st = enchantStatus(state, rod.id, e.id);
            const price = [...Object.entries(e.cost).map(([id, n]) => `${n} ${(relics.find((r) => r.id === id) as Relic).name}`), `${fmt(e.money)} D`].join(' + ');
            const go = () => {
              if (current && !window.confirm(`Replace ${enchantById[current].name} on ${rod.name} with ${e.name}? The old enchant is lost.`)) return;
              const r = applyEnchant(rod.id, e.id);
              toast(r.ok ? `${rod.name} is now ${e.name}` : r.reason);
            };
            return h('div', { class: `rod-card ${current === e.id ? 'equipped' : ''}` },
              h('div', { class: 'rod-head' }, h('strong', {}, e.name), h('span', { class: 'muted' }, e.text)),
              h('div', { class: 'rod-foot' }, h('span', { class: 'muted' }, price),
                current === e.id ? h('span', { class: 'badge new' }, 'On this rod')
                  : h('button', { class: `btn small ${st.ok ? '' : 'busy'}`, title: st.ok ? '' : st.reason, onclick: st.ok ? go : () => toast(st.reason) }, st.replaces ? 'Replace' : 'Enchant')));
          })));
      }));
  return h('section', { class: 'magic-sec' }, h('h3', {}, 'Enchant table'), body);
}

function machineSection(state: Save) {
  const acc = machineAccess(state);
  const fishItems = state.bag.filter((i) => i.fishId && !fishById[i.fishId].secret) as BagFish[];
  const body = !acc.ok ? h('p', { class: 'muted' }, `Locked. ${acc.reason}.`)
    : !fishItems.length ? h('p', { class: 'muted' }, 'Your bag has no fish to put in.')
      : h('div', { class: 'list' }, fishItems.slice(0, 40).map((i) => {
        const full = i.mutations.length >= MACHINE.maxMutations;
        const cost = machineCost(i);
        return h('div', { class: 'rod-card' },
          h('div', { class: 'rod-head' }, h('strong', {}, displayName(fishById[i.fishId], i.mutations)), h('span', { class: 'muted' }, `Worth ${fmt(i.price)} D`)),
          h('div', { class: 'rod-foot' }, h('span', { class: 'muted' }, full ? 'Cannot hold more mutations' : `Costs ${fmt(cost)} D`),
            h('button', { class: `btn small ${full || state.money < cost ? 'busy' : ''}`, onclick: () => {
              const r = useMachine(i.uid);
              if (!r.ok) return toast(r.reason);
              const m = mutations.find((x) => x.id === r.mutation) as Mutation;
              toast(`${m.name}! ${r.bad ? 'That one is bad luck.' : 'Nice.'} Now worth ${fmt(r.after)} D`);
            } }, 'Put it in')));
      }));
  return h('section', { class: 'magic-sec' }, h('h3', {}, 'Mutation Machine'),
    h('p', { class: 'muted' }, `Adds one random mutation to a fish for about ${Math.round(MACHINE.costShare * 100)}% of its value. Usually good, sometimes bad. A fish holds up to ${MACHINE.maxMutations}.`), body);
}

export function magicTab(state: Save, ctx: MenuCtx) {
  return h('div', { class: 'magic' }, relicsSection(state), enchantSection(state, ctx), machineSection(state));
}
