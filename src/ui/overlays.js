import { h, fmt, fmtKg } from './dom.js';
import { tierLabel } from '../data/fish.js';
import { icons } from '../art/icons.js';
import { balance } from '../data/balance.js';
import { displayName } from '../systems/roll.js';
import { mutations } from '../data/mutations.js';
import { TIER_CSS } from '../art/theme.js';
import { baitById } from '../data/bait.js';
import { claimDaily, dailyStatus } from '../systems/actions.js';
import { fishById } from '../data/fish.js';
import { materials as materialList } from '../data/crafting.js';
import { dailyRewards } from '../data/daily.js';
import { audio } from '../systems/audio.js';
import { icon } from './svg.js';
import { bus } from '../systems/bus.js';
import { inviteLink } from '../online/referral.js';
import { hasName } from '../online/identity.js';
import { copyText } from './tabs-invite.js';
import { buffText } from '../data/mastery.js';

const root = () => document.getElementById('ui');

export function toast(msg) {
  const el = h('div', { class: 'toast paper', role: 'status' }, msg);
  root().append(el);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2700);
}

export const sizeLabel = (size) => (size === 'colossal' ? 'Colossal' : size === 'giant' ? 'Giant' : size === 'tiny' ? 'Tiny' : null);

export function sizeTag(size) {
  const label = sizeLabel(size);
  return label ? h('span', { class: `tag size ${size}` }, `${label} ${size === 'colossal' ? 'x3' : size === 'giant' ? 'x1.5' : 'x0.8'}`) : null;
}

export function mutationTags(ids) {
  return ids.map((id) => {
    const m = mutations.find((x) => x.id === id);
    if (!m) return null;
    return h('span', { class: `tag ${m.kind}` }, `${m.name} ${m.mult ? `x${m.mult}` : `÷${m.div.toLocaleString('en-US')}`}`);
  });
}

function catchRow(entry) {
  const { f, item } = entry;
  return h('div', { class: `catch-row tier-${f.tier}` },
    h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }),
    h('div', { class: 'catch-info' },
      h('strong', {}, displayName(f, item.mutations)),
      h('span', { class: 'tier-chip' }, `${tierLabel(f)} · ${fmtKg(item.kg)}`),
      h('span', { class: 'tags' }, sizeTag(item.size), mutationTags(item.mutations))),
    h('div', { class: 'price' }, `${fmt(item.price)} D`));
}

// Flat rays behind the fish: a drawn moment, not a glow.
function rays(color) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-100 -100 200 200');
  svg.setAttribute('class', 'rays');
  svg.style.color = color;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = a + 0.14;
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', `M0 0L${Math.cos(a) * 100} ${Math.sin(a) * 100}L${Math.cos(b) * 100} ${Math.sin(b) * 100}Z`);
    p.setAttribute('fill', 'currentColor');
    svg.append(p);
  }
  return svg;
}

function confetti(colors, count) {
  const wrap = h('div', { class: 'confetti' });
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 140 + Math.random() * 220;
    const p = h('i', {});
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--x', `${Math.cos(a) * dist}px`);
    p.style.setProperty('--y', `${Math.sin(a) * dist * 0.7 + 120}px`);
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    p.style.setProperty('--d', `${Math.random() * 180}ms`);
    wrap.append(p);
  }
  return wrap;
}

// Shows the catch card. Resolves when the player closes it.
export function showCatch(main, bonuses = []) {
  return new Promise((resolve) => {
    const ui = root();
    const notes = [];
    if (main.firstCatch) notes.push(h('span', { class: 'badge new' }, 'New in your book'));
    if (main.newBest) notes.push(h('span', { class: 'badge new' }, 'New best weight'));
    for (const [id, n] of Object.entries(main.drops ?? {})) notes.push(h('span', { class: 'badge new' }, `+${n} ${materialList.find((m) => m.id === id)?.name ?? id}`));
    if (main.item.size === 'giant') notes.push(h('span', { class: 'badge new' }, 'Giant catch'));
    if (main.item.size === 'colossal') notes.push(h('span', { class: 'badge new' }, 'Colossal catch'));
    (main.achievements ?? []).forEach((a) => notes.push(h('span', { class: 'badge new' }, `Achievement: ${a.name}`)));
    (main.unlockedRods ?? []).forEach((r) => notes.push(h('span', { class: 'badge new' }, `${r.name} unlocked`)));
    const tierColor = TIER_CSS[main.f.tier];

    const dismiss = () => {
      card.classList.add('out'); veil.classList.add('out');
      setTimeout(() => { card.remove(); veil.remove(); document.querySelector('.confetti')?.remove(); resolve(); }, 170);
    };
    const close = h('button', { class: 'btn big', onclick: dismiss }, 'Keep fishing');
    const share = h('button', { class: 'btn small ghost', onclick: async () => {
      const link = inviteLink();
      const text = `I just caught ${displayName(main.f, main.item.mutations)} (${fmtKg(main.item.kg)}) worth ${fmt(main.item.price)} D in Shaky Fish! Come fish with me: ${link}`;
      toast((await copyText(text)) ? (hasName() ? 'Copied. Paste it to a friend' : 'Copied. Choose a display name in World so your invites count') : 'Could not copy');
    } }, 'Share your catch');
    const card = h('div', { class: `modal catch-card tier-${main.f.tier}`, role: 'dialog', 'aria-label': 'You caught a fish' },
      rays(tierColor),
      h('h2', {}, 'You caught'),
      h('div', { class: 'hero-wrap' }, h('img', { class: 'hero-fish', src: icons[main.f.id], alt: main.f.name })),
      h('h3', {}, displayName(main.f, main.item.mutations)),
      h('p', { class: 'sub muted' }, `${tierLabel(main.f)} · ${fmtKg(main.item.kg)}`),
      h('p', { class: 'tags center sub' }, sizeTag(main.item.size), mutationTags(main.item.mutations)),
      h('p', { class: 'price big' }, `Worth ${fmt(main.item.price)} D`),
      main.globalLeft ? h('p', { class: 'xp-line' }, `${fmt(main.globalLeft.left)} left in the whole world`) : null,
      h('p', { class: 'xp-line' }, `+${fmt(main.xpGain)} XP`, main.leveledUp ? `  ·  Level ${main.level}` : ''),
      main.mastery?.streak >= 2 ? h('p', { class: 'xp-line' }, `Streak ${main.mastery.streak}`) : null,
      h('div', { class: 'row center gap' }, notes),
      ...bonuses.map((b) => h('div', { class: 'bonus' }, h('p', { class: 'muted center' }, 'Your rod found a bonus fish'), catchRow(b))),
      h('p', { class: 'sub muted' }, main.f.desc),
      share,
      close);
    const veil = h('div', { class: 'veil' });
    ui.append(veil, card);
    if (main.f.tier >= 2 || main.firstCatch) ui.append(confetti([tierColor, '#f2b84b', '#9bb86b', '#ede9e0', '#3f7f8c'], 18 + main.f.tier * 6));
    setTimeout(() => close.focus(), 800);
  });
}

// ---------------- junk and treasure ----------------
const chestArt = (kind) => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 80'); svg.setAttribute('class', 'hero-fish'); svg.setAttribute('aria-hidden', 'true');
  const add = (tag, a) => { const e = document.createElementNS(ns, tag); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); svg.append(e); };
  if (kind === 'treasure') {
    add('rect', { x: 18, y: 34, width: 84, height: 38, rx: 6, fill: '#8a5a3c' });
    add('path', { d: 'M18 40a42 26 0 0 1 84 0z', fill: '#a56f4c' });
    add('rect', { x: 18, y: 44, width: 84, height: 8, fill: '#f2b84b' });
    add('rect', { x: 54, y: 40, width: 12, height: 18, rx: 2, fill: '#ede9e0' });
  } else {
    add('ellipse', { cx: 60, cy: 52, rx: 40, ry: 18, fill: '#6b7a58' });
    add('rect', { x: 36, y: 22, width: 22, height: 34, rx: 6, fill: '#8a5a3c' });
    add('rect', { x: 36, y: 46, width: 40, height: 14, rx: 6, fill: '#6b4a36' });
    add('circle', { cx: 80, cy: 34, r: 8, fill: '#c8553d' });
  }
  return svg;
};

const baitLine = (bait) => Object.entries(bait ?? {}).filter(([, n]) => n > 0).map(([id, n]) => `+${n} ${baitById[id]?.name ?? id}`).join(', ');

export function showJunk(result) {
  return new Promise((resolve) => {
    const treasureFound = result.kind === 'treasure';
    bus.emit('menu', true);
    const dismiss = () => { card.classList.add('out'); veil.classList.add('out'); document.querySelector('.confetti')?.remove(); setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); resolve(); }, 170); };
    const close = h('button', { class: 'btn big', onclick: dismiss }, 'Keep fishing');
    const card = h('div', { class: `modal catch-card ${treasureFound ? 'tier-4' : 'tier-0'}`, role: 'dialog', 'aria-label': treasureFound ? 'Treasure' : 'Junk' },
      h('h2', {}, treasureFound ? 'You found treasure' : 'You pulled up'),
      h('div', { class: 'hero-wrap' }, chestArt(result.kind)),
      h('h3', {}, result.item.name),
      h('p', { class: 'sub muted' }, result.item.desc),
      treasureFound
        ? h('p', { class: 'price big' }, `+${fmt(result.money)} D`)
        : h('p', { class: 'price big' }, `Worth ${fmt(result.item.price)} D`),
      treasureFound && baitLine(result.bait) ? h('p', { class: 'xp-line' }, baitLine(result.bait)) : null,
      h('div', { class: 'row center gap' }, (result.achievements ?? []).map((a) => h('span', { class: 'badge new' }, `Achievement: ${a.name}`))),
      !treasureFound ? h('p', { class: 'sub muted' }, 'Sell it from your bag.') : null,
      close);
    const veil = h('div', { class: 'veil' });
    root().append(veil, card);
    if (treasureFound) root().append(confetti(['#f2b84b', '#fff0b8', '#9bb86b', '#ede9e0'], 30));
    setTimeout(() => close.focus(), 700);
  });
}

// ---------------- daily reward ----------------
export function showDaily() {
  const status = dailyStatus();
  if (!status.available) return Promise.resolve(false);
  return new Promise((resolve) => {
    audio.play('gift');
    const rewardText = (r) => [`${fmt(r.money)} D`, baitLine(r.bait), r.mutation ? 'a mutation surprise' : null].filter(Boolean).join(' · ');
    const pips = h('div', { class: 'daily-pips' }, dailyRewards.map((r) => h('div', { class: `pip ${r.day < status.day ? 'past' : r.day === status.day ? 'today' : ''}` }, h('b', {}, r.day), h('span', {}, r.day === 7 ? 'big' : ''))));
    const body = h('div', { class: 'daily-body' },
      h('p', { class: 'muted center' }, `Day ${status.day} of your streak`),
      pips,
      h('p', { class: 'price big' }, rewardText(status.reward)),
      h('p', { class: 'muted center' }, 'Come back tomorrow to keep the streak going. Day 7 includes a mutation surprise.'));
    const claimBtn = h('button', { class: 'btn big', onclick: claim }, 'Claim reward');
    const card = h('div', { class: 'modal catch-card daily', role: 'dialog', 'aria-label': 'Daily reward' }, h('h2', {}, 'Daily reward'), h('div', { class: 'hero-wrap gift' }, icon('gift', 64)), body, claimBtn);
    const veil = h('div', { class: 'veil' });
    bus.emit('menu', true);
    function close() { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); resolve(true); }, 170); }
    function claim() {
      const res = claimDaily();
      audio.play('coin');
      if (!res.ok) return close();
      body.replaceChildren(...[
        h('p', { class: 'price big' }, `+${rewardText(res.reward)}`),
        res.surprise ? h('div', { class: `catch-row tier-${fishById[res.surprise.fishId].tier}` }, h('img', { src: icons[res.surprise.fishId], alt: '', width: 100, height: 64 }), h('div', { class: 'catch-info' }, h('strong', {}, displayName(fishById[res.surprise.fishId], res.surprise.mutations)), h('span', { class: 'tags' }, mutationTags(res.surprise.mutations))), h('div', { class: 'price' }, `${fmt(res.surprise.price)} D`)) : null,
        res.surprise ? h('p', { class: 'muted center' }, 'A mutation surprise was added to your bag.') : null].filter(Boolean)); // null placeholders would be shown as the word "null"
      claimBtn.textContent = 'Nice';
      claimBtn.onclick = close;
    }
    root().append(veil, card);
    setTimeout(() => claimBtn.focus(), 600);
  });
}

// The one big moment of Mastery: the last quest is done, the rod turns gold and shows what it rolled. Resolves when closed.
export function showMasteryDone(rod, buff) {
  return new Promise((resolve) => {
    const ui = root();
    const dismiss = () => {
      card.classList.add('out'); veil.classList.add('out');
      setTimeout(() => { card.remove(); veil.remove(); document.querySelector('.confetti')?.remove(); resolve(); }, 170);
    };
    const close = h('button', { class: 'btn big', onclick: dismiss }, 'Keep fishing');
    const card = h('div', { class: 'modal mastery-card', role: 'dialog', 'aria-label': `${rod.name} mastered` },
      h('h2', {}, `${rod.name} mastered`),
      h('p', { class: 'muted center' }, 'The rod is gold now, and it rolled one buff'),
      h('p', { class: 'price big buff-line' }, buffText(buff)),
      h('p', { class: 'sub muted center' }, 'Not what you wanted? Redo mastery in the Rods tab for new quests and a new roll.'),
      close);
    const veil = h('div', { class: 'veil' });
    ui.append(veil, card, confetti(['#f2b84b', '#c9a23a', '#fff0b8', '#ede9e0'], 30));
    audio.play('rare');
    setTimeout(() => close.focus(), 600);
  });
}
