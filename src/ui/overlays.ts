import { h, fmt, fmtKg, setText } from './dom.ts';
import { tierLabel } from '../data/fish.ts';
import { icons } from '../art/icons.ts';
import { balance } from '../data/balance.ts';
import { displayName } from '../systems/roll.ts';
import { mutations } from '../data/mutations.ts';
import { TIER_CSS } from '../art/theme.ts';
import { baitById } from '../data/bait.ts';
import { claimDaily, dailyStatus } from '../systems/actions.ts';
import { fishById } from '../data/fish.ts';
import { materials as materialList } from '../data/crafting.ts';
import { dailyRewards } from '../data/daily.ts';
import { audio } from '../systems/audio.ts';
import { icon } from './svg.ts';
import { itemPic, rodPic } from '../art/sheets.ts';
import { bus } from '../systems/bus.ts';
import { inviteLink } from '../online/referral.ts';
import { hasName } from '../online/identity.ts';
import { copyText } from './tabs-invite.ts';
import { buffText } from '../data/mastery.ts';
import type { Child } from './dom.ts';
import type { BagFish, Buff, Counts, Fish, Rod, Size } from '../../shared/types.ts';
import type { DailyReward } from '../data/daily.ts';
// What the catch card needs to know about one catch.
export interface CatchShown {
  f: Fish; item: BagFish; xpGain: number; firstCatch?: boolean; newBest?: boolean; drops?: Counts; achievements?: { name: string }[]; unlockedRods?: { name: string }[];
  globalLeft?: { left: number } | null; leveledUp?: boolean; level?: number; mastery?: { streak: number } | null;
}
export interface JunkShown { kind: string; item: { id: string; name: string; desc: string; price?: number }; money?: number; bait?: Counts; achievements?: { name: string }[] }

const root = () => (document.getElementById('ui') as HTMLElement);

// A short message. While a card is open it waits, so it never lies over what the card says; now: it is about the card itself.
export function toast(msg: Child, { now = false }: { now?: boolean } = {}): void {
  if (!now && document.querySelector('.catch-card, .mastery-card')) { setTimeout(() => toast(msg), 400); return; }
  document.querySelectorAll('.toast').forEach((t) => t.remove()); // one at a time: two would lie on top of each other
  const el = h('div', { class: `toast paper ${now ? 'now' : ''}`, role: 'status' }, msg);
  root().append(el);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2700);
}

export const sizeLabel = (size: Size | null | undefined) => (size === 'colossal' ? 'Colossal' : size === 'giant' ? 'Giant' : size === 'tiny' ? 'Tiny' : null);

export function sizeTag(size: Size | null | undefined) {
  const label = sizeLabel(size);
  return label ? h('span', { class: `tag size ${size}` }, `${label} ${size === 'colossal' ? 'x3' : size === 'giant' ? 'x1.5' : 'x0.8'}`) : null;
}

export function mutationTags(ids: string[]) {
  return ids.map((id) => {
    const m = mutations.find((x) => x.id === id);
    if (!m) return null;
    return h('span', { class: `tag ${m.kind}` }, `${m.name} ${m.mult ? `x${m.mult}` : `÷${m.div!.toLocaleString('en-US')}`}`);
  });
}

function catchRow(entry: CatchShown) {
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
function rays(color: string) {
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

function confetti(colors: string[], count: number) {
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
export function showCatch(main: CatchShown, bonuses: CatchShown[] = []) {
  return new Promise<void>((resolve) => {
    const ui = root();
    const notes: HTMLElement[] = [];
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
      toast((await copyText(text)) ? (hasName() ? 'Copied. Paste it to a friend' : 'Copied. Choose a display name in World so your invites count') : 'Could not copy', { now: true });
    } }, 'Share your catch');
    const card = h('div', { class: `modal catch-card split tier-${main.f.tier}`, role: 'dialog', 'aria-label': 'You caught a fish' },
      rays(tierColor),
      h('div', { class: 'hero-wrap' }, h('img', { class: 'hero-fish', src: icons[main.f.id], alt: main.f.name })),
      h('div', { class: 'card-info' },
      h('h2', {}, 'You caught'),
      h('h3', {}, displayName(main.f, main.item.mutations)),
      h('p', { class: 'sub muted' }, `${tierLabel(main.f)} · ${fmtKg(main.item.kg)}`),
      h('p', { class: 'tags center sub' }, sizeTag(main.item.size), mutationTags(main.item.mutations)),
      h('p', { class: 'price big' }, `Worth ${fmt(main.item.price)} D`),
      main.globalLeft ? h('p', { class: 'xp-line' }, `${fmt(main.globalLeft.left)} left in the whole world`) : null,
      h('p', { class: 'xp-line' }, `+${fmt(main.xpGain)} XP`, main.leveledUp ? `  ·  Level ${main.level}` : ''),
      (main.mastery?.streak as number) >= 2 ? h('p', { class: 'xp-line' }, `Streak ${main.mastery!.streak}`) : null,
      h('div', { class: 'row center gap' }, notes),
      h('p', { class: 'sub muted' }, main.f.desc),
      ...bonuses.map((b) => h('div', { class: 'bonus' }, h('p', { class: 'muted center' }, 'Your rod found a bonus fish'), catchRow(b)))),
      h('div', { class: 'card-foot' }, share, close));
    const veil = h('div', { class: 'veil' });
    ui.append(veil, card);
    if (main.f.tier >= 2 || main.firstCatch) ui.append(confetti([tierColor, '#f2b84b', '#9bb86b', '#ede9e0', '#3f7f8c'], 18 + main.f.tier * 6));
    setTimeout(() => close.focus(), 800);
  });
}

// ---------------- junk and treasure ----------------
const baitLine = (bait?: Counts) => Object.entries(bait ?? {}).filter(([, n]) => n > 0).map(([id, n]) => `+${n} ${baitById[id]?.name ?? id}`).join(', ');

export function showJunk(result: JunkShown) {
  return new Promise<void>((resolve) => {
    const treasureFound = result.kind === 'treasure';
    bus.emit('menu', true);
    const dismiss = () => { card.classList.add('out'); veil.classList.add('out'); document.querySelector('.confetti')?.remove(); setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); resolve(); }, 170); };
    const close = h('button', { class: 'btn big', onclick: dismiss }, 'Keep fishing');
    const card = h('div', { class: `modal catch-card split ${treasureFound ? 'tier-4' : 'tier-0'}`, role: 'dialog', 'aria-label': treasureFound ? 'Treasure' : 'Junk' },
      h('div', { class: 'hero-wrap' }, itemPic(result.item.id, 6)),
      h('div', { class: 'card-info' },
      h('h2', {}, treasureFound ? 'You found treasure' : 'You pulled up'),
      h('h3', {}, result.item.name),
      h('p', { class: 'sub muted' }, result.item.desc),
      treasureFound
        ? h('p', { class: 'price big' }, `+${fmt(result.money as number)} D`)
        : h('p', { class: 'price big' }, `Worth ${fmt(result.item.price as number)} D`),
      treasureFound && baitLine(result.bait) ? h('p', { class: 'xp-line' }, baitLine(result.bait)) : null,
      h('div', { class: 'row center gap' }, (result.achievements ?? []).map((a) => h('span', { class: 'badge new' }, `Achievement: ${a.name}`))),
      !treasureFound ? h('p', { class: 'sub muted' }, 'Sell it from your bag.') : null),
      h('div', { class: 'card-foot' }, close));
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
  return new Promise<boolean>((resolve) => {
    audio.play('gift');
    const rewardText = (r: DailyReward) => [`${fmt(r.money)} D`, baitLine(r.bait), r.mutation ? 'a mutation surprise' : null].filter(Boolean).join(' · ');
    const pips = h('div', { class: 'daily-pips' }, dailyRewards.map((r) => h('div', { class: `pip ${r.day < status.day ? 'past' : r.day === status.day ? 'today' : ''}` }, h('b', {}, r.day), h('span', {}, r.day === 7 ? 'big' : ''))));
    const body = h('div', { class: 'daily-body' },
      h('p', { class: 'muted center' }, `Day ${status.day} of your streak`),
      pips,
      h('p', { class: 'price big' }, rewardText(status.reward)),
      h('p', { class: 'muted center' }, 'Come back tomorrow to keep the streak going. Day 7 includes a mutation surprise.'));
    const claimBtn = h('button', { class: 'btn big', onclick: claim }, 'Claim reward');
    const card = h('div', { class: 'modal catch-card split daily', role: 'dialog', 'aria-label': 'Daily reward' }, h('div', { class: 'hero-wrap gift' }, icon('gift', 96)), h('div', { class: 'card-info' }, h('h2', {}, 'Daily reward'), body), h('div', { class: 'card-foot' }, claimBtn));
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
        res.surprise ? h('p', { class: 'muted center' }, 'A mutation surprise was added to your bag.') : null].filter(Boolean) as HTMLElement[]); // null placeholders would be shown as the word "null"
      setText(claimBtn, 'Nice');
      claimBtn.onclick = close;
    }
    root().append(veil, card);
    setTimeout(() => claimBtn.focus(), 600);
  });
}

// The one big moment of Mastery: the last quest is done, the rod turns gold and shows what it rolled. Resolves when closed.
export function showMasteryDone(rod: Rod, buff: Buff) {
  return new Promise<void>((resolve) => {
    const ui = root();
    const dismiss = () => {
      card.classList.add('out'); veil.classList.add('out');
      setTimeout(() => { card.remove(); veil.remove(); document.querySelector('.confetti')?.remove(); resolve(); }, 170);
    };
    const close = h('button', { class: 'btn big', onclick: dismiss }, 'Keep fishing');
    const card = h('div', { class: 'modal mastery-card stack', role: 'dialog', 'aria-label': `${rod.name} mastered` },
      h('div', { class: 'card-info' }, rodPic(rod.id, 2), h('h2', {}, `${rod.name} mastered`),
      h('p', { class: 'muted center' }, 'The rod is gold now, and it rolled one buff'),
      h('p', { class: 'price big buff-line' }, buffText(buff)),
      h('p', { class: 'sub muted center' }, 'Not what you wanted? Redo mastery in the Rods tab for new quests and a new roll.')),
      h('div', { class: 'card-foot' }, close));
    const veil = h('div', { class: 'veil' });
    ui.append(veil, card, confetti(['#f2b84b', '#c9a23a', '#fff0b8', '#ede9e0'], 30));
    audio.play('rare');
    setTimeout(() => close.focus(), 600);
  });
}
