import { h, fmt } from './dom.js';
import { questText, buffText } from '../data/mastery.js';
import { entryOf, redo } from '../systems/mastery.js';
import { toast } from './overlays.js';

// The Mastery part of a rod card: its quests, then (once they are done) the buff it rolled and a way to start over.
// Starting over loses the buff, so the button first asks. The question survives the menu redrawing itself.
let asking = null; // the rod whose "start over?" question is open

function questRow(q) {
  const done = q.progress >= q.n;
  const pct = Math.min(100, (q.progress / q.n) * 100);
  return h('div', { class: `mq ${done ? 'done' : ''}` },
    h('span', {}, questText(q)),
    h('b', {}, done ? 'Done' : `${fmt(q.progress)} / ${fmt(q.n)}`),
    h('span', { class: 'progress' }, h('i', { style: { width: `${pct}%` } })));
}

function redoControls(rod, entry) {
  const box = h('div', { class: 'mastery-actions' });
  const show = (open) => {
    asking = open ? rod.id : null;
    box.replaceChildren(...(open
      ? [h('span', { class: 'muted' }, entry.status === 'mastered' ? `This takes away ${buffText(entry.buff)} and the golden skin.` : 'This clears your progress and picks new quests.'),
        h('button', { class: 'btn small', onclick: () => { asking = null; redo(rod.id); toast(`${rod.name}: new quests`); } }, 'Start over'),
        h('button', { class: 'btn small ghost', onclick: () => show(false) }, 'Keep it')]
      : [h('button', { class: 'btn small ghost', onclick: () => show(true) }, 'Redo mastery')]));
  };
  show(asking === rod.id);
  return box;
}

export function masterySection(rod, state) {
  if (!state.ownedRods.includes(rod.id)) return null;
  const entry = entryOf(rod.id);
  const mastered = entry?.status === 'mastered';
  const streak = state.mastery.streak;
  const done = entry && !mastered ? entry.quests.filter((q) => q.progress >= q.n).length : 0;
  const status = mastered ? h('span', { class: 'badge new' }, 'Mastered')
    : entry ? h('span', { class: 'muted' }, `${done} of ${entry.quests.length} done`)
      : h('span', { class: 'muted' }, 'Not started');
  return h('div', { class: `mastery ${mastered ? 'mastered' : ''}` },
    h('div', { class: 'mastery-head' }, h('strong', {}, 'Mastery'), status),
    mastered ? h('p', { class: 'buff' }, buffText(entry.buff)) : null,
    entry && !mastered ? h('div', { class: 'mqs' }, entry.quests.map(questRow)) : null,
    !entry ? h('p', { class: 'muted' }, 'Fish with this rod to get its quests.') : null,
    streak.rod === rod.id && streak.n >= 2 ? h('p', { class: 'muted' }, `Streak ${streak.n} · best ${streak.best}`) : null,
    entry ? redoControls(rod, entry) : null);
}
